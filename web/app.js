import {
  main,
  laneId,
  defaultLanes,
  curves,
  blends,
  easings,
  asset,
  get,
  uid,
  end,
  length,
  empty,
  templates,
  tracks,
  transitions,
  filters,
  ratios,
  round,
  pose,
  parseSrt,
  srt,
} from './model.js'
import {
  Engine,
  arts,
  transition,
  initArt,
  linkDisk,
  loadFile,
  library,
  preview,
  offline,
} from './engine.js'
import { icon, btn } from './icons.js'

const $ = (s) => document.querySelector(s)
const esc = (s) =>
  String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
const options = (map, current) =>
  Object.entries(map)
    .map(
      ([k, v]) =>
        '<option value="' +
        esc(k) +
        '" ' +
        (String(current) === k ? 'selected' : '') +
        '>' +
        esc(v) +
        '</option>',
    )
    .join('')
const menu = {
  media: '素材',
  audio: '音频',
  text: '文字',
  transition: '转场',
  effect: '滤镜',
  template: '模板',
}
const engine = new Engine($('#screen canvas'), tick)
let studio, desk
let disk = []
let p,
  state,
  selected,
  tab = 'media',
  zoom = 55,
  busy = false,
  drag = null,
  timer,
  confirmAction,
  rec,
  listen
const current = () => get(p, selected)
const active = () => state.timelines.find((t) => t.id === state.activeId)
const positions = new Map()
const outputName = () => p.name + ' - ' + active().title
function sequences() {
  const tabs = $('#tabs')
  const x = tabs.scrollLeft
  tabs.innerHTML = state.timelines
    .map(
      (t) =>
        '<button role="tab" aria-selected="' +
        (t.id === state.activeId) +
        '" title="' +
        esc(t.title) +
        ' · ' +
        t.count +
        ' 个片段 · ' +
        t.duration.toFixed(2) +
        ' 秒" data-act="switch:' +
        t.id +
        '">' +
        icon('main') +
        '<span>' +
        esc(t.title) +
        '</span><small>' +
        esc(t.ratio) +
        '</small></button>',
    )
    .join('')
  tabs.scrollLeft = x
  const el = tabs.querySelector('[aria-selected=true]')
  if (el)
    tabs.scrollLeft = Math.max(
      el.offsetLeft + el.offsetWidth - tabs.clientWidth,
      Math.min(el.offsetLeft, tabs.scrollLeft),
    )
  $('[data-act="sequence:transfer"]').disabled = !current() || state.timelines.length === 1
}
function sequenceDialog(kind) {
  const t = active(),
    list = state.timelines
  if (kind === 'manage') {
    dialog('管理时间线', '共 ' + list.length + ' 条 · 素材库由整个工程共享')
    $('#modal').insertAdjacentHTML(
      'beforeend',
      list
        .map(
          (x, i) =>
            '<div class="seq-row"><button class="' +
            (x === t ? 'on' : '') +
            '" data-act="switch:' +
            x.id +
            '">' +
            esc(x.title) +
            '</button><small>' +
            x.ratio +
            ' · ' +
            x.duration.toFixed(1) +
            's</small><button data-act="earlier:' +
            x.id +
            '" ' +
            (i ? '' : 'disabled') +
            ' title="上移">↑</button><button data-act="later:' +
            x.id +
            '" ' +
            (i + 1 === list.length ? 'disabled' : '') +
            ' title="下移">↓</button><button data-act="removeSeq:' +
            x.id +
            '" ' +
            (list.length === 1 ? 'disabled' : '') +
            ' title="删除时间线">' +
            icon('delete') +
            '</button></div>',
        )
        .join(''),
    )
    $('#modal').insertAdjacentHTML(
      'beforeend',
      '<div class="line"><button data-act="seqMenu:rename">重命名</button><button data-act="seqMenu:duplicate">创建变体</button><button data-act="seqMenu:transfer">跨线剪辑</button></div>',
    )
    return
  }
  if (kind === 'transfer') {
    if (!current() || list.length < 2) throw Error('请先选择片段并创建另一条时间线')
    const id = selected
    dialog(
      '跨时间线剪辑',
      '主轨片段追加到末尾，其他轨道保留原来的时间位置。',
      async () => {
        const target = $('#targetSeq').value
        const clips = Array.from(
          document.querySelectorAll('#transferList input:checked'),
          (el) => el.value,
        )
        if (!clips.length) throw Error('请至少选择一个片段')
        if (await write({ action: 'transfer', target, clips, move: $('#moveSeq').checked }))
          toast('已添加到 ' + state.timelines.find((x) => x.id === target).title)
      },
      '应用',
    )
    $('#modal').insertAdjacentHTML(
      'beforeend',
      '<label class="row"><span>目标</span><select id="targetSeq">' +
        options(Object.fromEntries(list.filter((x) => x !== t).map((x) => [x.id, x.title]))) +
        '</select></label><label><input type="checkbox" id="moveSeq"> 移动片段，从原时间线移除</label>',
    )
    $('#modal').insertAdjacentHTML(
      'beforeend',
      '<div class="line"><button id="chooseAll">全选片段</button><button id="chooseNone">清空选择</button></div><div id="transferList">' +
        p.clips
          .map(
            (c) =>
              '<label><input type="checkbox" value="' +
              c.id +
              '" ' +
              (c.id === id ? 'checked' : '') +
              '><small>' +
              tracks[c.track] +
              ' · ' +
              fmt(c.start) +
              '</small><span>' +
              esc(label(c)) +
              '</span></label>',
          )
          .join('') +
        '</div>',
    )
    for (const key of ['chooseAll', 'chooseNone'])
      $('#' + key).onclick = () =>
        document
          .querySelectorAll('#transferList input')
          .forEach((input) => (input.checked = key === 'chooseAll'))
    return
  }
  const rename = kind === 'rename',
    variant = kind === 'duplicate'
  let n = list.length + 1,
    title
  do {
    title = variant ? t.title.slice(0, 65) + ' · ' + n : '时间线 ' + String(n).padStart(2, '0')
    n++
  } while (list.some((x) => x.title === title))
  dialog(
    rename ? '重命名时间线' : variant ? '从当前剪辑创建变体' : '新建空白时间线',
    variant ? '沿用当前剪辑与共享素材，之后的修改独立生效。' : '',
    () => {
      const body = { action: kind, title: $('#seqName').value.trim() }
      if (!rename) {
        body.ratio = $('#seqRatio').value
        body.fps = Number($('#seqFps').value)
      }
      return write(body)
    },
    rename ? '确定' : '创建',
  )
  $('#modal').insertAdjacentHTML(
    'beforeend',
    '<label class="row"><span>名称</span><input maxlength="80" id="seqName" value="' +
      esc(rename ? t.title : title) +
      '"></label>' +
      (rename
        ? ''
        : '<label class="row"><span>画幅</span><select id="seqRatio">' +
          $('#ratio').innerHTML +
          '</select></label><label class="row"><span>帧率</span><select id="seqFps">' +
          $('#fps').innerHTML +
          '</select></label>'),
  )
  if (!rename) {
    $('#seqRatio').value = t.ratio
    $('#seqFps').value = t.fps
  }
  $('#seqName').select()
  $('#seqName').onkeydown = (e) => {
    if (e.key === 'Enter' && !e.isComposing) $('#actions .accent').click()
  }
}
const fmt = (n) =>
  [Math.floor(n / 60), Math.floor(n % 60), Math.floor((n % 1) * p.fps + 0.00001)]
    .map((x) => String(x).padStart(2, '0'))
    .join(':')
