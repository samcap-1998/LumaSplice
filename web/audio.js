import { asset, end, laneId, main, timing, volumeAt } from './model.js'
import { library } from './engine.js'
const peaks = new WeakMap()
async function decode(file, rate) {
  const data = await (file.file || (await (await fetch(file.url)).blob())).arrayBuffer()
  return new OfflineAudioContext(2, 1, rate).decodeAudioData(data)
}
async function envelope(file) {
  if (!peaks.has(file))
    peaks.set(
      file,
      (async () => {
        if (file.file?.size > 512 * 1024 * 1024) throw Error('大文件波形请使用分离的音频')
        const b = await decode(file, 12000)
        const bins = new Float32Array(Math.ceil(b.length / 120))
        for (let i = 0; i < b.numberOfChannels; i++) {
          const samples = b.getChannelData(i)
          for (let j = 0; j < samples.length; j++) {
            const k = Math.floor(j / 120)
            bins[k] = Math.max(bins[k], Math.abs(samples[j]))
          }
        }
        return bins
      })(),
    )
  return peaks.get(file)
}
export async function waveform(el, c, width) {
  const file = library.get(c.asset)
  if (!file || c.hold || width < 4) return
  const canvas = document.createElement('canvas')
  canvas.className = 'wave'
  const w = (canvas.width = Math.min(4096, Math.ceil(width))),
    h = (canvas.height = 48)
  el.append(canvas)
  const g = canvas.getContext('2d')
  try {
    const bins = await envelope(file)
    if (!canvas.isConnected) return
    g.fillStyle = '#85e1d8'
    let k = 0
    for (let x = 0; x < w; x++) {
      const t = (x * c.duration) / w
      const src = Math.floor(timing(c, t).time * 100),
        next = Math.floor(timing(c, ((x + 1) * c.duration) / w).time * 100)
      let peak = 0
      for (let i = Math.min(src, next); i <= Math.max(src, next); i++)
        peak = Math.max(peak, bins[i] || 0)
      while (c.volumeKeys[k]?.time < t) k++
      const gain = volumeAt(c, t, k)
      const mag = Math.min(22, peak * gain * 24)
      g.fillRect(x, 24 - mag, 1, 2 * mag + 1)
    }
  } catch {
    canvas.title = '无音轨或解码失败'
  }
  if (c.volumeKeys.length) {
    g.strokeStyle = '#ffda88'
    g.lineWidth = 2
    g.beginPath()
    for (const pt of [
      { time: 0, value: volumeAt(c, 0) },
      ...c.volumeKeys,
      { time: c.duration, value: volumeAt(c, c.duration) },
    ]) {
      g.lineTo((pt.time * w) / c.duration, 45 - pt.value * 14)
    }
    g.stroke()
    for (const pt of c.volumeKeys) g.fillRect((pt.time * w) / c.duration - 2, 42 - pt.value * 14, 5, 6)
  }
}
export function gainAt(c, t, mains, voices, cursor) {
  const dt = t - c.start
  const fade = Math.min(1, c.fadeIn ? dt / c.fadeIn : 1, c.fadeOut ? (c.duration - dt) / c.fadeOut : 1)
  let overlap = 1
  if (c.track === 'main') {
    const i = mains.indexOf(c),
      prev = mains[i - 1],
      next = mains[i + 1]
    if (prev && end(prev) > t) overlap = dt / (end(prev) - c.start)
    if (next && next.start < t) overlap = (end(c) - t) / (end(c) - next.start)
  }
  const duck =
    c.track === 'audio' &&
    c.duck &&
    voices.some((x) => x.start <= t && end(x) > t && volumeAt(x, t - x.start) > 0)
      ? 1 - c.duck
      : 1
  return volumeAt(c, dt, cursor) * Math.max(0, fade * overlap) * duck
}
export function waveFile(left, right, rate = 48000) {
  const size = left.length * 4,
    bytes = new ArrayBuffer(44 + size),
    v = new DataView(bytes)
  function word(i, s) {
    for (const ch of s) v.setUint8(i++, ch.charCodeAt(0))
  }
  const n = (i, x) => v.setUint32(i, x, true)
  word(0, 'RIFF')
  n(4, size + 36)
  word(8, 'WAVEfmt ')
  n(16, 16)
  n(20, 0x20001)
  n(24, rate)
  n(28, rate * 4)
  n(32, 0x100004)
  word(36, 'data')
  n(40, size)
  for (let i = 0; i < left.length; i++)
    for (let ch = 0; ch < 2; ch++)
      v.setInt16(
        44 + i * 4 + ch * 2,
        Math.max(-32768, Math.min(32767, Math.round((ch ? right : left)[i] * 32767))),
        true,
      )
  return new Blob([bytes], { type: 'audio/wav' })
}
export async function mixdown(p, q, signal) {
  const rate = 48000,
    n = Math.round(rate * (q.to - q.from))
  if (n * 4 > 512 * 1024 * 1024) throw Error('请分段导出，每次最多 46 分钟')
  const ctx = new OfflineAudioContext(2, n, rate)
  const audible = p.clips.filter(
    (c) =>
      !p.muted.includes(laneId(c)) &&
      !c.hold &&
      end(c) > q.from &&
      c.start < q.to &&
      c.track !== 'text' &&
      asset(p, c.asset).duration &&
      (c.volumeKeys.length || c.volume),
  )
  const voices = audible.filter((c) => c.track === 'voice')
  const list = main(p),
    buffers = new Map()
  let silent = []
  for (const c of audible) {
    signal.throwIfAborted()
    const file = library.get(c.asset)
    if (!file) throw Error('存在离线素材')
    if (!buffers.has(file)) buffers.set(file, await decode(file, rate).catch(() => null))
    const source = buffers.get(file)
    if (!source) {
      const name = asset(p, c.asset).name
      if (['audio', 'voice'].includes(c.track)) throw Error('无法解码音频 ' + name)
      silent.push(name)
      continue
    }
    const start = Math.max(q.from, c.start),
      count = Math.round((Math.min(q.to, end(c)) - start) * rate)
    if (!count) continue
    const b = ctx.createBuffer(Math.min(2, source.numberOfChannels), count, rate)
    for (let ch = 0; ch < b.numberOfChannels; ch++) {
      const input = source.getChannelData(ch),
        out = b.getChannelData(ch)
      let k = 0
      for (let i = 0; i < count; i++) {
        const t = start + i / rate,
          dt = t - c.start
        while (c.volumeKeys[k]?.time < dt) k++
        const pos = Math.max(0, timing(c, dt).time * rate - (c.reverse ? 1 : 0)),
          j = Math.floor(pos)
        const a = input[j] || 0
        out[i] = (a + ((input[j + 1] ?? a) - a) * (pos - j)) * gainAt(c, t, list, voices, k)
      }
    }
    const src = ctx.createBufferSource()
    src.buffer = b
    let last = src
    for (const [type, hz, gain] of [
      ['highpass', c.lowCut, 0],
      ['lowshelf', 180, c.bass],
      ['highshelf', 4500, c.treble],
    ]) {
      if (!hz) continue
      const f = ctx.createBiquadFilter()
      f.type = type
      f.frequency.value = hz
      f.gain.value = gain
      last = last.connect(f)
    }
    const pan = ctx.createStereoPanner()
    pan.pan.value = c.pan
    last.connect(pan).connect(ctx.destination)
    src.start(start - q.from)
  }
  if (
    silent.length &&
    !window.confirm(
      '以下视频没有可解码的声音，将按静音处理。继续吗？\n' + [...new Set(silent)].join('\n'),
    )
  )
    throw Error('已取消')
  const result = await ctx.startRendering()
  signal.throwIfAborted()
  return waveFile(result.getChannelData(0), result.getChannelData(1))
}
