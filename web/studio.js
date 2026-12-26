import { grades, asset, bandNames, bounds, end, get, gradeKeys, ratios, round, uid } from './model.js'
import { grade } from './color.js'
import { cutout, ready, initPortrait, models } from './matte.js'
import { motion, transcribe } from './analysis.js'

const $ = (s) => document.querySelector(s)
const range = (k, title, value, min, max, step = 1) =>
  '<label class="row adj"><span>' +
  title +
  '</span><input aria-label="' +
  title +
  '" type="range" min="' +
  min +
  '" max="' +
  max +
  '" step="' +
  step +
  '" value="' +
  value +
  '" data-adjust="' +
  k +
  '"><output>' +
  round(value) +
  '</output></label>'
const channels = { master: '总亮度', r: '红', g: '绿', b: '蓝' }
const colors = ['红', '橙', '黄', '绿', '青', '蓝', '紫', '粉']
const linear = [0, 25, 50, 75, 100]
const groups = {
  basic: {
    exposure: '曝光 EV',
    temperature: '色温',
    tint: '色调',
    contrast: '对比度',
    highlights: '高光',
    shadows: '阴影',
    whites: '白场',
    blacks: '黑场',
    saturation: '饱和度',
    vibrance: '自然饱和',
    fade: '褪色',
    gradeMix: '强度',
  },
  hsl: {},
  tones: {},
}
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
function visual(c) {
  return c && ['main', 'overlay'].includes(c.track)
}
function gradeOf(c) {
  return Object.fromEntries(gradeKeys.map((key) => [key, structuredClone(c[key])]))
}
function pixels(src) {
  const canvas = document.createElement('canvas')
  canvas.width = 192
  canvas.height = 108
  const ctx = canvas.getContext('2d')
  ctx.drawImage(src, 0, 0, 192, 108)
  return ctx.getImageData(0, 0, 192, 108).data
}
function measure(data) {
  const bins = Array.from({ length: 3 }, () => Array(64).fill(0))
  const sums = [0, 0, 0]
  let n = 0,
    dark = 0,
    bright = 0
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue
    const lum = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]
    n++
    if (lum < 4) dark++
    if (lum > 251) bright++
    for (let k = 0; k < 3; k++) {
      bins[k][data[i + k] >> 2]++
      sums[k] += data[i + k]
    }
  }
  return {
    bins,
    mean: sums.map((s) => round(s / (n || 1))),
    dark: round(dark / (n || 1)),
    bright: round(bright / (n || 1)),
  }
}
function plot(canvas, data, wave) {
  const ctx = canvas.getContext('2d'),
    w = canvas.width,
    h = canvas.height
  ctx.globalCompositeOperation = 'source-over'
  ctx.fillStyle = '#0e1114'
  ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = '#2b3238'
  for (let i = 1; i < 4; i++) {
    ctx.fillRect(0, (i * h) / 4, w, 1)
    ctx.fillRect((i * w) / 4, 0, 1, h)
  }
  ctx.globalCompositeOperation = 'lighter'
  if (wave) {
    ctx.fillStyle = '#75ecbb36'
    for (let i = 0; i < data.length; i += 4) {
      const y = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]
      ctx.fillRect((((i / 4) % 192) * w) / 192, (1 - y / 255) * (h - 2), 2, 2)
    }
  } else {
    const { bins } = measure(data)
    const peak = Math.sqrt(Math.max(1, ...bins.flat()))
    bins.forEach((arr, k) => {
      ctx.fillStyle = ['#ff39399c', '#29ed5c9c', '#3366ffab'][k]
      arr.forEach((v, i) => {
        const y = (Math.sqrt(v) / peak) * h
        ctx.fillRect((i * w) / 64, h - y, w / 64, y)
      })
    })
  }
}
function options(map, current) {
  return Object.entries(map)
    .map(
      ([k, name]) =>
        '<option value="' + k + '" ' + (k === current ? 'selected' : '') + '>' + name + '</option>',
    )
    .join('')
}
export function createStudio({
  engine,
  library,
  arts,
  current,
  state,
  commit,
  toast,
  esc,
  seek,
  isBusy,
}) {
  let mode = 'basic',
    band = 'orange',
    channel = 'master',
    wave = false,
    compare = false,
    copy,
    prevScope = 0
  let point = { x: 50, y: 50 },
    radius = 6,
    lang = 'zh',
    strength = 0.85,
    target = '',
    picked = false
  let inventory = {},
    job = null,
    abort
  const project = () => state().project
  const status = () => (job ? structuredClone(job) : { status: 'idle' })
  function panel(tab) {
    const c = current(),
      el = $('#bin'),
      top = $('#panel').scrollTop
    const a = c && asset(project(), c.asset)
    const name = c ? esc(a?.name || c.text) : '未选中片段'
    let h = '<div class="studio"><div class="sourceName">' + name + '</div>'
    if (tab === 'color') {
      if (!visual(c)) {
        el.innerHTML = '<p class="hint">选择主轨或叠加轨片段开始调色。</p>'
        return
      }
      h +=
        '<div class="scopeHead"><button id="scopeMode">' +
        (wave ? '亮度波形' : 'RGB 直方图') +
        ' ⇄</button><small>合成画面</small></div><canvas id="scope" width="384" height="134"></canvas>'
      h +=
        '<div class="line shortcuts"><button id="autoGrade">自动校正</button><button id="compareGrade">按住对比</button><button id="resetGrade">重置</button></div>'
      h +=
        '<div class="seg">' +
        Object.entries({ basic: '基础', hsl: 'HSL 分色', tones: '曲线' })
          .map(
            ([k, v]) =>
              '<button class="' +
              (mode === k ? 'on' : '') +
              '" data-grade-mode="' +
              k +
              '">' +
              v +
              '</button>',
          )
          .join('') +
        '</div>'
      if (mode === 'basic') {
        for (const [k, title] of Object.entries(groups.basic))
          h += range(k, title, c[k], ...bounds[k], bounds[k][1] <= 4 ? 0.01 : 1)
      } else if (mode === 'hsl') {
        h +=
          '<div class="swatches">' +
          Object.entries(bandNames)
            .map(
              ([k, hue], i) =>
                '<button class="' +
                (band === k ? 'chosen' : '') +
                '" aria-label="' +
                colors[i] +
                '" title="' +
                colors[i] +
                '" style="background:hsl(' +
                hue +
                ' 82% 57%)" data-band="' +
                k +
                '"></button>',
            )
            .join('') +
          '</div>'
        const values = c.bands[band] || [0, 0, 0]
        ;['色相 °', '饱和度', '明度'].forEach(
          (s, i) => (h += range('band' + i, s, values[i], i ? -100 : -60, i ? 100 : 60)),
        )
      } else {
        const points = c.tones[channel] || linear
        h +=
          '<select aria-label="曲线通道" id="channel">' +
          options(channels, channel) +
          '</select><svg id="toneGraph" viewBox="0 0 220 118"></svg>'
        points.forEach((v, i) => (h += range('tone' + i, linear[i] + '%', v, 0, 100)))
      }
      h +=
        '<div class="group">色彩预设</div><div class="line">' +
        ['暖阳', '海岸', '印片', '黑白']
          .map((s, i) => '<button data-look="' + Object.keys(grades)[i] + '">' + s + '</button>')
          .join('') +
        '</div>'
      h +=
        '<div class="line"><button id="grabGrade">复制调色</button><button id="pasteGrade" ' +
        (copy ? '' : 'disabled') +
        '>粘贴调色</button><button id="allGrade">同步到主轨</button></div>'
    } else {
      const badge = (k) =>
        inventory[k]?.ready ? '本机已缓存' : k === 'speech' ? '约 66 MB' : '约 10 MB'
      const sound = a?.duration && !c.hold
      const video = visual(c) && a?.type === 'video' && !c.hold
      h +=
        '<div class="group">语音转字幕<small>' +
        badge('speech') +
        '</small></div><div class="op"><select id="language" aria-label="识别语言">' +
        options(
          {
            zh: '中文',
            auto: '自动',
            en: '英语',
            ja: '日语',
            ko: '韩语',
            fr: '法语',
            de: '德语',
            es: '西班牙语',
          },
          lang,
        ) +
        '</select><button data-job="transcribe" ' +
        (sound ? '' : 'disabled') +
        '>识别所选片段</button></div>'
      h += '<div class="group">智能人像抠图<small>' + badge('portrait') + '</small></div>'
      if (visual(c)) {
        h +=
          '<button class="accent" data-job="portrait">' +
          (c.portrait && ready() ? '关闭人像抠图' : '启用人像抠图') +
          '</button>'
        if (c.portrait)
          h +=
            range('matteThreshold', '阈值', c.matteThreshold, 0, 1, 0.01) +
            range('matteSoftness', '边缘柔化', c.matteSoftness, 0.01, 1, 0.01)
      } else h += '<small>请先选择画面片段</small>'
      h += '<hr><div class="group">运动跟踪</div>'
      if (video) {
        const list = project().clips.filter(
          (t) =>
            ['text', 'overlay'].includes(t.track) &&
            t.id !== c.id &&
            t.start < end(c) &&
            end(t) > c.start,
        )
        if (!list.some((t) => t.id === target)) target = ''
        h +=
          '<select id="trackTarget" aria-label="跟随对象"><option value="">锁定主体 · 移动画面</option>' +
          list
            .map(
              (t) =>
                '<option value="' +
                t.id +
                '" ' +
                (target === t.id ? 'selected' : '') +
                '>跟随 · ' +
                esc(t.text || asset(project(), t.asset).name) +
                '</option>',
            )
            .join('') +
          '</select>'
        h +=
          '<div class="line"><button id="pickPoint">画面选点</button><small id="coordinates">' +
          point.x.toFixed(1) +
          '%, ' +
          point.y.toFixed(1) +
          '%</small></div>'
        h +=
          range('radius', '范围 %', radius, 3, 14) +
          '<button class="secondary" data-job="track">生成跟踪关键帧</button>'
        h +=
          '<div class="group">画面防抖</div>' +
          range('strength', '强度', strength, 0, 1, 0.05) +
          '<button class="secondary" data-job="stabilize">分析并稳定画面</button><p class="hint">分析后以线性关键帧替换区间内的运动，可撤销。跟踪从重叠区间首帧开始。</p>'
      } else h += '<small>请先选择视频片段</small>'
      h +=
        '<p class="hint">首次使用语音或抠图功能时下载对应组件，素材在本机处理。跟踪和防抖无需下载。</p>'
    }
    el.innerHTML = h + '</div>'
    $('#panel').scrollTop = top
    const root = el.firstElementChild
    if (visual(c) && project().locked.includes(c.lane || c.track))
      for (const control of root.querySelectorAll(
        '[data-adjust]:not([data-adjust=radius]):not([data-adjust=strength])',
      ))
        control.disabled = true
    const click = (sel, fn) => {
      const node = root.querySelector(sel)
      if (node)
        node.onclick = () => {
          try {
            fn()
          } catch (e) {
            toast(e.message)
          }
        }
    }
    for (const b of root.querySelectorAll('[data-grade-mode]'))
      b.onclick = () => {
        mode = b.dataset.gradeMode
        panel(tab)
      }
    for (const b of root.querySelectorAll('[data-band]'))
      b.onclick = () => {
        band = b.dataset.band
        panel(tab)
      }
    for (const b of root.querySelectorAll('[data-look]'))
      b.onclick = () => commit([{ op: 'grade', id: c.id, reset: true, props: grades[b.dataset.look] }])
    if ($('#channel'))
      $('#channel').onchange = (e) => {
        channel = e.target.value
        panel(tab)
      }
    if ($('#language')) $('#language').onchange = (e) => (lang = e.target.value)
    if ($('#trackTarget')) $('#trackTarget').onchange = (e) => (target = e.target.value)
    click('#resetGrade', () => commit([{ op: 'grade', id: c.id, reset: true }]))
    click('#grabGrade', () => {
      copy = gradeOf(c)
      $('#pasteGrade').disabled = false
      toast('已复制调色参数')
    })
    click('#pasteGrade', () => commit([{ op: 'grade', id: c.id, props: copy }]))
    click('#allGrade', () =>
      commit(
        project()
          .clips.filter((t) => t.track === 'main')
          .map((t) => ({ op: 'grade', id: t.id, fromId: c.id })),
      ),
    )
    click('#autoGrade', () => launch({ task: 'auto', id: c.id }))
    click('#scopeMode', () => {
      wave = !wave
      panel(tab)
    })
    click('#pickPoint', () => {
      const t = target && get(project(), target)
      seek(Math.max(c.start, t?.start || 0))
      picked = true
      engine.canvas.style.cursor = 'crosshair'
      toast('请点击画面中纹理清晰的目标，Esc 取消')
    })
    for (const b of root.querySelectorAll('[data-job]'))
      b.onclick = () => {
        try {
          launch({
            task: b.dataset.job,
            id: c.id,
            language: lang,
            enabled: !(c.portrait && ready()),
            ...point,
            radius,
            strength,
            target: target || undefined,
          })
        } catch (e) {
          toast(e.message)
        }
      }
    const compareNode = $('#compareGrade')
    if (compareNode)
      compareNode.onpointerdown = (e) => {
        compareNode.setPointerCapture(e.pointerId)
        if (engine.recording) return
        compare = true
        engine.draw()
        scope(true)
        compareNode.onlostpointercapture = () => {
          compare = false
          engine.draw()
          scope(true)
        }
      }
    function graph(points) {
      const el = $('#toneGraph')
      if (el)
        el.innerHTML =
          '<path stroke="#646a72" d="M6 112L214 6" stroke-dasharray="4 4"/><polyline stroke="' +
          { r: '#ff7171', g: '#65e897', b: '#62afff', master: '#d6f8a7' }[channel] +
          '" points="' +
          points.map((v, i) => [6 + 52 * i, 112 - v * 1.06].join(',')).join(' ') +
          '"/>' +
          points
            .map(
              (v, i) =>
                '<circle cx="' + (6 + 52 * i) + '" cy="' + (112 - v * 1.06) + '" r="3" fill="#fff"/>',
            )
            .join('')
    }
    if (visual(c)) graph(c.tones[channel] || linear)
    function values(el) {
      const k = el.dataset.adjust,
        v = el.valueAsNumber
      if (k === 'radius') {
        radius = v
        return
      }
      if (k === 'strength') {
        strength = v
        return
      }
      if (k.startsWith('band')) {
        const arr = [...(c.bands[band] || [0, 0, 0])]
        arr[+k.at(-1)] = v
        return { bands: { ...c.bands, [band]: arr } }
      }
      if (k.startsWith('tone')) {
        const arr = [...(c.tones[channel] || linear)]
        arr[+k.at(-1)] = v
        graph(arr)
        return { tones: { ...c.tones, [channel]: arr } }
      }
      return { [k]: v }
    }
    root.oninput = (e) => {
      const el = e.target
      if (!el.dataset.adjust) return
      el.nextElementSibling.value = el.value
      const props = values(el)
      if (!props || isBusy() || project().locked.includes(c.lane || c.track)) return
      engine.p = { ...project(), clips: project().clips.map((v) => (v === c ? { ...v, ...props } : v)) }
      engine.draw()
      scope(true)
    }
    root.onchange = (e) => {
      if (!e.target.dataset.adjust) return
      const props = values(e.target)
      if (props) commit([{ op: 'set', id: c.id, props }])
    }
    scope(true)
  }
  function scope(force = false) {
    const el = $('#scope')
    if (!el || (!force && performance.now() - prevScope < 180)) return
    prevScope = performance.now()
    plot(el, pixels(engine.canvas), wave)
  }
  function stopPicking() {
    picked = false
    engine.canvas.style.cursor = ''
  }
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') stopPicking()
  })
  engine.canvas.addEventListener(
    'pointerdown',
    (e) => {
      if (!picked) return
      e.stopImmediatePropagation()
      stopPicking()
      const box = engine.canvas.getBoundingClientRect(),
        s = Math.min(box.width / engine.canvas.width, box.height / engine.canvas.height)
      const x = 50 + (100 * (e.clientX - box.left - box.width / 2)) / (s * engine.canvas.width)
      const y = 50 + (100 * (e.clientY - box.top - box.height / 2)) / (s * engine.canvas.height)
      if (Math.min(x, y, 100 - x, 100 - y) < 2) return toast('请在画布内重新选择')
      point = { x, y }
      if ($('#coordinates')) $('#coordinates').textContent = x.toFixed(1) + '%, ' + y.toFixed(1) + '%'
      toast('跟踪点已设置')
    },
    true,
  )
  function report() {
    let el = $('#job')
    if (!el) {
      el = document.createElement('div')
      el.id = 'job'
      document.body.append(el)
    }
    el.hidden = false
    el.innerHTML =
      '<span>' +
      esc(job.message) +
      '</span><progress max="1" value="' +
      job.progress +
      '"></progress><button>' +
      (job.status === 'running' ? '取消' : '关闭') +
      '</button>'
    el.querySelector('button').onclick = () => {
      if (job.status === 'running') abort.abort()
      else el.hidden = true
    }
  }
  function launch(q) {
    if (q.task === 'status') return status()
    if (q.task === 'scope') return measure(pixels(engine.canvas))
    if (q.task === 'cancel') {
      if (!job || job.jobId !== q.jobId) throw Error('任务编号不匹配')
      if (job?.status === 'running') abort.abort()
      return status()
    }
    if (isBusy()) throw Error('请先完成当前编辑、录音或导出')
    if (job?.status === 'running') throw Error('已有任务运行中')
    const source = get(project(), q.id)
    if (!source) throw Error('片段不存在')
    if (!['portrait', 'track', 'stabilize', 'transcribe', 'auto'].includes(q.task))
      throw Error('未知操作')
    if (q.enabled !== undefined && typeof q.enabled !== 'boolean') throw Error('开关参数无效')
    const a = asset(project(), source.asset)
    if (!a) throw Error('请选择音频或画面素材')
    const file = library.get(a.id)
    if (a.type !== 'scene' && !file && !(q.task === 'portrait' && q.enabled === false))
      throw Error('请先重新关联离线素材')
    const target = q.task === 'track' && q.target ? get(project(), q.target) : null
    if (
      q.task === 'track' &&
      q.target &&
      (!target || !['text', 'overlay'].includes(target.track) || target === source)
    )
      throw Error('请选择重叠的文字或叠加片段')
    if (
      project().locked.includes(
        q.task === 'transcribe' ? 'text' : (target || source).lane || (target || source).track,
      )
    )
      throw Error('请先解锁目标轨道')
    if (
      q.task === 'transcribe' &&
      q.language !== undefined &&
      !['zh', 'auto', 'en', 'ja', 'ko', 'fr', 'de', 'es'].includes(q.language)
    )
      throw Error('语言无效')
    if (q.task === 'transcribe' && source.reverse) throw Error('请在倒放前识别语音')
    if (q.task === 'transcribe' && (!a.duration || source.hold)) throw Error('请选择有音轨的视频或音频')
    if (q.task !== 'transcribe' && !visual(source)) throw Error('请选择画面片段')
    if (['track', 'stabilize'].includes(q.task) && (a.type !== 'video' || source.hold))
      throw Error('请选择可播放的视频')
    for (const [key, min, max] of [
      ['x', 0, 100],
      ['y', 0, 100],
      ['radius', 3, 14],
      ['rate', 2, 30],
      ['strength', 0, 1],
      ['crop', 0, 25],
    ]) {
      if (q[key] !== undefined && (!Number.isFinite(q[key]) || q[key] < min || q[key] > max))
        throw Error(key + ' 超出范围')
    }
    engine.pause()
    stopPicking()
    const rev = state().rev
    abort = new AbortController()
    const signal = abort.signal
    job = {
      jobId: uid(),
      timelineId: state().activeId,
      task: q.task,
      clip: source.id,
      status: 'running',
      progress: 0,
      message: '准备处理',
    }
    function progress(message, value) {
      job.message = message + ' · ' + Math.round(value * 100) + '%'
      job.progress = value
      report()
    }
    report()
    const data = {
      source,
      target,
      url: file?.url,
      ratio: ratios[project().ratio],
      options: q,
      signal,
      progress,
    }
    async function run() {
      if (q.task === 'transcribe') return transcribe(data, () => models('speech'))
      if (q.task === 'track' || q.task === 'stabilize') return motion(data)
      if (q.task === 'portrait') {
        if (q.enabled !== false) {
          progress('载入人像模型', 0.2)
          await initPortrait(true)
          signal.throwIfAborted()
          const src = a.type === 'scene' ? arts[a.scene] : file.el
          cutout(src, source)
        }
        return {
          ops: [{ op: 'set', id: q.id, props: { portrait: q.enabled !== false } }],
          summary: { portrait: q.enabled !== false },
        }
      }
      if (q.task === 'auto') {
        const live = engine.nodes.get(source.id)?.el
        const src = a.type === 'scene' ? arts[a.scene] : live?.readyState >= 2 ? live : file.el
        const {
          mean: [r, g, b],
          dark,
          bright,
        } = measure(pixels(src))
        const l = 0.213 * r + 0.715 * g + 0.072 * b
        const props = {
          exposure: round(clamp(Math.log2(115 / Math.max(l, 1)), -1, 1)),
          temperature: round(clamp((b - r) * 0.48, -28, 28)),
          tint: round(clamp((g - (r + b) / 2) * 0.5, -20, 20)),
          shadows: Math.min(35, Math.round(14 + dark * 100)),
          highlights: -Math.min(45, Math.round(12 + bright * 100)),
          gradeMix: 1,
        }
        return { ops: [{ op: 'grade', id: q.id, props }], summary: props }
      }
      throw Error('未知操作')
    }
    run()
      .then(async ({ ops, summary }) => {
        signal.throwIfAborted()
        if (state().rev !== rev) throw Error('分析期间工程已变化，结果未写入，请重试')
        if (!(await commit(ops))) throw Error('结果未提交，请检查版本和轨道锁定状态')
        job = {
          ...job,
          progress: 1,
          status: 'done',
          rev: state().rev,
          summary,
          message: summary.stopped
            ? '跟踪至时间线 ' +
              summary.until.toFixed(2) +
              ' 秒后丢失目标，已保留 ' +
              summary.keyframes +
              ' 个关键帧'
            : summary.miss
              ? '防抖完成 · ' +
                summary.miss +
                ' / ' +
                (summary.keyframes - 1) +
                ' 个区间匹配不足，建议复查'
              : summary.captions
                ? '已生成 ' + summary.captions + ' 条字幕'
                : summary.keyframes
                  ? '已生成 ' + summary.keyframes + ' 个关键帧'
                  : '已应用到选中片段',
        }
      })
      .catch((e) => {
        job = {
          ...job,
          status: signal.aborted ? 'cancelled' : 'failed',
          message: signal.aborted ? '已取消' : e.message,
        }
      })
      .finally(() => {
        report()
        refresh()
      })
    return status()
  }
  async function refresh() {
    try {
      inventory = await models()
      if ($('#language')) panel('smart')
    } catch {}
  }
  refresh()
  engine.process = (src, c) => {
    if (c.portrait && ready()) src = cutout(src, c)
    if (!engine.recording && compare && current()?.id === c.id) return src
    return grade(src, c)
  }
  engine.original = (id) => !engine.recording && compare && current()?.id === id
  engine.checkEffects = () => {
    if (job?.status === 'running') throw Error('请等待分析完成或取消任务')
    if (project().clips.some((c) => c.portrait) && !ready())
      throw Error('请在智能工具中载入人像模型后再导出')
  }
  function restore() {
    compare = false
    stopPicking()
    if (project().clips.some((c) => c.portrait) && !ready())
      initPortrait()
        .then(() => engine.draw())
        .catch((e) => toast(e.message))
  }
  return { panel, scope, launch, restore, stopPicking }
}
