import { pose, timing, end, round } from './model.js'
const clamp = (x, a, b) => Math.max(a, Math.min(b, x))
const median = (a) => a.sort((x, y) => x - y)[a.length >> 1]

// Compare local luminance differences on a sparse grid. Check every displacement to avoid jumping between repeated textures.
export function match(a, b, w, h, X, Y, r = 9, search = 18) {
  const x = Math.round(X),
    y = Math.round(Y)
  if (x < r || y < r || x >= w - r || y >= h - r) return null
  const offsets = [],
    stride = Math.max(2, Math.floor(r / 4))
  let sum = 0,
    squares = 0,
    best = Infinity,
    dx = 0,
    dy = 0
  for (let i = -r; i <= r; i += stride)
    for (let j = -r; j <= r; j += stride) {
      const pt = (y + i) * w + x + j
      offsets.push(pt)
      sum += a[pt]
      squares += a[pt] ** 2
    }
  const n = offsets.length,
    variance = squares / n - (sum / n) ** 2
  if (variance < 18) return null
  for (let j = -search; j <= search; j++)
    for (let i = -search; i <= search; i++) {
      if (x + i < r || y + j < r || x + i >= w - r || y + j >= h - r) continue
      let total = 0,
        err = 0
      const d = j * w + i
      for (const k of offsets) {
        const diff = a[k] - b[k + d]
        total += diff
        err += diff * diff
      }
      const cost = err / n - (total / n) ** 2 + 0.12 * (i * i + j * j)
      if (cost < best) {
        best = cost
        dx = i
        dy = j
      }
    }
  if (best > variance * 0.9 + 100) return null
  return { dx, dy, score: best / (variance + 100) }
}
export function cameraDelta(a, b, w, h) {
  const hits = []
  for (let y = 1; y <= 4; y++)
    for (let x = 1; x <= 6; x++) {
      const hit = match(a, b, w, h, (x * w) / 7, (y * h) / 5, 7, 12)
      if (hit) hits.push(hit)
    }
  if (hits.length < 5) return null
  const dx = median(hits.map((v) => v.dx)),
    dy = median(hits.map((v) => v.dy))
  const aligned = hits.filter((v) => Math.abs(v.dx - dx) < 3 && Math.abs(v.dy - dy) < 3)
  if (aligned.length < Math.max(4, hits.length * 0.32)) return null
  return { dx: median(aligned.map((t) => t.dx)), dy: median(aligned.map((t) => t.dy)) }
}
export function correction(path, smoothing, strength) {
  return path.map((pt, i) => {
    let sum = 0,
      x = 0,
      y = 0
    for (let j = Math.max(i - smoothing, 0); j <= Math.min(i + smoothing, path.length - 1); j++) {
      if (path[j].segment !== pt.segment) continue
      const weight = smoothing + 1 - Math.abs(i - j)
      x += weight * path[j].x
      y += weight * path[j].y
      sum += weight
    }
    return { ...pt, x: (x / sum - pt.x) * strength, y: (y / sum - pt.y) * strength }
  })
}
function wait(el, event, signal) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => finish(Error('素材读取超时')), 15000)
    const abort = () => finish(Error('已取消'))
    const fail = () => finish(Error('无法读取此格式的视频'))
    const done = () => finish()
    function finish(error) {
      clearTimeout(timer)
      el.removeEventListener(event, done)
      el.removeEventListener('error', fail)
      signal.removeEventListener('abort', abort)
      if (error) reject(error)
      else resolve()
    }
    el.addEventListener(event, done)
    el.addEventListener('error', fail)
    signal.addEventListener('abort', abort, { once: true })
  })
}
export async function motion({ source, target, url, ratio, options, signal, progress }) {
  const track = options.task === 'track',
    rate = options.rate ?? Math.min(24, Math.max(2, Math.floor(950 / source.duration)))
  const from = track && target ? Math.max(0, target.start - source.start) : 0
  const to = track && target ? Math.min(source.duration, end(target) - source.start) : source.duration
  const count = Math.ceil((to - from) * rate)
  if (count < 2) throw Error('视频和目标没有足够长的重叠区间')
  if (count > 950) throw Error('采样点超过 950，请降低采样率或先分割片段')
  const video = document.createElement('video')
  video.muted = true
  video.preload = 'auto'
  video.playsInline = true
  const canvas = document.createElement('canvas')
  const factor = 360 / Math.max(...ratio)
  const w = (canvas.width = Math.round(ratio[0] * factor)),
    h = (canvas.height = Math.round(ratio[1] * factor))
  const g = canvas.getContext('2d', { willReadFrequently: true })
  const r = clamp(Math.round(((options.radius ?? 6) * Math.min(w, h)) / 100), 6, 28)
  let x = ((options.x ?? 50) * w) / 100,
    y = ((options.y ?? 50) * h) / 100
  const startX = x,
    startY = y,
    path = []
  let prev,
    miss = 0,
    segment = 0,
    found = 0
  let stopped = false
  try {
    const loading = wait(video, 'loadeddata', signal)
    video.src = url
    await loading
    const iw = video.videoWidth,
      ih = video.videoHeight
    const sw = (iw * (100 - source.cropL - source.cropR)) / 100,
      sh = (ih * (100 - source.cropT - source.cropB)) / 100
    const scale = (source.fit === 'contain' ? Math.min : Math.max)(w / sw, h / sh)
    for (let i = 0; i <= count; i++) {
      signal.throwIfAborted()
      const t = from + ((to - from) * i) / count,
        k = pose(source, t)
      const sample = timing(source, Math.min(t, Math.max(0, to - 0.001))).time
      if (Math.abs(video.currentTime - sample) > 0.0001) {
        const seeking = wait(video, 'seeked', signal)
        video.currentTime = Math.min(video.duration - 0.001, sample)
        await seeking
      }
      g.clearRect(0, 0, w, h)
      g.save()
      g.translate((k.x * w) / 100, (k.y * h) / 100)
      g.rotate((k.angle * Math.PI) / 180)
      g.scale(k.scale * (source.flip ? -1 : 1), k.scale)
      g.drawImage(
        video,
        (iw * source.cropL) / 100,
        (ih * source.cropT) / 100,
        sw,
        sh,
        (-sw * scale) / 2,
        (-sh * scale) / 2,
        sw * scale,
        sh * scale,
      )
      g.restore()
      const data = g.getImageData(0, 0, w, h).data,
        frame = new Uint8Array(w * h)
      for (let j = 0; j < frame.length; j++)
        frame[j] = (data[4 * j] * 77 + data[4 * j + 1] * 150 + data[4 * j + 2] * 29) >> 8
      if (prev) {
        const step = track ? match(prev, frame, w, h, x, y, r, 24) : cameraDelta(prev, frame, w, h)
        if (!step) {
          miss++
          if (track) {
            stopped = true
            break
          }
          segment++
        } else {
          x += step.dx
          y += step.dy
          found++
        }
      }
      path.push({ time: t, x: (100 * (x - startX)) / w, y: (100 * (y - startY)) / h, segment })
      prev = frame
      if (i % 3 === 0) progress('分析运动', i / count)
    }
  } finally {
    video.removeAttribute('src')
    video.load()
  }
  if (found < 2 || (!track && found < count * 0.3))
    throw Error('可跟踪特征不足，请更换起点、增大范围或缩短片段')
  const strength = options.strength ?? 0.85
  const offsets = track ? path : correction(path, Math.max(1, Math.round(rate * 0.35)), strength)
  const maxMove = Math.max(...offsets.map((d) => Math.max(Math.abs(d.x), Math.abs(d.y))))
  const zoom = track || maxMove < 0.001 ? 1 : 1 + Math.min(options.crop ?? 10, maxMove * 2 + 0.2) / 100
  const dest = target || source,
    sign = track && !target ? -1 : 1
  const keys = offsets.map((d) => {
    const time = round(d.time + source.start - dest.start)
    const p = pose(dest, time)
    const limit = track ? 200 : (zoom - 1) * 50
    return {
      ...p,
      time: clamp(time, 0, dest.duration),
      x: clamp(p.x + sign * clamp(d.x, -limit, limit), -100, 200),
      y: clamp(p.y + sign * clamp(d.y, -limit, limit), -100, 200),
      scale: clamp(p.scale * zoom, 0.01, 10),
    }
  })
  const keep = dest.keys.filter((k) => k.time < keys[0].time || k.time > keys.at(-1).time)
  if (keys.length + keep.length > 1000) throw Error('关键帧超过 1000 个，请降低采样率')
  return {
    ops: [
      {
        op: 'set',
        id: dest.id,
        props: { keys: [...keep, ...keys].sort((a, b) => a.time - b.time), ease: 'linear' },
      },
    ],
    summary: {
      keyframes: keys.length,
      miss,
      stopped,
      until: round(path.at(-1).time + source.start),
      zoom: round(zoom),
    },
  }
}
export function inverseTime(c, s) {
  let lo = 0,
    hi = c.duration
  for (let i = 0; i < 32; i++) {
    const mid = (lo + hi) / 2
    if (timing(c, mid).time < c.offset + s) lo = mid
    else hi = mid
  }
  return round((lo + hi) / 2)
}
// Long model segments get reading-length breaks. Interior times are estimated by text width.
function lines(text, limit) {
  const tokens = text.match(/[a-zA-Z0-9'’-]{1,18}|./gu) || []
  const sizes = tokens.map((token) => (/^[\x00-\x7f]+$/.test(token) ? token.length * 0.56 : 1))
  let remaining = sizes.reduce((a, b) => a + b, 0)
  const parts = []
  for (let i = 0; i < tokens.length; ) {
    const target = remaining / Math.max(1, Math.ceil(remaining / limit))
    let width = 0,
      best = Infinity,
      stop = i + 1
    // Prefer punctuation near a balanced break, avoid trailing one-word captions.
    for (let j = i; j < tokens.length; j++) {
      width += sizes[j]
      if (width > limit && !/^[,，。!?！？、.]$/.test(tokens[j])) break
      if (!tokens[j].trim() || /^[,，。!?！？、.]$/.test(tokens[j + 1])) continue
      const cost =
        Math.abs(width - target) -
        (j === tokens.length - 1 ? limit : /^[,，。!?！？、.]$/.test(tokens[j]) ? 4 : 0)
      if (cost < best) {
        best = cost
        stop = j + 1
      }
    }
    if (tokens[stop] === ' ') stop++
    width = sizes.slice(i, stop).reduce((a, b) => a + b, 0)
    parts.push({ text: tokens.slice(i, stop).join('').trim(), width })
    remaining -= width
    i = stop
  }
  return parts
}
export function captions(c, result, ratio = [1920, 1080]) {
  const total = c.speed * c.duration
  const chunks = result.chunks?.length ? result.chunks : [{ text: result.text, timestamp: [0, total] }]
  const ops = []
  for (const item of chunks) {
    const text = item.text?.trim()
    if (!text) continue
    const from = clamp(item.timestamp?.[0] ?? 0, 0, total),
      to = clamp(item.timestamp?.[1] ?? total, 0, total)
    const parts = lines(text.replace(/\s+/g, ' '), Math.min(22, (15 * ratio[0]) / Math.min(...ratio)))
    const sum = parts.reduce((n, p) => n + p.width, 0)
    let pos = 0
    for (const part of parts) {
      const start = inverseTime(c, from + ((to - from) * pos) / sum)
      pos += part.width
      const stop = inverseTime(c, from + ((to - from) * pos) / sum)
      if (stop - start < 0.01) continue
      ops.push({
        op: 'add',
        track: 'text',
        props: {
          text: part.text,
          caption: true,
          start: round(c.start + start),
          duration: round(stop - start),
          y: 87,
          size: 5,
          stroke: 3,
        },
      })
    }
  }
  if (!ops.length) throw Error('没有识别到有效语音')
  return ops
}
export async function transcribe({ source, url, ratio, options, signal, progress }, install) {
  progress('读取音轨', 0.02)
  const res = await fetch(url, { signal })
  if (!res.ok) throw Error('素材读取失败')
  const size = Number(res.headers.get('content-length') || 0)
  if (size > 256 * 1024 * 1024 || source.duration * source.speed > 900)
    throw Error('请分离成较短的音频文件，源文件上限 256 MiB，单次识别 15 分钟')
  const ctx = new OfflineAudioContext(1, 1, 16000)
  const audio = await ctx.decodeAudioData(await res.arrayBuffer()).catch(() => {
    throw Error('浏览器无法解码音轨，请使用 WAV、MP3 或带 AAC 音轨的视频')
  })
  signal.throwIfAborted()
  const begin = Math.round(source.offset * 16000),
    duration = Math.round(source.duration * source.speed * 16000)
  const samples = new Float32Array(Math.min(duration, Math.max(0, audio.length - begin)))
  for (let ch = 0; ch < audio.numberOfChannels; ch++) {
    const channel = audio.getChannelData(ch)
    for (let i = 0; i < samples.length; i++) samples[i] += channel[begin + i] / audio.numberOfChannels
  }
  if (samples.length < 1600 || !samples.some((x) => Math.abs(x) > 0.002)) throw Error('音轨静音或过短')
  progress('载入语音模型', 0.15)
  await install()
  signal.throwIfAborted()
  const worker = new Worker('/speech.js', { type: 'module' })
  try {
    const result = await new Promise((resolve, reject) => {
      signal.addEventListener('abort', () => reject(Error('已取消')), { once: true })
      worker.onerror = (e) => reject(Error(e.message || '无法加载本机推理引擎'))
      worker.onmessage = ({ data }) => {
        if (data.phase) progress(data.phase, 0.55)
        else if (data.error) reject(Error(data.error))
        else resolve(data.result)
      }
      worker.postMessage({ samples, language: options.language || 'auto' }, [samples.buffer])
    })
    const ops = captions(source, result, ratio)
    return { ops, summary: { captions: ops.length } }
  } finally {
    worker.terminate()
  }
}