const snap = (n) => round(Math.round(n * p.fps) / p.fps)
const label = (c) => (c.track === 'text' ? c.text : asset(p, c.asset)?.name)
const opSet = (id, props) => ({ op: 'set', id, props })
const change = (props, id = selected) => commit([opSet(id, props)])
function toast(msg, keep = false) {
  clearTimeout(timer)
  $('#toast').textContent = msg
  $('#toast').hidden = false
  if (!keep) timer = setTimeout(() => ($('#toast').hidden = true), 3400)
}
function dialog(title, body, fn, ok = '确定') {
  engine.pause()
  $('#modal').innerHTML = '<h3>' + esc(title) + '</h3><p>' + esc(body) + '</p>'
  $('#actions').innerHTML =
    (fn ? '<button data-act="cancel">取消</button>' : '') +
    '<button class="accent" data-act="confirm">' +
    ok +
    '</button>'
  confirmAction = fn
  $('dialog').showModal()
}
function download(blob, name) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}
const headers = { 'X-Luma': '1', 'Content-Type': 'application/json' }
async function api(body) {
  const res = await fetch('/api/project', {
    headers,
    method: body ? 'POST' : 'GET',
    body: body && JSON.stringify({ ...body, rev: state.rev }),
  })
  const v = await res.json()
  if (!res.ok) throw Error(v.error)
  return v
}
function sync(data, id) {
  const switching = state && state.activeId !== data.activeId
  if (switching) {
    positions.set(state.activeId, { time: engine.time, zoom, scroll: $('#scroll').scrollLeft, selected })
    listen?.pause()
  }
  state = data
  p = data.project
  if (!state.timelines) {
    state.activeId = 'legacy'
    state.timelines = [
      {
        id: 'legacy',
        title: '旧版 · 请转到 4387',
        ratio: p.ratio,
        count: p.clips.length,
        duration: length(p),
      },
    ]
    $('#sequences').hidden = true
  }
  const pos = positions.get(state.activeId)
  if (switching) {
    selected = pos?.selected
    engine.time = pos?.time || 0
    $('#inspector').scrollTop = 0
  }
  if (!data.format)
    for (const c of p.clips)
      for (const [key, v] of Object.entries({
        hue: 0,
        tolerance: 0.22,
        softness: 0.12,
        pan: 0,
        bass: 0,
        treble: 0,
        lowCut: 0,
        duck: 0,
      }))
        c[key] ??= v

  selected = get(p, id) ? id : get(p, selected) ? selected : main(p)[0]?.id || p.clips[0]?.id
  desk?.sync(switching)
  engine.update(p)
  studio?.restore()
  for (const a of offline(p).filter((a) => a.id.startsWith('disk_'))) {
    linkDisk(a)
      .catch((e) => {
        if (!desk || a.type !== 'video') throw e
        return desk.nativeDisk(a)
      })
      .then(() => {
        if (p === data.project) {
          bin()
          timeline()
          engine.draw()
        }
      })
      .catch(() => toast('目录素材离线，请检查原文件'))
  }
  $('#name').value = p.name
  $('#name').style.width = Math.max(7, p.name.length + 2) + 'em'
  $('#saved').textContent = state.dirty ? '未保存' : '已保存'
  $('#ratio').value = p.ratio
  $('#fps').value = p.fps
  bin()
  inspect()
  sequences()
  if (switching && !pos) fit()
  else {
    if (switching) zoom = pos.zoom
    timeline()
  }
  if (switching) $('#scroll').scrollLeft = pos?.scroll || 0
}
async function write(body, id) {
  if (rec?.state === 'recording') return toast('请先结束配音')
  if (busy || engine.recording || desk?.out.running()) return toast('请等待当前操作完成')
  busy = true
  engine.pause()
  try {
    sync(await api(body), id)
    return true
  } catch (e) {
    toast(e.message)
    try {
      sync(await api())
    } catch {}
  } finally {
    busy = false
  }
}
const commit = (ops, id) => write({ ops }, id)
function replace(next) {
  dialog(
    '切换工程',
    '将切换整个工程，包括所有时间线。可以撤销，关闭服务前请记得保存。',
    async () => {
      if (await write({ action: 'replace', project: next })) {
        engine.seek(0)
        fit()
      }
    },
    '切换',
  )
}
let controlling = false
async function bridge(body) {
  return (await fetch('/api/control', { headers, method: 'POST', body: JSON.stringify(body) })).json()
}
async function remote() {
  if (controlling || document.hidden || busy || drag || $('dialog').open) return
  controlling = true
  try {
    const { request: q, ticket } = await bridge({
      type: 'claim',
      rev: state.rev,
      jobId: studio?.launch({ task: 'status' }).jobId,
    })
    if (!ticket) return
    let result
    try {
      if (q.rev !== state.rev || busy || drag || $('dialog').open) throw Error('编辑器状态已改变')
      const { command, id, at, panel } = q
      if ((engine.recording || desk?.out.running()) && !['status', 'cancel_export'].includes(command))
        throw Error('导出期间不可操作')
      if (rec?.state === 'recording' && !['status', 'stop_record'].includes(command))
        throw Error('正在录音')
      if (command === 'studio' && studio) {
        result = studio.launch(q.options)
      } else {
        switch (command) {
          case 'status':
            break
          case 'seek':
            if (!Number.isFinite(at) || at < 0 || at > length(p)) throw Error('时间超出范围')
            seek(at)
            break
          case 'select':
            if (!get(p, id)) throw Error('片段不存在')
            select(id)
            seek(current().start)
            break
          case 'pause':
            engine.pause()
            listen?.pause()
            break
          case 'play':
            if (!engine.playing) {
              if (!navigator.userActivation.hasBeenActive)
                dialog('允许播放', '客户端请求播放当前时间线。', play, '播放')
              else {
                listen?.pause()
                if (p.clips.some((c) => c.reverse || c.flow)) play()
                else await engine.play()
              }
            }
            break
          case 'prev':
          case 'next':
          case 'fit':
          case 'minus':
          case 'plus':
          case 'export':
            await action(command, command === 'export' ? q.options : undefined)
            break
          case 'panel':
            if (!Object.hasOwn(menu, panel)) throw Error('未知面板')
            await action('tab', panel)
            break
          case 'listen':
            if (asset(p, id)?.type !== 'audio') throw Error('需要音频素材')
            await action('listen', id)
            break
          case 'pointIn':
          case 'pointOut':
            await action(command)
            break
          case 'select_many':
            if (!desk || !Array.isArray(q.ids) || !q.ids.every((id) => get(p, id)))
              throw Error('请检查片段编号')
            desk.choose(q.ids)
            break
          case 'cancel_export':
            desk?.out.cancel()
            if (engine.recording) $('#toast').click()
            break
          case 'stop_record':
            if (rec?.state === 'recording') await record()
            break
          case 'record':
          case 'full':
          case 'nativePick':
          case 'import':
          case 'open':
          case 'download':
          case 'subs':
          case 'onlySubs':
          case 'srt': {
            const labels = {
              record: '开始录音',
              full: '切换全屏',
              import: '选择本地媒体',
              nativePick: '使用 FFmpeg 读取媒体',
              open: '打开工程文件',
              download: '下载工程',
              subs: '下载全部文字',
              onlySubs: '下载字幕',
              srt: '选择 SRT',
            }
            dialog(
              '来自 MCP 的操作请求',
              labels[command] + ' · ' + active().title,
              async () => {
                if (command === 'record') await action('tab', 'audio')
                return action(command)
              },
              '允许',
            )
            break
          }
          default:
            throw Error('未知控制指令')
        }
        result = {
          rev: state.rev,
          activeId: state.activeId,
          selected,
          time: engine.time,
          playing: engine.playing,
          recording: rec?.state === 'recording',
          exporting: engine.recording || !!desk?.out.running(),
          selection: desk?.ids(),
          awaitingConfirmation: $('dialog').open,
          panel: tab,
          zoom,
        }
      }
    } catch (e) {
      result = { error: e.message }
    }
    await bridge({ type: 'reply', ticket, result })
  } finally {
    controlling = false
  }
}
async function poll() {
  if (
    busy ||
    drag ||
    $('dialog').open ||
    (document.activeElement.matches('input:not([type=range]),textarea') && !desk?.out.running())
  )
    return
  const rev = state.rev
  try {
    const r = await fetch('/api/status', { headers })
    const v = await r.json()
    $('#mcp i').style.background = ''
    if (v.rev === rev && v.pending) await remote()
    if (v.rev !== rev && !desk?.out.running() && !engine.recording && rec?.state !== 'recording') {
      const data = await api()
      if (!busy && !drag && state.rev === rev && !engine.recording) {
        if (
          data.activeId === state.activeId &&
          data.projectId === state.projectId &&
          JSON.stringify(data.settings) === JSON.stringify(state.settings) &&
          JSON.stringify(data.project) === JSON.stringify(p)
        ) {
          state = data
          $('#saved').textContent = state.dirty ? '未保存' : '已保存'
          sequences()
          for (const k of ['undo', 'redo']) $('[data-act="' + k + '"]').disabled = !state[k]
        } else sync(data)
        toast('时间线已同步')
      }
    }
  } catch {
    $('#mcp i').style.background = '#f38067'
  }
}
function tick() {
  if (!p) return
  studio?.scope()
  const c = current()
  if (c?.keys.length && !drag && !document.activeElement.closest('#inspector')) {
    for (const [k, value] of Object.entries(pose(c, engine.time - c.start))) {
      document.querySelectorAll('[data-field="' + k + '"]').forEach((el) => (el.value = round(value)))
    }
  }
  $('#clock').innerHTML =
    '<strong>' + fmt(engine.time) + '</strong><span> / ' + fmt(length(p)) + '</span>'
  const button = $('#play')
  if (button && button.dataset.state !== String(engine.playing)) {
    button.innerHTML = icon(engine.playing ? 'pause' : 'play')
    button.dataset.state = engine.playing
  }
  if ($('#needle')) {
    const x = engine.time * zoom
    $('#needle').style.left = x + 'px'
    const scroll = $('#scroll')
    if (engine.playing && (x > scroll.scrollLeft + scroll.clientWidth - 15 || x < scroll.scrollLeft))
      scroll.scrollLeft = Math.max(0, x - 60)
  }
  document.body.classList.toggle('busy', engine.recording)
  if (engine.recording)
    toast('正在导出 ' + Math.round((engine.time / length(p)) * 100) + '% · 点此取消', true)
}
function card(action, name, img = '', badge = '', style = '') {
  return (
    '<button class="card" data-act="' +
    action +
    '" title="' +
    esc(name) +
    '">' +
    (img
      ? '<img alt="" style="' + style + '" src="' + img + '">'
      : '<div class="pic">' + icon('audio') + '</div>') +
    (badge ? '<b>' + esc(badge) + '</b>' : '') +
    '<span>' +
    esc(name) +
    '</span></button>'
  )
}
function group(title, content, more = '') {
  return (
    '<div class="group">' +
    title +
    '<small>' +
    more +
    '</small></div><div class="grid">' +
    content +
    '</div>'
  )
}
function bin() {
  $('nav').innerHTML = Object.entries(menu)
    .map(
      ([key, name]) =>
        '<button class="' +
        (key === tab ? 'on' : '') +
        '" data-act="tab:' +
        key +
        '">' +
        icon(key) +
        name +
        '</button>',
    )
    .join('')
  $('#section').textContent = menu[tab]
  studio?.stopPicking()
  if (studio && ['color', 'smart'].includes(tab)) return studio.panel(tab)
  const local = p.assets.filter(
    (a) => a.type !== 'scene' && (tab === 'audio' ? a.type === 'audio' : a.type !== 'audio'),
  )
  const cards = (list) =>
    list
      .map(
        (a) =>
          '<div class="item">' +
          card(
            'add:' + a.id,
            a.name,
            preview.get(a.id),
            a.type !== 'scene' && !library.has(a.id)
              ? '离线'
              : a.duration
                ? fmt(a.duration).slice(0, 5)
                : '',
          ) +
          (a.type === 'audio'
            ? ''
            : '<div class="asset-actions"><button data-act="swap:' +
              a.id +
              '" title="替换选中镜头">替换</button>' +
              btn('overlay', '添加画中画', 'pip:' + a.id) +
              '</div>') +
          '</div>',
      )
      .join('')
  let html = ''
  if (tab === 'media' || tab === 'audio') {
    html =
      '<button class="accent" data-act="import">' +
      icon('plus') +
      '导入' +
      (tab === 'audio' ? '音乐 / 音效' : '素材') +
      '</button>'
    if (tab === 'media')
      html += '<div class="line"><button data-act="browse">' + icon('file') + '素材目录</button></div>'
    const available = disk.filter((a) => !asset(p, a.id))
    if (available.length && tab === 'media')
      html +=
        '<div class="group">可引用文件</div>' +
        available
          .map((a) => '<button class="disk" data-act="disk:' + a.id + '">' + esc(a.name) + '</button>')
          .join('')
    if (local.length) html += group('本地素材', cards(local), local.length)
    if (tab === 'media') {
      html += group('内置风景', cards(p.assets.filter((a) => a.type === 'scene')), '04')
      html += '<p class="hint">点击添加到主轨，按住 Shift 点击添加画中画。也可直接拖入本地文件。</p>'
    } else {
      html +=
        '<div class="line"><button data-act="record">' +
        icon('voice') +
        (rec?.state === 'recording' ? '结束录音' : '录制配音') +
        '</button></div>'
      for (const a of local)
        html +=
          '<div class="line"><button data-act="listen:' +
          a.id +
          '">试听 / 停止</button><button data-act="voice:' +
          a.id +
          '">加到配音轨</button></div><small>' +
          esc(a.name) +
          '</small>'
      html +=
        '<p class="hint">使用自己有权使用的音频。可在属性中调整音量、变速和淡入淡出。录音结束会下载原始音频，重开工程时可重新关联。</p>'
    }
    if (offline(p).length) html += '<p class="hint">有离线素材，请重新选择同名、同大小的原文件。</p>'
  } else if (tab === 'text') {
    html =
      '<button class="accent" data-act="title:0">＋ 添加文字</button><div class="line"><button data-act="srt">导入 SRT</button><button data-act="subs">下载 SRT</button><button data-act="batch">批量校正</button><button data-act="onlySubs">仅下载字幕</button></div>'
    if (studio) html += '<button class="secondary" data-act="tab:smart">自动识别字幕</button>'
    html += group(
      '文字样式',
      ['大标题', '经典字幕', '衬线标题', '打字机', '重点标注', '弹入标题']
        .map(
          (s, i) =>
            '<button class="card" data-act="title:' +
            i +
            '"><div class="pic" style="' +
            [
              'font-weight:800',
              'text-decoration:underline',
              'font-family:serif',
              'font-family:monospace',
              'color:#cbff62',
              'font-style:italic',
            ][i] +
            '">' +
            s +
            '</div></button>',
        )
        .join(''),
    )
    html += group(
      '符号贴纸',
      ['★', '♥', '➜', '✦', '●', '◆']
        .map((s) => '<button class="pic" data-act="sticker:' + s + '">' + s + '</button>')
        .join(''),
    )
  } else if (tab === 'template') {
    html = group(
      '工程模板',
      templates
        .map(([name, , ratio, art], i) => card('tpl:' + i, name, preview.get('art' + art[0]), ratio))
        .join(''),
    )
  } else if (tab === 'effect') {
    const src = preview.get(current()?.asset) || preview.get('art0')
    html = group(
      '画面滤镜',
      Object.entries(filters)
        .map(([k, [name, f]]) => card('filter:' + k, name, src, '', 'filter:' + f))
        .join(''),
    )
  } else {
    html =
      '<div class="hint">选择主轨中第二段起的片段，点击应用入场转场。</div>' +
      group(
        '基础转场',
        Object.entries(transitions)
          .map(
            ([key, name]) =>
              '<button data-act="trans:' +
              key +
              '" class="card"><canvas width="224" height="126" class="swatch"></canvas><span>' +
              name +
              '</span></button>',
          )
          .join(''),
      )
  }
  $('#bin').innerHTML = html
  if (tab === 'transition') {
    document.querySelectorAll('.swatch').forEach((canvas) => {
      const ctx = canvas.getContext('2d')
      const type = canvas.parentElement.dataset.act.split(':')[1]
      const paint = (f) => {
        ctx.save()
        ctx.drawImage(arts[0], 0, 0, 224, 126)
        if (type !== 'none') {
          transition(ctx, type, f, 224, 126)
          ctx.drawImage(arts[1], 0, 0, 224, 126)
        }
        ctx.restore()
      }
      paint(0.44)
      let raf
      canvas.parentElement.onpointerenter = () => {
        if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
        const begin = performance.now()
        const animate = (now) => {
          if (!canvas.isConnected) return
          const f = Math.max(0, Math.min(1, (now - begin) / 900))
          paint(f)
          if (f < 1) raf = requestAnimationFrame(animate)
        }
        raf = requestAnimationFrame(animate)
      }
      canvas.parentElement.onpointerleave = () => {
        cancelAnimationFrame(raf)
        paint(0.44)
      }
    })
  }
}
function captionsDialog() {
  const captions = p.clips.filter((c) => c.caption && c.track === 'text')
  dialog(
    '批量编辑字幕',
    captions.length + ' 条已标记字幕。默认跳过标题及贴纸。',
    () => {
      const op = { op: 'captions', includeTitles: $('#allTitles').checked }
      if ($('#findText').value) {
        op.find = $('#findText').value
        op.replacement = $('#replacement').value
      }
      if ($('#timeShift').valueAsNumber) op.shift = $('#timeShift').valueAsNumber
      if ($('#copyStyle').checked) op.styleFrom = selected
      return commit([op])
    },
    '应用',
  )
  $('#modal').insertAdjacentHTML(
    'beforeend',
    '<label class="row"><span>查找</span><input id="findText" placeholder="原文字"></label><label class="row"><span>替换为</span><input id="replacement" placeholder="留空删除匹配内容"></label><label class="row"><span>偏移秒数</span><input type="number" id="timeShift" step=".1" value="0"></label><label class="row"><input id="copyStyle" type="checkbox" ' +
      (current()?.track === 'text' ? '' : 'disabled') +
      '> 套用选中文字的样式</label><label class="row"><input type="checkbox" id="allTitles"> 同时处理标题和贴纸</label>',
  )
}
function curveDialog(c) {
  let points = []
  dialog(
    '曲线变速',
    '横轴为片段进度，纵轴为播放速度。调整曲线会保留原素材范围。',
    () => change({ curve: points }, c.id),
    '应用',
  )
  $('#modal').insertAdjacentHTML(
    'beforeend',
    '<div class="line" id="presets"></div><svg id="graph" viewBox="0 0 320 112"></svg><div id="rates"></div>',
  )
  function show() {
    $('#graph').innerHTML =
      '<path d="M0 84H320" stroke="#676d78" stroke-dasharray="4 4"/><polyline stroke="#c0f477" stroke-width="2" points="' +
      points.map(([u, v]) => [4 + 312 * u, 108 - 24 * v].join(',')).join(' ') +
      '"/>' +
      points
        .map(
          ([u, v]) =>
            '<circle fill="#c0f477" cx="' + (4 + 312 * u) + '" cy="' + (108 - 24 * v) + '" r="3"/>',
        )
        .join('')
  }
  function presetPoints(values) {
    points = structuredClone(values)
    $('#rates').innerHTML = points
      .map(
        ([u, v], i) =>
          '<label class="row"><span>' +
          Math.round(100 * u) +
          '%</span><input type="range" min=".25" max="4" step=".05" data-index="' +
          i +
          '" value="' +
          v +
          '"><output>' +
          v.toFixed(2) +
          '×</output></label>',
      )
      .join('')
    show()
  }
  for (const [name, values] of [
    [
      '匀速',
      [
        [0, 1],
        [1, 1],
      ],
    ],
    ...Object.values(curves),
  ]) {
    const button = document.createElement('button')
    button.textContent = name
    button.onclick = () => presetPoints(values)
    $('#presets').append(button)
  }
  $('#rates').oninput = (e) => {
    points[+e.target.dataset.index][1] = e.target.valueAsNumber
    e.target.nextElementSibling.value = e.target.valueAsNumber.toFixed(2) + '×'
    show()
  }
  presetPoints(
    c.curve?.length
      ? c.curve
      : [
          [0, c.speed],
          [0.25, c.speed],
          [0.5, c.speed],
          [0.75, c.speed],
          [1, c.speed],
        ],
  )
}
function inspect() {
  const c = current()
  const expanded = new Set(
    Array.from(document.querySelectorAll('#fields details[open] summary'), (v) => v.textContent),
  )
  if (!c) {
    $('#inspector').innerHTML =
      '<div class="title">工程属性</div><div id="fields"><p class="hint">选中时间线片段后，在这里调整参数。</p></div>'
    return
  }
  const a = asset(p, c.asset),
    isText = c.track === 'text',
    visual = !['audio', 'voice'].includes(c.track)
  const input = (k, title, min, max, step = 0.01, slider = true) =>
    '<label class="row"><span>' +
    title +
    '</span>' +
    (slider
      ? '<input type="range" data-field="' +
        k +
        '" min="' +
        min +
        '" max="' +
        max +
        '" step="' +
        step +
        '" value="' +
        c[k] +
        '">'
      : '') +
    '<input aria-label="' +
    title +
    '" type="number" data-field="' +
    k +
    '" min="' +
    min +
    '" max="' +
    max +
    '" step="any" value="' +
    round(c[k]) +
    '"></label>'
  const choice = (k, title, items) =>
    '<label class="row"><span>' +
    title +
    '</span><select data-field="' +
    k +
    '">' +
    options(items, c[k]) +
    '</select></label>'
  const flag = (k, title) =>
    '<button class="' + (c[k] ? 'on' : '') + '" data-act="toggle:' + k + '">' + title + '</button>'
  let h =
    '<div class="title">' +
    (isText ? '文字' : visual ? '画面' : '音频') +
    '属性<small>' +
    esc(label(c)) +
    '</small></div><div id="fields">'
  if (isText)
    h +=
      '<div class="group">内容</div><textarea aria-label="文字内容" data-field="text" maxlength="5000">' +
      esc(c.text) +
      '</textarea>' +
      choice('font', '字体', { sans: '黑体', serif: '宋体', mono: '等宽' }) +
      input('size', '字号 %', 1, 80, 0.5) +
      '<label class="row"><span>颜色</span><input type="color" data-field="color" value="' +
      esc(c.color) +
      '"></label><div class="line">' +
      flag('bold', '加粗') +
      flag('box', '底色') +
      flag('caption', '字幕') +
      '</div>' +
      choice('align', '对齐', { left: '左', center: '中', right: '右' }) +
      input('stroke', '描边', 0, 20, 0.5) +
      choice('animate', '入场', {
        none: '无',
        rise: '上浮',
        fade: '淡入',
        pop: '弹入',
        type: '打字机',
      }) +
      '<hr>'
  if (visual) {
    h +=
      '<div class="group">变换<button data-act="reset" title="重置变换">重置</button></div>' +
      input('scale', '缩放', 0.01, 5) +
      input('x', '位置 X', -100, 200, 0.1) +
      input('y', '位置 Y', -100, 200, 0.1) +
      input('angle', '旋转 °', -360, 360, 1) +
      input('opacity', '不透明度', 0, 1)
    h +=
      '<div class="line">' +
      btn('key', '在播放头设置关键帧', 'key', '关键帧') +
      flag('flip', '镜像') +
      '</div>' +
      choice('ease', '缓动', easings) +
      choice('blend', '混合', blends)
    if (c.keys.length)
      h +=
        '<div class="line">' +
        c.keys
          .map((k, i) => '<button data-act="goto:' + i + '">' + k.time.toFixed(2) + 's</button>')
          .join('') +
        '<button data-act="clearKeys">清空关键帧</button></div>'
    if (!isText)
      h +=
        choice('fit', '填充', { cover: '铺满画布', contain: '完整显示' }) +
        choice('mask', '蒙版', { none: '无', circle: '圆形', round: '圆角' }) +
        '<details><summary>画面裁切 · %</summary>' +
        input('cropL', '左', 0, 95, 1) +
        input('cropR', '右', 0, 95, 1) +
        input('cropT', '上', 0, 95, 1) +
        input('cropB', '下', 0, 95, 1) +
        '</details><details><summary>色度抠像</summary><div class="line">' +
        flag('chroma', c.chroma ? '已开启 · 点击关闭' : '开启抠像') +
        '</div><label class="row"><span>目标颜色</span><input type="color" data-field="keyColor" value="' +
        esc(c.keyColor || '#00ff00') +
        '"></label>' +
        input('tolerance', '容差', 0, 1) +
        input('softness', '柔化', 0, 1) +
        '</details><hr><div class="group">调色</div>' +
        choice('filter', '滤镜', Object.fromEntries(Object.entries(filters).map(([k, [v]]) => [k, v]))) +
        input('brightness', '亮度', 0, 3) +
        input('contrast', '对比度', 0, 3) +
        input('saturation', '饱和度', 0, 4) +
        input('hue', '色相 °', -180, 180, 1) +
        input('blur', '模糊', 0, 50, 1)
  }
  h += '<hr><div class="group">时间 <small>秒</small></div>'
  if (c.track !== 'main') h += input('start', '开始', 0, 86400, 0.01, false)
  h += input('duration', '时长', 0.01, 86400, 0.01, false)
  if (c.hold) h += '<div class="hint">定格画面 · 源时间 ' + c.offset.toFixed(3) + ' 秒</div>'
  if (a?.duration && !c.hold)
    h +=
      input('offset', '源入点', 0, a.duration, 0.01, false) +
      input('speed', c.curve?.length ? '平均倍速' : '倍速', 0.25, 4, 0.05) +
      '<div class="line"><button data-act="curve">曲线变速</button>' +
      (c.track === 'main' ? '<button data-act="freeze">定格 2 秒</button>' : '') +
      '</div>' +
      input('volume', '音量', 0, 3) +
      input('fadeIn', '淡入', 0, c.duration, 0.1) +
      input('fadeOut', '淡出', 0, c.duration, 0.1) +
      '<details><summary>音频均衡与声像</summary>' +
      input('pan', '声像', -1, 1, 0.01) +
      input('bass', '低音 dB', -18, 18, 0.5) +
      input('treble', '高音 dB', -18, 18, 0.5) +
      input('lowCut', '低切 Hz', 0, 500, 5) +
      (c.track === 'audio'
        ? input('duck', '配音压低', 0, 1, 0.05) +
          '<small class="hint">配音片段播放时压低这条音乐。1 为完全静音。</small>'
        : '') +
      '</details>'
  if (c.track === 'main' && main(p)[0] !== c)
    h += choice('transition', '转场', transitions) + input('overlap', '转场时长', 0.03, 5, 0.01)
  if (a?.type === 'video' && visual && !c.hold)
    h += '<button class="secondary" data-act="extract">分离音频</button>'
  $('#inspector').innerHTML = h + '</div>'
  if (studio && !isText)
    $('#fields').insertAdjacentHTML(
      'afterbegin',
      '<div class="line">' +
        (visual ? '<button data-act="tab:color">调色</button>' : '') +
        '<button data-act="tab:smart">智能工具</button></div>',
    )
  desk?.inspect(c)
  for (const el of document.querySelectorAll('#fields details'))
    el.open = expanded.has(el.querySelector('summary').textContent)
  tick()
}
function select(id, keep = false) {
  selected = id
  if (!keep) desk?.reset(id)
  inspect()
  $('#inspector').scrollTop = 0
  if (['effect', 'color', 'smart'].includes(tab)) bin()
  if (desk) return desk.updateSelection()
  document
    .querySelectorAll('.clip')
    .forEach((el) => el.classList.toggle('selected', el.dataset.clip === id))
}
function fit() {
  zoom = Math.max(0.01, Math.min(300, ($('#scroll').clientWidth - 35) / Math.max(1, length(p))))
  timeline()
}
function markerDialog(id) {
  const m = p.markers?.find((v) => v.id === id)
  dialog(
    m ? '编辑时间线标记' : '在播放头添加标记',
    '',
    () =>
      commit([
        {
          op: 'marker',
          id,
          at: $('#markTime').valueAsNumber,
          label: $('#markLabel').value.trim(),
          color: $('#markColor').value,
        },
      ]),
    '确定',
  )
  $('#modal').insertAdjacentHTML(
    'beforeend',
    '<label class="row"><span>备注</span><input id="markLabel" maxlength="120" value="' +
      esc(m?.label ?? '标记 ' + (p.markers.length + 1)) +
      '"></label><label class="row"><span>秒</span><input id="markTime" type="number" step="any" min="0" value="' +
      (m?.at ?? snap(engine.time)) +
      '"></label><label class="row"><span>颜色</span><input id="markColor" type="color" value="' +
      (m?.color ?? '#ffbd52') +
      '"></label>' +
      p.markers
        .map(
          (v) =>
            '<div class="seq-row"><button style="color:' +
            v.color +
            '" data-act="jumpMark:' +
            v.id +
            '">' +
            fmt(v.at) +
            ' · ' +
            esc(v.label) +
            '</button><button data-act="marker:' +
            v.id +
            '">编辑</button><button data-act="unmark:' +
            v.id +
            '" title="删除标记">' +
            icon('delete') +
            '</button></div>',
        )
        .join(''),
  )
  $('#markLabel').select()
  $('#markLabel').onkeydown = (e) => {
    if (e.key === 'Enter' && !e.isComposing) $('#actions .accent').click()
  }
}
function timeline() {
  $('#tools').innerHTML =
    btn('undo', '撤销 ⌘Z') +
    btn('redo', '重做 ⇧⌘Z') +
    '<i></i>' +
    btn('split', '分割 S') +
    btn('copy', '复制片段 ⌘D') +
    btn('delete', '删除 Backspace') +
    '<i></i>' +
    btn('key', '添加关键帧 K') +
    (state.format ? btn('marker', '标记 M') : '') +
    (desk
      ? '<button data-act="addLane">＋ 轨道</button><button data-act="group" title="组内片段一起移动">编组</button><button data-act="ungroup">解组</button><button data-act="crossfade">交叉淡化</button><button data-act="pointIn" title="标记导出入点">入</button><button data-act="pointOut" title="标记导出出点">出</button><small id="picked"></small>'
      : '') +
    '<span id="readout">' +
    p.clips.length +
    ' 个片段　' +
    fmt(length(p)) +
    '</span>' +
    btn('fit', '适配时间线') +
    btn('minus', '缩小') +
    '<input aria-label="时间线缩放" id="zoom" type="range" min="0" max="300" value="' +
    zoom +
    '">' +
    btn('plus', '放大')
  for (const k of ['undo', 'redo']) $('[data-act="' + k + '"]').disabled = !state[k]
  let heads = '',
    rows = ''
  const width = Math.max($('#scroll').clientWidth, Math.ceil(zoom * length(p)) + 28)
  const step =
    [0.25, 0.5, 1, 2, 5, 10, 20, 30, 60, 120, 300, 600, 1200, 3600, 7200].find((v) => v * zoom >= 63) ||
    14400
  let ruler = '<div id="ruler" style="--tick:' + (step * zoom) / 5 + 'px">'
  for (let i = 0; i * zoom < width; i += step)
    ruler +=
      '<span style="left:' +
      i * zoom +
      'px">' +
      (step < 1 ? i.toFixed(2) : fmt(i).slice(0, 5)) +
      '</span>'
  for (const m of p.markers || [])
    if (m.at <= length(p))
      ruler +=
        '<button class="mark" data-act="jumpMark:' +
        m.id +
        '" title="' +
        esc(m.label) +
        '" style="background:' +
        m.color +
        ';left:' +
        Math.max(0, m.at * zoom - 5) +
        'px"></button>'
  for (const { id, name, type } of p.lanes || defaultLanes()) {
    const muted = p.muted.includes(id),
      locked = p.locked.includes(id)
    heads +=
      '<div class="head ' +
      type +
      '">' +
      (desk
        ? '<button class="laneTarget ' +
          (desk.target()?.id === id ? 'on' : '') +
          '" data-act="targetLane:' +
          id +
          '" title="选为添加目标 · ' +
          esc(name) +
          '">' +
          icon(type) +
          '<span>' +
          esc(name) +
          '</span></button><button data-act="lane:' +
          id +
          '" title="管理轨道">⋯</button>'
        : icon(id) + name) +
      btn(locked ? 'lock' : 'unlock', locked ? '解锁' : '锁定', 'lock:' + id) +
      btn(muted ? 'hide' : 'eye', muted ? '显示 / 取消静音' : '隐藏 / 静音', 'mute:' + id) +
      '</div>'
    rows += '<div data-track="' + id + '" class="lane ' + type + (muted ? ' muted' : '') + '">'
    const list = p.clips.filter((c) => laneId(c) === id)
    // Pack overlapping titles or audio clips into sub-rows.
    const levels = [],
      level = list.map((c) => {
        let n = levels.findIndex((v) => v <= c.start)
        if (n < 0) n = levels.length
        levels[n] = end(c)
        return n
      })
    const count = id === 'main' ? 1 : Math.max(1, levels.length)
    list.forEach((c, i) => {
      const src = preview.get(c.asset),
        left = c.start * zoom,
        wide = c.duration * zoom
      const pos =
        count > 1
          ? 'top:calc(' + (level[i] * 100) / count + '% + 1px);height:calc(' + 100 / count + '% - 2px);'
          : ''
      rows +=
        '<div tabindex="0" role="button" data-clip="' +
        c.id +
        '" class="clip ' +
        type +
        (c.group ? ' grouped' : '') +
        (c.id === selected ? ' selected' : '') +
        '" style="' +
        pos +
        'left:' +
        left +
        'px;width:' +
        Math.max(2, wide) +
        'px" title="' +
        esc(label(c)) +
        ' · ' +
        c.duration.toFixed(2) +
        ' s">' +
        (src && ['overlay', 'main'].includes(type)
          ? '<div class="strip" style="background-image:url(' + src + ')"></div>'
          : '') +
        '<em>' +
        (c.group ? '⛓ ' : '') +
        (c.reverse ? '◀ ' : '') +
        (c.flow ? '≈ ' : '') +
        esc(label(c)) +
        '</em>' +
        c.keys.map((k) => '<i style="left:' + (100 * k.time) / c.duration + '%"></i>').join('') +
        '<u data-edge="left"></u><u data-edge="right"></u></div>'
      if (id === 'main' && i && c.transition !== 'none')
        rows +=
          '<button class="join" data-act="join:' +
          c.id +
          '" title="' +
          transitions[c.transition] +
          '" style="left:' +
          ((end(list[i - 1]) + c.start) * zoom) / 2 +
          'px">' +
          icon('transition') +
          '</button>'
    })
    rows += '</div>'
  }
  $('#heads').innerHTML = heads
  $('#lanes').style.width = width + 'px'
  $('#lanes').innerHTML = ruler + '</div>' + rows + '<div id="needle"></div>'
  $('#heads').style.transform = 'translateY(-' + $('#scroll').scrollTop + 'px)'
  if (desk) {
    desk.updateSelection()
    const map = new Map(p.clips.map((c) => [c.id, c]))
    for (const el of document.querySelectorAll('.clip')) {
      const c = map.get(el.dataset.clip)
      const media = asset(p, c.asset)
      if (media?.duration && media.size <= 512 * 1024 * 1024) desk.waveform(el, c, c.duration * zoom)
    }
  }
  tick()
}
$('#scroll').onscroll = () =>
  ($('#heads').style.transform = 'translateY(-' + $('#scroll').scrollTop + 'px)')
