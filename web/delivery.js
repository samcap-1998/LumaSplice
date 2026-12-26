import { library, arts, loadFile } from './engine.js'
import { asset, end, laneId, length, ratios, timing } from './model.js'
import { mixdown } from './audio.js'
import { plan } from './output.js'
const $ = (s) => document.querySelector(s)
const headers = { 'X-Luma': '1' }
async function post(path, body, signal, binary = false) {
  const r = await fetch('/api/native/' + path, { method: 'POST', headers, body, signal })
  if (!r.ok) throw Error((await r.json()).error)
  return binary ? r.blob() : r.json()
}
const settings = (q) => '?settings=' + encodeURIComponent(JSON.stringify(q))
const decode = (body, q, signal) => post('decode' + settings(q), body, signal, true)
export async function nativeFile(file, id) {
  const blob = await decode(file, {})
  const a = await loadFile(new File([blob], file.name, { type: 'video/mp4' }), id)
  return { ...a, size: file.size }
}
export async function nativeDisk(a) {
  const res = await fetch('/source/' + a.id)
  if (!res.ok) throw Error('文件已离线')
  await nativeFile(new File([await res.blob()], a.name), a.id)
}
function wait(el, type, signal) {
  signal.throwIfAborted()
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => fail(), 30000)
    function done(error) {
      clearTimeout(timer)
      signal.removeEventListener('abort', fail)
      el.removeEventListener(type, ok)
      el.removeEventListener('error', fail)
      if (error) reject(error)
      else resolve()
    }
    const ok = () => done(),
      fail = () => done(Error('素材读取超时或已取消'))
    signal.addEventListener('abort', fail, { once: true })
    el.addEventListener(type, ok)
    el.addEventListener('error', fail)
  })
}
async function sourceVideo(url, signal) {
  const el = document.createElement('video')
  el.muted = true
  el.preload = 'auto'
  el.playsInline = true
  const loaded = wait(el, 'loadeddata', signal)
  el.src = url
  await loaded
  return el
}
const cache = new Map()
const signature = (c) =>
  [c.id, c.asset, c.offset, c.duration, c.speed, c.reverse, c.flow, JSON.stringify(c.curve)].join(':')
