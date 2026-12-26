import {
  laneId,
  volumeAt,
  defaultLanes,
  asset,
  end,
  pose,
  ratios,
  filters,
  main,
  length,
  timing,
} from './model.js'
import { landscape } from './art.js'

const clamp = (n) => Math.min(1, Math.max(0, n))
export const library = new Map()
export const preview = new Map()
export const arts = []
export function initArt() {
  for (let i = 0; i < 4; i++) {
    const art = landscape(i)
    arts.push(art)
    preview.set('art' + i, thumb(art))
  }
}
function thumb(source) {
  const canvas = document.createElement('canvas')
  canvas.width = 320
  canvas.height = 180
  const w = source.videoWidth || source.width,
    h = source.videoHeight || source.height
  const s = Math.max(320 / w, 180 / h)
  canvas.getContext('2d').drawImage(source, (320 - w * s) / 2, (180 - h * s) / 2, w * s, h * s)
  return canvas.toDataURL('image/jpeg', 0.84)
}
function ready(el, event) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => done(false), 15000)
    function done(ok) {
      clearTimeout(timer)
      el.onerror = null
      el['on' + event] = null
      ok ? resolve() : reject(Error('格式不支持或素材加载超时'))
    }
    el['on' + event] = () => done(true)
    el.onerror = () => done(false)
  })
}
export async function loadFile(file, id) {
  const type = file.type.split('/')[0]
  if (!['audio', 'video', 'image'].includes(type)) throw Error('不支持此文件类型')
  const url = URL.createObjectURL(file)
  const el = type === 'image' ? new Image() : document.createElement(type)
  try {
    const wait = ready(el, type === 'image' ? 'load' : 'loadeddata')
    el.src = url
    await wait
    let duration = type === 'image' ? 0 : el.duration
    if (type !== 'image' && !Number.isFinite(duration)) {
      const changed = ready(el, 'durationchange')
      el.currentTime = 1e9
      await changed
      duration = el.duration
      el.currentTime = 0
    }
    if (type !== 'audio') preview.set(id, thumb(el))
    library.set(id, { el, url, file })
    return { id, name: file.name, type, size: file.size, duration }
  } catch (e) {
    URL.revokeObjectURL(url)
    throw e
  }
}
export async function linkDisk(a) {
  const url = '/source/' + a.id
  const el = a.type === 'image' ? new Image() : document.createElement(a.type)
  const wait = ready(el, a.type === 'image' ? 'load' : 'loadeddata')
  el.src = url
  await wait
  if (a.type !== 'audio') preview.set(a.id, thumb(el))
  library.set(a.id, { el, url })
}
export function offline(p) {
  return p.assets.filter((a) => a.type !== 'scene' && !library.has(a.id))
}
export function frameSize(canvas, p, quality = 1) {
  const [w, h] = ratios[p.ratio].map((x) => Math.round(x * quality))
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w
    canvas.height = h
  }
}
export class Engine {
  constructor(canvas, notify) {
    this.canvas = canvas
    this.notify = notify
    this.nodes = new Map()
    this.time = 0
    this.playing = false
    this.recording = false
    this.generation = 0
  }
  audio() {
    if (!this.ctx) {
      this.ctx = new AudioContext()
      this.out = this.ctx.createMediaStreamDestination()
    }
    return this.ctx.resume()
  }
  source(c, a) {
    const file = this.prepared?.(c) || library.get(a.id)
    if (!file) return null
    let node = this.nodes.get(c.id)
    if (node && node.url !== file.url) {
      this.dispose(c.id)
      node = null
    }
    if (!node) {
      const el = document.createElement(a.type)
      el.preservesPitch = false
      el.preload = 'auto'
      el.playsInline = true
      el.src = file.url
      el.onloadeddata = () => {
        if (!this.playing && this.nodes.has(c.id)) this.draw()
      }
      el.onseeked = el.onloadeddata
      node = { el, url: file.url }
      this.nodes.set(c.id, node)
    }
    if (this.ctx && !node.gain) {
      const input = this.ctx.createMediaElementSource(node.el)
      node.gain = this.ctx.createGain()
      const filter = (type, hz) => {
        const f = this.ctx.createBiquadFilter()
        f.type = type
        f.frequency.value = hz
        return f
      }
      node.low = filter('lowshelf', 180)
      node.high = filter('highshelf', 4500)
      node.cut = filter('highpass', 0)
      node.pan = this.ctx.createStereoPanner()
      input.connect(node.cut).connect(node.low).connect(node.high).connect(node.pan).connect(node.gain)
      node.gain.connect(this.ctx.destination)
      node.gain.connect(this.out)
    }
    return node
  }
  dispose(id) {
    const n = this.nodes.get(id)
    this.nodes.delete(id)
    n.el.onloadeddata = n.el.onseeked = null
    n.el.pause()
    n.el.removeAttribute('src')
    n.el.load()
    n.gain?.disconnect()
  }
  update(p) {
    this.pause()
    this.p = p
    frameSize(this.canvas, p, this.quality)
    for (const id of this.nodes.keys()) if (!p.clips.some((c) => c.id === id)) this.dispose(id)
    this.seek(this.time)
  }
  seek(t) {
    this.time = Math.max(0, Math.min(t, length(this.p)))
    this.draw()
    this.notify()
  }
  pause() {
    this.generation++
    this.playing = false
    cancelAnimationFrame(this.raf)
    for (const { el } of this.nodes.values()) el.pause()
    if (this.recorder?.state === 'recording') this.recorder.stop()
    if (this.p) this.notify()
  }
  async play(record = false) {
    if (record) this.checkEffects?.()
    if (this.prepare) await this.prepare(this.p)
    if (record) frameSize(this.canvas, this.p)
    if (!length(this.p)) throw Error('请先添加片段')
    if (record && offline(this.p).some((a) => this.p.clips.some((c) => c.asset === a.id)))
      throw Error('有离线素材，请重新导入')
    const token = ++this.generation
    await this.audio()
    if (token !== this.generation) return
    if (this.time >= length(this.p) || record) this.seek(0)
    this.draw()
    const pending = []
    for (const { el } of this.nodes.values())
      if (el.readyState < 2 || el.seeking)
        pending.push(
          ready(el, el.seeking ? 'seeked' : 'loadeddata').finally(() => {
            el.onloadeddata = el.onseeked = () => {
              if (!this.playing) this.draw()
            }
          }),
        )
    await Promise.all(pending)
    if (token !== this.generation) return
    this.draw()
    if (record) this.beginRecord()
    const origin = performance.now() - this.time * 1000
    this.playing = true
    const tick = () => {
      if (!this.playing) return
      this.seek((performance.now() - origin) / 1000)
      if (this.time >= length(this.p)) this.pause()
      else this.raf = requestAnimationFrame(tick)
    }
    tick()
  }
  beginRecord() {
    const mimeType = [
      'video/mp4;codecs=avc1.42E028,mp4a.40.2',
      'video/webm;codecs=vp9,opus',
      'video/webm',
    ].find((t) => MediaRecorder.isTypeSupported(t))
    if (!mimeType) throw Error('浏览器没有可用编码器')
    const stream = this.canvas.captureStream(this.p.fps)
    stream.addTrack(this.out.stream.getAudioTracks()[0].clone())
    const rec = new MediaRecorder(stream, {
      mimeType,
      videoBitsPerSecond: 24000000,
      audioBitsPerSecond: 256000,
    })
    const parts = []
    rec.ondataavailable = (e) => parts.push(e.data)
    rec.onerror = () => {
      this.cancelled = true
      this.onError('编码失败')
    }
    rec.onstop = () => {
      stream.getTracks().forEach((t) => t.stop())
      this.recording = false
      frameSize(this.canvas, this.p, this.quality)
      this.draw()
      this.notify()
      if (!this.cancelled && parts.length)
        this.onExport(new Blob(parts, { type: mimeType }), mimeType.includes('mp4') ? 'mp4' : 'webm')
    }
    this.cancelled = false
    this.recorder = rec
    rec.start(1000)
    this.recording = true
  }
  draw() {
    const p = this.p,
      g = this.canvas.getContext('2d'),
      w = this.canvas.width,
      h = this.canvas.height
    const t = Math.min(this.time, Math.max(0, length(p) - 1e-6))
    g.fillStyle = '#090a0e'
    g.fillRect(0, 0, w, h)
    const visible = (c) => !p.muted.includes(laneId(c)) && c.start <= t && t < end(c)
    const layers = main(p).filter(visible)
    const mix =
      layers.length === 2 ? clamp((t - layers[1].start) / (end(layers[0]) - layers[1].start)) : 1
    const speaking = p.clips.some(
      (c) => c.track === 'voice' && visible(c) && volumeAt(c, t - c.start) > 0 && library.has(c.asset),
    )
    const live = new Set(),
      sources = new Map()
    for (const c of p.clips) {
      if (c.track === 'text' || p.muted.includes(laneId(c)) || t < c.start - 0.8 || t >= end(c)) continue
      const a = asset(p, c.asset)
      if (a.type === 'scene') {
        sources.set(c.id, arts[a.scene])
        continue
      }
      if (a.type === 'image') {
        sources.set(c.id, library.get(a.id)?.el)
        continue
      }
      const node = this.source(c, a)
      if (!node) continue
      live.add(c.id)
      const { el, gain } = node,
        dt = Math.max(0, t - c.start)
      const point = timing(c, dt),
        rate = point.rate
      const cache = this.prepared?.(c)
      const time = cache ? cache.mapTime(point.time) : point.time
      const value = rate || 1
      if (Math.abs(el.playbackRate - value) > 0.001) el.playbackRate = value
      if ((c.hold || (c.reverse && !cache)) && !el.paused) el.pause()
      if (
        !el.seeking &&
        Math.abs(el.currentTime - time) > (this.playing && (!c.reverse || cache) ? 0.12 : 0.002)
      )
        el.currentTime = Math.min(time, Math.max(0, a.duration - 0.001))
      if (gain) {
        const fade = Math.min(
          1,
          c.fadeIn ? dt / c.fadeIn : 1,
          c.fadeOut ? (c.duration - dt) / c.fadeOut : 1,
        )
        const blend = layers.length === 2 && c.track === 'main' ? (c === layers[0] ? 1 - mix : mix) : 1
        node.pan.pan.value = c.pan ?? 0
        node.low.gain.value = c.bass ?? 0
        node.high.gain.value = c.treble ?? 0
        node.cut.frequency.value = c.lowCut ?? 0
        const attenuation = speaking && c.track === 'audio' ? 1 - (c.duck ?? 0) : 1
        const target = visible(c) && !c.hold ? volumeAt(c, dt) * fade * blend * attenuation : 0
        if (target !== node.lastGain) {
          if (node.lastGain === undefined || !this.playing) gain.gain.value = target
          else gain.gain.setTargetAtTime(target, this.ctx.currentTime, c.duck ? 0.035 : 0.005)
          node.lastGain = target
        }
      }
      if (this.playing && (!c.reverse || cache) && !c.hold && visible(c) && el.paused && !el.ended)
        el.play().catch(() => {})
      if (!visible(c) && !el.paused) el.pause()
      if (el.readyState >= 2) sources.set(c.id, el)
      else if (a.type === 'video') sources.set(c.id, library.get(a.id)?.el)
    }
    for (const id of this.nodes.keys()) if (!live.has(id)) this.dispose(id)
    this.compose(g, t, sources, w, h)
  }
  compose(g, t, sources, w, h) {
    const p = this.p
    const visible = (c) => !p.muted.includes(laneId(c)) && c.start <= t && t < end(c)
    const layers = main(p).filter(visible)
    const mix =
      layers.length === 2 ? clamp((t - layers[1].start) / (end(layers[0]) - layers[1].start)) : 1
    const ordered = [...(p.lanes || defaultLanes())]
      .reverse()
      .flatMap((l) =>
        l.type === 'main'
          ? layers
          : ['overlay', 'text'].includes(l.type)
            ? p.clips.filter((c) => laneId(c) === l.id && visible(c))
            : [],
      )
    for (const c of ordered) {
      g.save()
      if (c === layers[1]) transition(g, c.transition, mix, w, h)
      drawClip(g, c, t - c.start, sources.get(c.id), w, h, this)
      g.restore()
    }
  }
}
export function transition(g, type, f, w, h) {
  const x = f * f * (3 - 2 * f)
  if (type === 'black' || type === 'white') {
    g.save()
    g.globalAlpha = Math.min(1, x * 2)
    g.fillStyle = type
    g.fillRect(0, 0, w, h)
    g.restore()
    g.globalAlpha = Math.max(0, 2 * x - 1)
  } else if (type === 'fade') g.globalAlpha = x
  else if (['left', 'right', 'up', 'down'].includes(type)) {
    g.translate(
      (type === 'left' ? 1 : type === 'right' ? -1 : 0) * w * (1 - x),
      (type === 'up' ? 1 : type === 'down' ? -1 : 0) * h * (1 - x),
    )
  } else if (type === 'zoom' || type === 'spin') {
    g.globalAlpha = x
    g.translate(w / 2, h / 2)
    const s = type === 'zoom' ? 1.6 - 0.6 * x : 0.4 + 0.6 * x
    if (type === 'spin') g.rotate((1 - x) * Math.PI)
    g.scale(s, s)
    g.translate(-w / 2, -h / 2)
  } else {
    g.beginPath()
    if (type === 'wipe') g.rect(0, 0, w * x, h)
    if (type === 'vertical') g.rect(0, 0, w, h * x)
    if (type === 'iris') g.arc(w / 2, h / 2, (x * Math.hypot(w, h)) / 2, 0, 2 * Math.PI)
    if (type === 'blinds') for (let i = 0; i < 10; i++) g.rect((w * i) / 10, 0, (w * x) / 10, h)
    if (type === 'diamond') {
      g.moveTo(w / 2 - w * x, h / 2)
      g.lineTo(w / 2, h / 2 - h * x)
      g.lineTo(w / 2 + w * x, h / 2)
      g.lineTo(w / 2, h / 2 + h * x)
    }
    g.clip()
  }
}
// Keep a single reusable matte per active source. Static assets only need processing on parameter changes.
const mattes = new WeakMap()
function keyed(src, c, w, h) {
  let cache = mattes.get(src)
  if (!cache) {
    const canvas = document.createElement('canvas')
    cache = { canvas, ctx: canvas.getContext('2d', { willReadFrequently: true }) }
    mattes.set(src, cache)
  }
  const { canvas, ctx } = cache
  const scale = Math.min(1, 1920 / Math.max(w, h))
  const key = [src.currentTime, c.keyColor, c.tolerance, c.softness, w, h].join('/')
  if (!(src instanceof HTMLCanvasElement) && cache.key === key) return canvas
  if (canvas.width !== Math.round(w * scale) || canvas.height !== Math.round(h * scale)) {
    canvas.width = Math.max(1, Math.round(w * scale))
    canvas.height = Math.max(1, Math.round(h * scale))
  }
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(src, 0, 0, canvas.width, canvas.height)
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height),
    d = image.data
  const rgb = parseInt(c.keyColor.slice(1), 16),
    r = rgb >> 16,
    g = (rgb >> 8) & 255,
    b = rgb & 255
  const threshold = c.tolerance * 441.673,
    soft = Math.max(0.001, c.softness * 441.673)
  const lo = threshold ** 2,
    hi = (threshold + soft) ** 2
  for (let i = 0; i < d.length; i += 4) {
    const distance = (d[i] - r) ** 2 + (d[i + 1] - g) ** 2 + (d[i + 2] - b) ** 2
    if (distance <= lo) d[i + 3] = 0
    else if (distance < hi) d[i + 3] *= (Math.sqrt(distance) - threshold) / soft
  }
  ctx.putImageData(image, 0, 0)
  cache.key = key
  return canvas
}
function drawClip(g, c, dt, src, w, h, engine) {
  g.globalCompositeOperation = c.blend || 'source-over'
  const k = pose(c, dt)
  g.translate((w * k.x) / 100, (h * k.y) / 100)
  g.rotate((k.angle * Math.PI) / 180)
  g.scale(k.scale * (c.flip ? -1 : 1), k.scale)
  g.globalAlpha *= k.opacity
  if (c.track === 'text') {
    const progress = clamp(dt / Math.min(0.55, c.duration * 0.35))
    const size = (Math.min(w, h) * c.size) / 100
    if (c.animate === 'fade' || c.animate === 'rise') g.globalAlpha *= progress
    if (c.animate === 'rise') g.translate(0, size * 0.6 * (1 - progress) ** 2)
    if (c.animate === 'pop') {
      const s = 1 - (1 - progress) ** 3
      g.scale(s, s)
    }
    const text =
      c.animate === 'type'
        ? Array.from(c.text)
            .slice(0, Math.ceil(Array.from(c.text).length * progress))
            .join('')
        : c.text
    g.font =
      (c.bold ? '800 ' : '400 ') +
      size +
      'px ' +
      {
        sans: '"PingFang SC", "Microsoft YaHei", sans-serif',
        serif: '"Songti SC", serif',
        mono: 'monospace',
      }[c.font]
    g.textAlign = c.align
    g.textBaseline = 'middle'
    g.lineJoin = 'round'
    const lines = text.split('\n')
    lines.forEach((line, i) => {
      const y = (i - (lines.length - 1) / 2) * size * 1.28
      const width = g.measureText(line).width
      if (c.box) {
        g.fillStyle = '#000a'
        g.fillRect(
          -width * { left: 0, right: 1, center: 0.5 }[c.align] - size * 0.22,
          y - size * 0.62,
          width + size * 0.44,
          size * 1.24,
        )
      }
      g.shadowBlur = size * 0.15
      g.shadowColor = '#0006'
      g.shadowOffsetY = size * 0.04
      if (c.stroke) {
        g.strokeStyle = '#111'
        g.lineWidth = (c.stroke * 2 * Math.min(w, h)) / 1080
        g.strokeText(line, 0, y)
      }
      g.fillStyle = c.color
      g.fillText(line, 0, y)
    })
  } else if (src) {
    if (engine.process) src = engine.process(src, c)
    if (engine.original?.(c.id))
      c = { ...c, filter: 'normal', hue: 0, brightness: 1, contrast: 1, saturation: 1 }
    if (engine.process && c.gradeMix < 1) {
      const mix = c.gradeMix
      c = {
        ...c,
        contrast: 1 + mix * (c.contrast - 1),
        brightness: 1 + mix * (c.brightness - 1),
        saturation: 1 + mix * (c.saturation - 1),
        hue: c.hue * mix,
      }
    }
    if (c.chroma) src = keyed(src, c, src.videoWidth || src.width, src.videoHeight || src.height)
    const iw = src.videoWidth || src.width,
      ih = src.videoHeight || src.height
    const sw = (iw * (100 - c.cropL - c.cropR)) / 100,
      sh = (ih * (100 - c.cropT - c.cropB)) / 100
    const s = (c.fit === 'cover' ? Math.max : Math.min)(w / sw, h / sh)
    const dw = sw * s,
      dh = sh * s
    if (c.mask !== 'none') {
      g.beginPath()
      if (c.mask === 'circle') g.arc(0, 0, Math.min(dw, dh) / 2, 0, Math.PI * 2)
      else g.roundRect(-dw / 2, -dh / 2, dw, dh, Math.min(dw, dh) * 0.12)
      g.clip()
    }
    const f = filters[c.filter][1]
    if (f !== 'none' || c.brightness !== 1 || c.contrast !== 1 || c.saturation !== 1 || c.blur || c.hue)
      g.filter =
        (f === 'none' ? '' : f) +
        ' brightness(' +
        c.brightness +
        ') contrast(' +
        c.contrast +
        ') saturate(' +
        c.saturation +
        ') hue-rotate(' +
        (c.hue || 0) +
        'deg) blur(' +
        c.blur +
        'px)'
    g.drawImage(src, (iw * c.cropL) / 100, (ih * c.cropT) / 100, sw, sh, -dw / 2, -dh / 2, dw, dh)
  } else {
    g.fillStyle = '#eee'
    g.font = '40px sans-serif'
    g.textAlign = 'center'
    g.fillText('素材离线 · 请重新导入', 0, 0)
  }
}