function seek(t) {
  engine.pause()
  engine.seek(t)
}
function pointer(e) {
  return Math.max(0, snap((e.clientX - $('#lanes').getBoundingClientRect().left) / zoom))
}
$('#lanes').onpointerdown = (e) => {
  if (e.target.closest('button') || e.button !== 0) return
  engine.pause()
  const el = e.target.closest('.clip')
  if (desk && el) {
    const more = e.shiftKey || e.metaKey || e.ctrlKey
    desk.pick(el.dataset.clip, more)
    if (more) return
  } else if (el) select(el.dataset.clip)
  if (desk && !el && e.target.closest('.lane')) {
    const box = document.createElement('div')
    box.id = 'marquee'
    document.body.append(box)
    drag = { box, start: e.clientX, y: e.clientY, at: pointer(e), base: e.shiftKey ? desk.ids() : [] }
    $('#lanes').setPointerCapture(e.pointerId)
    return
  }
  const c = el && current()
  drag = { el, c, edge: e.target.dataset.edge, start: e.clientX, at: pointer(e) }
  if (!el) seek(drag.at)
  $('#lanes').setPointerCapture(e.pointerId)
}
$('#lanes').onpointermove = (e) => {
  if (!drag || drag.canvas) return
  if (drag.box) {
    const left = Math.min(e.clientX, drag.start),
      top = Math.min(e.clientY, drag.y)
    drag.box.style.cssText =
      'left:' +
      left +
      'px;top:' +
      top +
      'px;width:' +
      Math.abs(e.clientX - drag.start) +
      'px;height:' +
      Math.abs(e.clientY - drag.y) +
      'px'
    desk.rect(drag.box.getBoundingClientRect(), drag.base)
    return
  }
  const { el, c, edge, start } = drag
  if (!el) {
    seek(pointer(e))
    return
  }
  if (p.locked.includes(laneId(c))) return
  const d = snap((e.clientX - start) / zoom)
  if (edge) {
    const delta =
      edge === 'left'
        ? Math.min(c.duration - 0.04, Math.max(0, d))
        : Math.max(0.04 - c.duration, Math.min(0, d))
    drag.op = {
      op: 'trim',
      id: c.id,
      from: edge === 'left' ? delta : 0,
      to: edge === 'right' ? round(c.duration + delta) : c.duration,
    }
    el.style.left = (c.start + (edge === 'left' ? delta : 0)) * zoom + 'px'
    el.style.width = (c.duration - Math.abs(delta)) * zoom + 'px'
  } else {
    if (desk) {
      const dest = document.elementFromPoint(e.clientX, e.clientY)?.closest('.lane')?.dataset.track
      const lane = p.lanes.find((l) => l.id === dest)
      const delta = Math.max(d, -Math.min(...desk.ids().map((id) => get(p, id).start)))
      for (const el of document.querySelectorAll('.clip.selected'))
        el.style.transform = 'translateX(' + delta * zoom + 'px)'
      drag.op = desk.batch(delta, pointer(e), lane)
      drag.vertical = !!(drag.op.lane && laneId(c) !== drag.op.lane)
      return
    }
    el.style.transform = 'translateX(' + Math.max(-c.start, d) * zoom + 'px)'
    if (c.track === 'main') {
      const index = main(p).filter((k) => k !== c && k.start + k.duration / 2 < pointer(e)).length
      drag.op = { op: 'move', id: c.id, index }
    } else drag.op = opSet(c.id, { start: Math.max(0, round(c.start + d)) })
  }
}
$('#lanes').onpointerup = (e) => {
  if (!drag || drag.canvas) return
  if (drag.box) {
    const d = drag
    drag = null
    d.box.remove()
    if (Math.abs(d.start - e.clientX) < 3 && Math.abs(d.y - e.clientY) < 3) {
      desk.choose(d.base)
      seek(d.at)
    } else desk.choose(desk.ids())
    return
  }
  const { op, start, el, at, vertical } = drag
  drag = null
  if (el && op && (vertical || Math.abs(e.clientX - start) > 3)) commit([op])
  else if (el) {
    if (desk) desk.choose([el.dataset.clip])
    timeline()
    seek(at)
  }
}
$('#lanes').onpointercancel = () => {
  drag?.box?.remove()
  drag = null
  timeline()
}
function updateMotion(c, props) {
  if (
    !c.keys.length ||
    !Object.keys(props).some((k) => ['scale', 'angle', 'x', 'y', 'opacity'].includes(k))
  )
    return props
  return keyProps(c, props)
}
function keyProps(c, props = {}) {
  const time = round(Math.max(0, Math.min(c.duration, engine.time - c.start)))
  const key = { time, ...pose(c, time), ...props }
  return {
    ...props,
    keys: [...c.keys.filter((k) => Math.abs(k.time - time) > 0.00001), key].sort(
      (a, b) => a.time - b.time,
    ),
  }
}
$('#screen canvas').onpointerdown = (e) => {
  const c = current()
  if (
    !c ||
    p.locked.includes(laneId(c)) ||
    ['audio', 'voice'].includes(c.track) ||
    engine.time < c.start ||
    engine.time > end(c)
  )
    return
  engine.pause()
  const r = e.target.getBoundingClientRect(),
    s = Math.min(r.width / e.target.width, r.height / e.target.height)
  drag = {
    canvas: true,
    c,
    old: pose(c, engine.time - c.start),
    start: e.clientX,
    y: e.clientY,
    w: e.target.width * s,
    h: e.target.height * s,
  }
  e.target.setPointerCapture(e.pointerId)
}
$('#screen canvas').onpointermove = (e) => {
  if (!drag?.canvas) return
  const { c, old, start, y, w, h } = drag
  const limit = (x) => round(Math.max(-100, Math.min(200, x)))
  drag.props = updateMotion(c, {
    x: limit(old.x + (100 * (e.clientX - start)) / w),
    y: limit(old.y + (100 * (e.clientY - y)) / h),
  })
  engine.p = { ...p, clips: p.clips.map((v) => (v === c ? { ...c, ...drag.props } : v)) }
  engine.draw()
}
$('#screen canvas').onpointerup = () => {
  if (!drag?.canvas) return
  const props = drag.props
  drag = null
  if (props) change(props)
}
$('#screen canvas').onpointercancel = () => {
  drag = null
  engine.update(p)
}
function add(track, props) {
  const target = desk?.target()
  if (
    target &&
    (target.type === track ||
      (track === 'main' && target.type === 'overlay') ||
      (track === 'audio' && target.type === 'voice'))
  ) {
    if (track === 'main' && target.type === 'overlay') props = { ...props, scale: 1, fit: 'cover' }
    track = target.type
    props = { ...props, lane: target.id }
  }
  const id = uid()
  return commit([{ op: 'add', track, props: { id, start: snap(engine.time), ...props } }], id).then(
    (ok) => {
      if (ok) {
        seek(current().start)
        const scroll = $('#scroll'),
          x = engine.time * zoom
        if (x < scroll.scrollLeft || x > scroll.scrollLeft + scroll.clientWidth - 100)
          scroll.scrollLeft = Math.max(0, x - scroll.clientWidth * 0.25)
        $('#inspector').scrollTop = 0
      }
    },
  )
}
async function importFiles(files, voice = false, native = false) {
  const ops = []
  for (const f of files) {
    if (/\.srt$/i.test(f.name)) {
      ops.push(...parseSrt(await f.text()))
      continue
    }
    const old = p.assets.find(
      (a) => a.name === f.name && a.size === f.size && a.type !== 'scene' && !library.has(a.id),
    )
    const id = old?.id || uid()
    const a = native
      ? await desk.nativeFile(f, id)
      : await loadFile(f, id).catch((e) => {
          if (!desk || !(f.type.startsWith('video/') || /\.(mxf|mkv|avi|mov|hevc)$/i.test(f.name)))
            throw e
          toast('使用 FFmpeg 兼容解码')
          return desk.nativeFile(f, id)
        })
    if (!old) ops.push({ op: 'register', asset: a })
    if (voice)
      ops.push({
        op: 'add',
        track: 'voice',
        props: { start: engine.time, asset: a.id, duration: a.duration },
      })
    tab = a.type === 'audio' ? 'audio' : 'media'
  }
  if (ops.length) await commit(ops)
  else {
    bin()
    timeline()
    engine.draw()
  }
}
async function record() {
  if (rec?.state === 'recording') {
    rec.stop()
    return
  }
  engine.pause()
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
  try {
    const parts = []
    rec = new MediaRecorder(stream)
    rec.ondataavailable = (e) => parts.push(e.data)
    rec.onstop = async () => {
      stream.getTracks().forEach((t) => t.stop())
      toast('录音结束')
      bin()
      const ext = rec.mimeType.includes('mp4') ? 'm4a' : 'webm'
      const file = new File(parts, '配音-' + Date.now() + '.' + ext, { type: rec.mimeType })
      try {
        await importFiles([file], true)
        download(file, file.name)
      } catch (e) {
        toast(e.message)
      }
    }
    rec.start()
    bin()
    toast('录音中，再次点击结束并保存音频', true)
  } catch (e) {
    stream.getTracks().forEach((t) => t.stop())
    throw e
  }
}
function play() {
  if (engine.playing) engine.pause()
  else {
    listen?.pause()
    engine.play().catch((e) => toast(e.message))
  }
}
async function action(key, arg, shift) {
  if (desk?.out.running()) throw Error('正在处理，点击进度提示可以取消')
  if (desk && Object.hasOwn(desk.handlers, key)) return desk.handlers[key](arg)
  const c = current(),
    a = asset(p, arg)
  switch (key) {
    case 'menu':
      $('#files').hidden = !$('#files').hidden
      return
    case 'marker':
      if (state.format) {
        $('dialog').close()
        markerDialog(arg)
      }
      return
    case 'jumpMark': {
      $('dialog').close()
      const m = p.markers.find((v) => v.id === arg)
      seek(m.at)
      $('#scroll').scrollLeft = Math.max(0, zoom * engine.time - $('#scroll').clientWidth * 0.35)
      return
    }
    case 'unmark':
      $('dialog').close()
      return commit([{ op: 'unmark', id: arg }])
    case 'seqMenu':
      $('dialog').close()
      return sequenceDialog(arg)
    case 'sequence':
      return sequenceDialog(arg)
    case 'switch':
      $('dialog').close()
      if (arg !== state.activeId) return write({ action: 'switch', id: arg })
      return
    case 'earlier':
    case 'later':
      $('dialog').close()
      if (
        await write({
          action: 'reorder',
          id: arg,
          index: state.timelines.findIndex((t) => t.id === arg) + (key === 'later' ? 1 : -1),
        })
      )
        sequenceDialog('manage')
      return
    case 'removeSeq':
      $('dialog').close()
      return dialog(
        '删除时间线',
        '删除「' +
          state.timelines.find((t) => t.id === arg).title +
          '」的剪辑，保留共享素材和其他时间线。',
        () => write({ action: 'delete', id: arg }),
        '删除',
      )
    case 'new':
      return desk ? desk.handlers.home() : replace(empty())
    case 'open':
      return $('#project').click()
    case 'download': {
      const data =
        state.format === 2
          ? await (await fetch('/api/workspace', { headers })).json()
          : { workspace: p, rev: state.rev }
      if (data.rev !== state.rev) throw Error('工程已更新，请等待同步')
      return download(
        new Blob([JSON.stringify(data.workspace)], { type: 'application/json' }),
        p.name + '.luma.json',
      )
    }
    case 'save':
      if (await write({ action: 'save' })) toast('工程已保存到本机，未复制素材')
      return
    case 'srt':
      return $('#subtitle').click()
    case 'batch':
      return captionsDialog()
    case 'onlySubs':
      if (!srt(p, true)) throw Error('没有标记为字幕的文字')
      return download(new Blob([srt(p, true)], { type: 'text/plain' }), outputName() + '.srt')
    case 'subs':
      if (!srt(p)) throw Error('没有文字片段')
      return download(new Blob([srt(p)], { type: 'text/plain' }), outputName() + '.srt')
    case 'import':
      return $('#pick').click()
    case 'browse': {
      const result = await (await fetch('/api/library', { headers })).json()
      disk = result.files || []
      if (!disk.length)
        return dialog(
          '可选素材目录',
          '目录为空或尚未启用。可直接拖入文件，或在启动服务时指定一个仅存放剪辑素材的目录。\n\nLUMA_MEDIA_DIR="/素材目录" npm start\n\n引用视频和音频需要 ffprobe。',
        )
      bin()
      return
    }
    case 'disk': {
      const source = disk.find((item) => item.id === arg)
      tab = source.type === 'audio' ? 'audio' : 'media'
      return write({ action: 'import', name: source.name })
    }
    case 'record':
      return record()
    case 'listen': {
      const src = library.get(arg)?.url
      if (!src) throw Error('请重新导入素材')
      const stop = listen?.src === src && !listen.paused
      listen?.pause()
      engine.pause()
      if (!stop) {
        listen = new Audio(src)
        await listen.play()
      }
      return
    }
    case 'tab':
      if (rec?.state === 'recording') throw Error('请先结束录音')
      if (tab !== arg) $('#panel').scrollTop = 0
      tab = arg
      listen?.pause()
      bin()
      return
    case 'swap':
      if (!c || !['main', 'overlay'].includes(c.track)) throw Error('请先选中主轨或叠加片段')
      if (a.type !== 'scene' && !library.has(arg)) throw Error('请重新导入原文件')
      return commit([{ op: 'replace_asset', id: c.id, asset: arg }])
    case 'pip':
    case 'add':
    case 'voice': {
      const track =
        key === 'voice'
          ? 'voice'
          : a.type === 'audio'
            ? 'audio'
            : shift || key === 'pip'
              ? 'overlay'
              : 'main'
      if (a.type !== 'scene' && !library.has(arg)) throw Error('请重新导入原文件')
      listen?.pause()
      return add(track, { asset: arg, duration: a.duration || 4 })
    }
    case 'sticker':
      return add('text', { text: arg, color: '#f5cc59', size: 16, animate: 'pop' })
    case 'title':
      return add('text', {
        text: '输入文字',
        duration: 3,
        ...[
          {},
          { y: 86, stroke: 3, size: 5, caption: true },
          { font: 'serif', animate: 'rise' },
          { font: 'mono', animate: 'type' },
          { box: true, color: '#c2f86c' },
          { animate: 'pop' },
        ][arg],
      })
    case 'tpl': {
      if (!state.format) throw Error('请在新版端口 4387 使用模板')
      return dialog(
        '套用模板',
        '将替换「' + active().title + '」的内容，保留其他时间线和素材库。',
        async () => {
          if (await write({ action: 'template', index: +arg })) {
            engine.seek(0)
            fit()
          }
        },
        '套用',
      )
    }
    case 'export':
      return dialog(
        '导出「' + active().title + '」',
        ratios[p.ratio].join(' × ') +
          ' · ' +
          p.fps +
          ' fps · 目标 24 Mbps\n实时录制画布与混音，优先 MP4，浏览器不支持时使用 WebM。请保持窗口在前台，点击进度提示可取消。',
        async () => {
          listen?.pause()
          await engine.play(true)
        },
        '开始导出',
      )
    case 'cancel':
      return $('dialog').close()
    case 'confirm':
      $('dialog').close()
      return confirmAction?.()
    case 'help':
      return dialog(
        '标准 MCP · 本机服务',
        '绿灯表示本地编辑服务可达。\n在项目目录执行以下命令，将接口添加到 Codex。\n\ncodex mcp add lumasplice -- node "' +
          '$PWD' +
          '/mcp.js"\n\n先调用 timeline_read 获取工程和版本号。只接入可信客户端，修改会同步到当前时间线。',
      )
    case 'keys':
      return dialog(
        '快捷键',
        '空格　播放 / 暂停\n← →　前后逐帧\nS　分割片段　 K　关键帧\nM　时间线标记\n⌘ / Ctrl + D　复制\n⌘ / Ctrl + Z　撤销　加 Shift 重做\n⌘ / Ctrl + S　保存工程\nDelete　删除选中片段\n拖动片段两端向内裁切，拖动画面调整位置。',
      )
    case 'play':
      return play()
    case 'prev':
    case 'next':
      return seek(snap(engine.time + (key === 'prev' ? -1 : 1) / p.fps))
    case 'full':
      return document.fullscreenElement ? document.exitFullscreen() : $('#stage').requestFullscreen()
    case 'undo':
    case 'redo':
      return write({ action: key })
    case 'fit':
      return fit()
    case 'minus':
    case 'plus':
      zoom = Math.min(300, Math.max(0.01, zoom * (key === 'minus' ? 0.8 : 1.25)))
      return timeline()
    case 'join':
      select(arg)
      tab = 'transition'
      bin()
      $('#inspector').scrollTop = $('#inspector').scrollHeight
      return
    case 'mute':
    case 'lock': {
      const k = key === 'mute' ? 'muted' : 'locked'
      return commit([
        { op: 'project', [k]: p[k].includes(arg) ? p[k].filter((t) => t !== arg) : [...p[k], arg] },
      ])
    }
  }
  if (!c) throw Error('请先选择一个片段')
  switch (key) {
    case 'trans':
      if (c.track !== 'main' || c === main(p)[0]) throw Error('请选择第二段或之后的主轨片段')
      if (await change({ transition: arg })) {
        const list = main(p),
          index = list.indexOf(current())
        if (index > 0) seek((end(list[index - 1]) + current().start) / 2)
      }
      return
    case 'filter':
      if (!['overlay', 'main'].includes(c.track)) throw Error('请选择画面片段')
      return change({ filter: arg })
    case 'toggle':
      return change({ [arg]: !c[arg] })
    case 'split':
      return commit([{ op: 'split', id: selected, at: snap(engine.time) }])
    case 'delete':
      return commit([{ op: 'remove', id: selected }])
    case 'curve':
      return curveDialog(c)
    case 'freeze': {
      const newId = uid()
      if (
        await commit([{ op: 'freeze', id: selected, newId, at: snap(engine.time), duration: 2 }], newId)
      )
        seek(current().start)
      return
    }
    case 'copy': {
      const newId = uid()
      return commit([{ op: 'duplicate', id: selected, newId }], newId)
    }
    case 'key':
      if (engine.time < c.start || engine.time > end(c)) throw Error('请将播放头移入选中片段')
      return change(keyProps(c))
    case 'clearKeys':
      return change({ keys: [] })
    case 'goto':
      return seek(c.start + c.keys[+arg].time)
    case 'reset':
      return change({ x: 50, y: 50, scale: 1, opacity: 1, angle: 0, flip: false, keys: [] })
    case 'extract':
      return commit([{ op: 'extract', id: selected }])
  }
}
const run = (...args) => action(...args).catch((e) => toast(e.message))
document.onclick = (e) => {
  const key = e.target.closest('[data-act]')?.dataset.act
  if (key !== 'menu') $('#files').hidden = true
  if (key) run(...key.split(':'), ...(key.includes(':') ? [e.shiftKey] : []))
}
document.onkeydown = (e) => {
  if (
    engine.recording ||
    desk?.out.running() ||
    $('dialog').open ||
    e.target.matches('input,textarea,select')
  )
    return
  const mod = e.metaKey || e.ctrlKey
  const name = desk
    ? desk.shortcut(e)
    : mod
      ? { z: e.shiftKey ? 'redo' : 'undo', y: 'redo', s: 'save', d: 'copy' }[e.key.toLowerCase()]
      : {
          ' ': 'play',
          ArrowLeft: 'prev',
          ArrowRight: 'next',
          s: 'split',
          k: 'key',
          m: 'marker',
          Delete: 'delete',
          Backspace: 'delete',
        }[e.key]
  if (name) {
    e.preventDefault()
    run(name)
  }
}
$('#inspector').oninput = (e) => {
  const el = e.target,
    k = el.dataset.field,
    c = current()
  if (!k || !c || p.locked.includes(laneId(c))) return
  const v = el.type === 'range' || el.type === 'number' ? el.valueAsNumber : el.value
  if (typeof v === 'number' && !Number.isFinite(v)) return
  if (el.type === 'range') el.nextElementSibling.value = v
  if (['start', 'duration', 'speed', 'offset', 'overlap'].includes(k)) return
  const temp = { ...c, ...updateMotion(c, { [k]: v }) }
  if (temp.cropL + temp.cropR > 95 || temp.cropT + temp.cropB > 95) return
  engine.p = { ...p, clips: p.clips.map((item) => (item === c ? temp : item)) }
  engine.draw()
}
$('#inspector').onchange = (e) => {
  const el = e.target,
    k = el.dataset.field
  if (!k) return
  const v = el.type === 'range' || el.type === 'number' ? el.valueAsNumber : el.value
  change(updateMotion(current(), { [k]: v }))
}
$('#tools').oninput = (e) => {
  if (e.target.id === 'zoom') {
    zoom = Math.max(0.01, +e.target.value)
    const old = e.target
    timeline()
    $('#zoom').replaceWith(old)
  }
}
for (const id of ['ratio', 'fps', 'name'])
  $('#' + id).onchange = (e) =>
    commit([{ op: 'project', [id]: id === 'fps' ? +e.target.value : e.target.value.trim() }])