const prepared = (c) => cache.get(signature(c))
let lastFps
function sweep(p) {
  if (p.fps !== lastFps) {
    for (const f of cache.values()) URL.revokeObjectURL(f.url)
    cache.clear()
    lastFps = p.fps
  }

  const live = new Set(p.clips.map(signature))
  for (const [key, file] of cache)
    if (!live.has(key) || file.original !== library.get(file.asset)) {
      URL.revokeObjectURL(file.url)
      cache.delete(key)
    }
}
async function prepare(p, signal, report, q) {
  sweep(p)
  for (const c of p.clips) {
    if (q && (end(c) <= q.from || c.start >= q.to || (q.kind === 'png' && c.start > q.from))) continue
    if (!(c.flow || c.reverse) || p.muted.includes(laneId(c))) continue
    const file = library.get(c.asset)
    if (!file) throw Error('请先关联素材')
    const duration = c.speed * c.duration
    const flow = c.flow
      ? Math.min(
          120,
          Math.ceil(Math.max(p.fps, q?.fps || 0) / Math.min(1, c.speed, ...c.curve.map((k) => k[1]))),
        )
      : 0
    const previous = prepared(c)
    if (previous && previous.flow >= flow) continue
    report(c.flow ? '计算光流补帧' : '准备倒放')
    const body = file.file || (await (await fetch(file.url, { signal })).blob())
    if (c.reverse && duration > 30) throw Error('倒放请先分割为 30 秒内的片段')
    const source = await decode(body, { start: c.offset, duration, reverse: c.reverse, flow }, signal)
    signal.throwIfAborted()
    const url = URL.createObjectURL(source)
    try {
      await sourceVideo(url, signal)
    } catch (e) {
      URL.revokeObjectURL(url)
      throw e
    }
    if (previous) URL.revokeObjectURL(previous.url)
    cache.set(signature(c), {
      flow,
      url,
      original: file,
      asset: c.asset,
      mapTime: (t) => Math.max(0, c.reverse ? duration - (t - c.offset) : t - c.offset),
    })
  }
}
// Seek every contributing source independently. No wall clock, playback or captureStream.
async function frames(engine, p, q, signal, send) {
  const [w, h] = ratios[p.ratio]
  const canvas = document.createElement('canvas')
  canvas.width = q.width
  canvas.height = q.height
  const g = canvas.getContext('2d', { willReadFrequently: true })
  const compositor = Object.assign(Object.create(engine), { p, original: () => false })
  const videos = new Map()
  const s = Math.min(q.width / w, q.height / h)
  try {
    for (let i = 0; i < q.frames; i++) {
      signal.throwIfAborted()
      const t = q.from + i / q.fps,
        sources = new Map()
      for (const c of p.clips) {
        if (
          !['main', 'overlay'].includes(c.track) ||
          t < c.start ||
          t >= end(c) ||
          p.muted.includes(laneId(c))
        )
          continue
        const a = asset(p, c.asset),
          file = library.get(c.asset)
        if (a.type === 'scene') {
          sources.set(c.id, arts[a.scene])
          continue
        }
        if (!file) throw Error('离线素材 ' + a.name)
        if (a.type === 'image') {
          sources.set(c.id, file.el)
          continue
        }
        const cache = prepared(c)
        if (!videos.has(c.id)) videos.set(c.id, await sourceVideo(cache?.url || file.url, signal))
        const video = videos.get(c.id)
        const pos = timing(c, t - c.start).time
        const time = Math.min(Math.max(0, video.duration - 0.0001), cache ? cache.mapTime(pos) : pos)
        if (Math.abs(video.currentTime - time) > 1e-6) {
          const ready = wait(video, 'seeked', signal)
          video.currentTime = time
          await ready
        }
        sources.set(c.id, video)
      }
      for (const [id, v] of videos)
        if (!sources.has(id)) {
          v.removeAttribute('src')
          v.load()
          videos.delete(id)
        }
      g.fillStyle = '#090a0e'
      g.fillRect(0, 0, q.width, q.height)
      g.save()
      g.translate((q.width - w * s) / 2, (q.height - h * s) / 2)
      g.scale(s, s)
      g.beginPath()
      g.rect(0, 0, w, h)
      g.clip()
      compositor.compose(g, t, sources, w, h)
      g.restore()
      await send(canvas, g, i)
    }
  } finally {
    for (const v of videos.values()) {
      v.removeAttribute('src')
      v.load()
    }
  }
}
export function delivery({ engine, state, toast, dialog, download, outputName }) {
  let task = null,
    range = {}
  function report(message) {
    toast(message + ' · 点击取消', true)
  }
  engine.prepared = prepared
  const cancel = () => task?.abort()
  async function guard(work) {
    if (task) throw Error('已有处理任务')
    task = new AbortController()
    const signal = task.signal
    document.body.classList.add('working')
    try {
      await work(signal)
    } catch (e) {
      throw Error(signal.aborted ? '已取消处理' : e.message)
    } finally {
      task = null
      document.body.classList.remove('working')
      toast('处理结束', false)
    }
  }
  engine.prepare = async (p) => {
    if (!p.clips.some((c) => (c.reverse || c.flow) && !prepared(c))) return
    await guard((s) => prepare(p, s, report))
    if (p !== engine.p) throw Error('时间线已变化，请重新播放')
  }
  async function deliver(q, rev) {
    engine.pause()
    const p = state().project,
      name = outputName()
    if (rev !== state().rev) throw Error('工程已变化，请重新设置')
    if (q.kind !== 'wav') engine.checkEffects?.()
    await guard(async (signal) => {
      let id
      try {
        if (q.kind !== 'wav') await prepare(p, signal, report, q)
        signal.throwIfAborted()
        let result
        if (q.kind === 'png') {
          await frames(engine, p, q, signal, async (canvas) => {
            result = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
          })
        } else {
          report('混合音轨')
          const audio = await mixdown(p, q, signal)
          if (q.kind === 'wav') result = audio
          else {
            id = (await post('begin' + settings({ ...q, rev }), audio, signal)).id
            await frames(engine, p, q, signal, async (canvas, g, index) => {
              const frame = g.getImageData(0, 0, q.width, q.height).data
              await post('frame?id=' + id + '&index=' + index, frame, signal)
              report('逐帧合成 ' + (index + 1) + ' / ' + q.frames)
            })
            report('完成编码')
            result = await post('finish?id=' + id, null, signal, true)
            id = null
          }
        }
        signal.throwIfAborted()
        if (!result?.size) throw Error('空输出文件')
        download(result, name + '.' + q.extension)
      } finally {
        if (id) await post('cancel?id=' + id).catch(() => {})
      }
    })
    toast('已提交下载')
  }
  function mark(which) {
    const t = engine.time
    if (which === 'in') range.from = t
    else range.to = t
    toast((which === 'in' ? '入点 ' : '出点 ') + t.toFixed(3) + ' s')
  }
  function show(o = {}) {
    const { project: p, rev } = state(),
      [w, h] = ratios[p.ratio]
    const defaults = {
      width: w,
      height: h,
      kind: 'video',
      fps: p.fps,
      codec: 'h264',
      mbps: 50,
      quality: 'high',
      from: range.from ?? 0,
      to: range.to ?? length(p),
      ...o,
    }
    if (o.kind === 'png')
      defaults.from = o.from ?? Math.min(engine.time, Math.max(0, length(p) - 1 / p.fps))
    const options = (map, key) =>
      Object.entries(map)
        .map(
          ([k, v]) =>
            '<option value="' +
            k +
            '" ' +
            (k === String(defaults[key]) ? 'selected' : '') +
            '>' +
            v +
            '</option>',
        )
        .join('')
    const field = (key, name, element) =>
      '<label class="outputRow" data-row="' + key + '"><span>' + name + '</span>' + element + '</label>'
    const select = (key, name, map) =>
      field(key, name, '<select id="out-' + key + '">' + options(map, key) + '</select>')
    const number = (key, name) =>
      field(key, name, '<input id="out-' + key + '" type="number" step="any">')
    const view = () =>
      Object.fromEntries(
        ['width', 'height', 'kind', 'fps', 'codec', 'mbps', 'quality', 'from', 'to'].map((k) => {
          const el = $('#out-' + k)
          return [k, el.type === 'number' ? el.valueAsNumber : el.value]
        }),
      )
    dialog(
      '导出 · ' + p.name,
      '',
      () => {
        const vals = view()
        if (vals.kind === 'live') return engine.play(true)
        const q = plan(p, vals)
        return deliver(q, rev)
      },
      '确认导出',
    )
    $('#modal p').outerHTML =
      '<div class="outputGrid">' +
      select('kind', '输出', {
        video: '视频 · FFmpeg',
        wav: '仅音频 · WAV',
        png: '单帧 · PNG',
        live: '实时 · 浏览器',
      }) +
      select('size', '分辨率', {
        1: '原画幅',
        2: '2K · 长边 2048',
        3: 'QHD · 长边 2560',
        4: '4K · 长边 3840',
        5: '自定义',
      }) +
      number('width', '宽度') +
      number('height', '高度') +
      select('codec', '编码', { h264: 'H.264 · MP4', hevc: 'H.265 · MP4', prores: 'ProRes · MOV' }) +
      select('quality', '编码质量', { fast: '快速 / Proxy', high: '高 / 422', best: '精细 / 422 HQ' }) +
      number('fps', '帧率') +
      number('mbps', '码率 Mbps') +
      number('from', '入点（秒）') +
      number('to', '出点（秒）') +
      '</div><p id="outInfo"></p>'
    for (const [key, v] of Object.entries(defaults))
      if ($('#out-' + key)?.type === 'number') $('#out-' + key).value = v
    if (o.width || o.height) $('#out-size').value = '5'
    let support
    const update = (e) => {
      if (e?.target.id === 'out-size') {
        const side = [0, Math.max(w, h), 2048, 2560, 3840][+e.target.value]
        if (side) {
          $('#out-width').value = Math.round((w * side) / Math.max(w, h) / 2) * 2
          $('#out-height').value = Math.round((h * side) / Math.max(w, h) / 2) * 2
        }
      }
      if (['out-width', 'out-height'].includes(e?.target.id)) $('#out-size').value = '5'
      const v = view(),
        video = v.kind === 'video',
        live = v.kind === 'live',
        png = v.kind === 'png'
      for (const row of document.querySelectorAll('.outputRow')) {
        const k = row.dataset.row
        row.hidden = !(
          k === 'kind' ||
          (!live && (k === 'from' || (k === 'to' && !png))) ||
          ((png || video) && ['size', 'width', 'height'].includes(k)) ||
          (video &&
            ['codec', 'quality', 'fps', 'mbps'].includes(k) &&
            !(v.codec === 'prores' && k === 'mbps'))
        )
      }
      const btn = $('#actions .accent')
      btn.disabled = false
      try {
        if (png) $('#out-to').value = length(p)
        const q = live ? null : plan(p, view())
        if (
          video &&
          support &&
          (!support.encoders?.includes(
            { hevc: 'libx265', h264: 'libx264', prores: 'prores_ks' }[q.codec],
          ) ||
            (q.codec !== 'prores' && !support.encoders.includes('aac')))
        )
          throw Error('本机 FFmpeg 缺失或不支持所选编码，请切换编码或实时导出')
        $('#outInfo').textContent = live
          ? '按原画幅实时录制整条时间线，24 Mbps，保持编辑页在前台。'
          : png
            ? '按入点截取一帧，独立于预览清晰度。'
            : (q.to - q.from).toFixed(3) +
              ' 秒 · ' +
              (video ? q.frames + ' 帧 · 输出比例不同时保留黑边' : '48 kHz · 双声道 · 16 位 PCM')
      } catch (err) {
        $('#outInfo').textContent = err.message
        btn.disabled = true
      }
    }
    const grid = $('.outputGrid')
    let lastKind = defaults.kind
    grid.oninput = (e) => {
      if (e.target.id === 'out-kind') {
        if (e.target.value === 'png')
          $('#out-from').value = Math.min(engine.time, Math.max(0, length(p) - 1 / p.fps))
        else if (lastKind === 'png') {
          $('#out-from').value = defaults.from
          $('#out-to').value = defaults.to
        }
        lastKind = e.target.value
      }
      update(e)
    }
    update()
    fetch('/api/native/status', { headers })
      .then((r) => r.json())
      .then((data) => {
        support = data
        if (grid.isConnected) update()
      })
      .catch(() => {})
  }
  return {
    show,
    mark,
    cancel,
    running: () => !!task,
    reset: () => {
      range = {}
    },
    sync: sweep,
  }
}