for (const id of ['pick', 'subtitle', 'project'])
  $('#' + id).onchange = async (e) => {
    try {
      const files = Array.from(e.target.files)
      if (!files.length) return
      if (id === 'project') replace(JSON.parse(await files[0].text()))
      else await importFiles(files)
    } catch (e) {
      toast(e.message)
    } finally {
      e.target.value = ''
    }
  }
document.ondragover = (e) => e.preventDefault()
document.ondrop = (e) => {
  e.preventDefault()
  if (!engine.recording && !desk?.out.running() && e.dataTransfer.files.length)
    importFiles(e.dataTransfer.files).catch((e) => toast(e.message))
}
engine.onExport = (blob, ext) => {
  download(blob, outputName() + '.' + ext)
  toast('视频已提交下载')
}
engine.onError = toast
$('#toast').onclick = () => {
  if (desk?.out.running()) return desk.out.cancel()
  if (engine.recording) {
    engine.cancelled = true
    engine.pause()
    toast('已取消导出')
  }
}
window.onbeforeunload = (e) => {
  if (state?.dirty || engine.recording || desk?.out.running()) {
    e.preventDefault()
    e.returnValue = true
  }
}
async function start() {
  document.querySelectorAll('[data-ico]').forEach((el) => (el.innerHTML = icon(el.dataset.ico)))
  $('#controls').innerHTML =
    btn('prev', '上一帧') +
    '<button id="play" data-act="play" aria-label="播放或暂停"></button>' +
    btn('next', '下一帧')
  $('#fps').innerHTML = options(Object.fromEntries([24, 25, 30, 50, 60].map((n) => [n, n + ' fps'])))
  $('#ratio').innerHTML = options(Object.fromEntries(Object.keys(ratios).map((k) => [k, k])))
  const data = await api()
  if (data.desk)
    desk = (await import('./desk.js')).createDesk({
      state: () => state,
      current,
      engine,
      esc,
      dialog,
      write,
      commit,
      toast,
      select,
      timeline,
      run,
      download,
      outputName,
      importFiles,
      change,
      seek,
    })
  if (data.studio) {
    Object.assign(menu, { color: '调色', smart: '智能' })
    studio = (await import('./studio.js')).createStudio({
      engine,
      library,
      arts,
      current,
      state: () => state,
      commit,
      toast,
      esc,
      seek,
      isBusy: () => busy || engine.recording || desk?.out.running() || rec?.state === 'recording',
    })
  }
  initArt()
  sync(data)
  fit()
  engine.seek(Math.min(1.35, length(p)))
  setInterval(poll, 550)
  new ResizeObserver(() => {
    if (!drag) timeline()
  }).observe($('#scroll'))
}
start().catch((e) => toast(e.message, true))
