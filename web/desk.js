import { asset, uid, laneId, main, round, volumeAt } from './model.js'
import { preferences, labels, shortcuts, keyChord } from './preferences.js'
import { delivery, nativeFile, nativeDisk } from './delivery.js'
import { waveform } from './audio.js'
const $ = (s) => document.querySelector(s)
export function createDesk(ctx) {
  const { state, current, engine, esc, dialog, write, commit, toast, select, timeline, run } = ctx
  const out = delivery(ctx)
  let picked = new Set(),
    lastLane = ''
  const project = () => state().project
  const ids = () => [...picked]
  const checkIds = () => {
    if (!picked.size) throw Error('请先选中片段')
    return ids()
  }
  function expand(list) {
    const groups = new Set(
      project()
        .clips.filter((c) => list.includes(c.id) && c.group)
        .map((c) => c.group),
    )
    return project()
      .clips.filter((c) => list.includes(c.id) || groups.has(c.group))
      .map((c) => c.id)
  }
  function choose(list) {
    picked = new Set(expand(list))
    select([...picked].at(-1), true)
    timeline()
  }
  function pick(id, more) {
    const items = expand([id])
    if (!more && !picked.has(id)) picked.clear()
    const remove = more && picked.has(id)
    for (const v of items) remove ? picked.delete(v) : picked.add(v)
    select(remove ? [...picked].at(-1) : id, true)
    updateSelection()
  }
  function updateSelection() {
    for (const el of document.querySelectorAll('.clip'))
      el.classList.toggle('selected', picked.has(el.dataset.clip))
    if ($('#picked')) $('#picked').textContent = picked.size > 1 ? '已选 ' + picked.size : ''
  }
  function rect(r, base) {
    const list = [...document.querySelectorAll('.clip')].filter((el) => {
      const b = el.getBoundingClientRect()
      return b.left <= r.right && b.right >= r.left && b.top <= r.bottom && b.bottom >= r.top
    })
    picked = new Set(expand([...base, ...list.map((el) => el.dataset.clip)]))
    updateSelection()
  }
  function reset(id) {
    picked = new Set(id ? expand([id]) : [])
  }
  function sync(switching) {
    const { settings } = state()
    engine.quality = settings.quality
    $('#viewSize').value = settings.quality
    $('#autoLamp').textContent = settings.autosave ? '自动保存中' : '手动保存'
    if (switching) {
      lastLane = ''
      out.reset()
    }
    const selected = current()?.id
    if (switching || !picked.has(selected)) reset(selected)
    else picked = new Set(expand(ids()))
    out.sync(project())
    if (!project().lanes.some((l) => l.id === lastLane)) lastLane = ''
  }
  function batch(delta, point, dest) {
    const block = main(project()).filter((c) => picked.has(c.id))
    const op = { op: 'shift', ids: checkIds(), delta }
    if (block.length)
      op.index = main(project()).filter(
        (c) => !picked.has(c.id) && c.start + c.duration / 2 < point,
      ).length
    if (
      dest &&
      !block.length &&
      dest.id !== laneId(current()) &&
      project()
        .clips.filter((c) => picked.has(c.id))
        .every((c) => c.track === dest.type && laneId(c) === laneId(current()))
    )
      op.lane = dest.id
    return op
  }
  function laneDialog(id) {
    const lanes = project().lanes,
      l = lanes.find((l) => l.id === id)
    dialog(
      l ? '管理轨道' : '添加轨道',
      l ? '顺序从上到下，上方画面覆盖下方。' : '选择轨道类型并命名。',
      async () => {
        const name = $('#laneName').value.trim(),
          index = +$('#laneIndex').value
        if (l) {
          const ops = []
          if (l.name !== name) ops.push({ op: 'lane', action: 'rename', id, name })
          if (index !== lanes.indexOf(l)) ops.push({ op: 'lane', action: 'move', id, index })
          if (ops.length) await commit(ops)
        } else {
          const id = uid(),
            track = $('#laneType').value
          if (
            await commit([
              {
                op: 'lane',
                action: 'add',
                id,
                track,
                index,
                name:
                  name ||
                  { audio: '音乐', voice: '配音', overlay: '视频', text: '文字' }[track] +
                    ' ' +
                    (lanes.filter((v) => v.type === track).length + 1),
              },
            ])
          ) {
            lastLane = id
            timeline()
            $('#scroll').scrollTop = $('[data-track="' + id + '"]').offsetTop - 80
          }
        }
      },
      l ? '应用' : '添加',
    )
    $('#modal').insertAdjacentHTML(
      'beforeend',
      (!l
        ? '<label class="outputRow">类型<select id="laneType"><option value="overlay">视频 / 图片</option><option value="audio">音乐</option><option value="voice">配音</option><option value="text">文字</option></select></label>'
        : '') +
        '<label class="outputRow">名称<input id="laneName" maxlength="36" placeholder="自动命名" value="' +
        esc(l?.name || '') +
        '"></label><label class="outputRow">排列顺序<select id="laneIndex">' +
        Array.from(
          { length: lanes.length + (l ? 0 : 1) },
          (_, i) => '<option value="' + i + '">第 ' + (i + 1) + ' 轨</option>',
        ).join('') +
        '</select></label>',
    )
    if (l) {
      $('#laneIndex').value = lanes.indexOf(l)
      if (l.type !== 'main') {
        const used = project().clips.some((c) => laneId(c) === id)
        $('#modal').insertAdjacentHTML(
          'beforeend',
          '<button id="dropLane" ' +
            (used ? 'disabled' : '') +
            '>' +
            (used ? '移走片段后可删除' : '删除空轨道') +
            '</button>',
        )
        $('#dropLane').onclick = () => {
          $('dialog').close()
          commit([{ op: 'lane', id, action: 'delete' }])
        }
      }
    } else
      $('#laneType').onchange = (e) =>
        ($('#laneIndex').value = ['audio', 'voice'].includes(e.target.value) ? lanes.length : 0)
  }
  function inspect(c) {
    const a = asset(project(), c.asset)
    const same = project().lanes.filter((l) => l.type === c.track)
    let h = ''
    if (same.length > 1)
      h +=
        '<label class="row"><span>所在轨道</span><select data-field="lane">' +
        same
          .map(
            (l) =>
              '<option value="' +
              l.id +
              '" ' +
              (laneId(c) === l.id ? 'selected' : '') +
              '>' +
              esc(l.name) +
              '</option>',
          )
          .join('') +
        '</select></label>'
    if (a?.type === 'video' && !c.hold && ['main', 'overlay'].includes(c.track))
      h +=
        '<div class="line"><button data-act="reverse" class="' +
        (c.reverse ? 'on' : '') +
        '">' +
        (c.reverse ? '✓ ' : '') +
        '倒放</button><button data-act="flow" class="' +
        (c.flow ? 'on' : '') +
        '">' +
        (c.flow ? '✓ ' : '') +
        '光流补帧</button><button data-act="slowMotion" title="调整至 0.5 倍并启用运动补偿">智能慢动作</button></div>' +
        (c.reverse || c.flow
          ? '<small class="hint">播放时由本机 FFmpeg 处理。光流慢动作可用变速控制。</small>'
          : '')
    if (a?.duration && !c.hold) {
      h +=
        '<div class="line"><button data-act="volumeKey">音量关键帧 ' + c.volumeKeys.length + '</button>'
      if (c.volumeKeys.length) h += '<button data-act="clearVolume">清空</button>'
      h += '</div>'
      if (c.volumeKeys.length)
        h +=
          '<div class="automation">' +
          c.volumeKeys
            .map(
              (v, i) =>
                '<div class="line"><button data-act="jumpVolume:' +
                i +
                '">' +
                v.time.toFixed(3) +
                ' s</button><input type="number" aria-label="音量倍数" min="0" max="3" step=".01" data-gain="' +
                i +
                '" value="' +
                v.value +
                '"><button data-act="dropVolume:' +
                i +
                '">×</button></div>',
            )
            .join('') +
          '</div>'
    }
    $('#fields').insertAdjacentHTML('afterbegin', h)
    for (const el of document.querySelectorAll('[data-gain]'))
      el.onchange = () =>
        commit([
          {
            op: 'set',
            id: c.id,
            props: {
              volumeKeys: c.volumeKeys.map((v, i) =>
                i === +el.dataset.gain ? { ...v, value: el.valueAsNumber } : v,
              ),
            },
          },
        ])
  }
  function keys() {
    let map = { ...state().settings.keys }
    dialog(
      '快捷键设置',
      '点选按键后直接输入新组合。Mod 表示 ⌘ 或 Ctrl。',
      () => write({ action: 'preferences', settings: { keys: map } }),
      '保存',
    )
    $('#modal').insertAdjacentHTML(
      'beforeend',
      '<div class="keyList"></div><button id="resetKeys">恢复默认</button><small id="keyError"></small>',
    )
    function list() {
      $('.keyList').innerHTML = Object.entries(labels)
        .map(
          ([k, v]) =>
            '<label>' +
            v +
            '<input readonly aria-label="' +
            v +
            '" data-binding="' +
            k +
            '" value="' +
            esc(map[k]) +
            '"></label>',
        )
        .join('')
    }
    list()
    $('.keyList').onkeydown = (e) => {
      if (!e.target.dataset.binding || ['Tab', 'Escape'].includes(e.key)) return
      e.preventDefault()
      if (['Meta', 'Alt', 'Control', 'Shift'].includes(e.key)) return
      try {
        const k = e.target.dataset.binding
        const next = { ...map, [k]: keyChord(e) }
        preferences({ keys: next })
        map = next
        e.target.value = map[k]
        $('#keyError').textContent = ''
      } catch (err) {
        $('#keyError').textContent = err.message
      }
    }
    $('#resetKeys').onclick = () => {
      map = { ...shortcuts }
      list()
      $('#keyError').textContent = ''
    }
  }
  function shortcut(e) {
    const key = keyChord(e)
    const map = state().settings.keys
    return (
      Object.keys(map).find((k) => map[k] === key) ||
      (key === 'Delete' && map.delete === 'Backspace'
        ? 'delete'
        : key === 'Mod+Y' && map.redo === 'Mod+Shift+Z'
          ? 'redo'
          : null)
    )
  }
  async function home() {
    const r = await fetch('/api/projects', { headers: { 'X-Luma': '1' } })
    const { projects } = await r.json()
    dialog(
      '我的工程',
      '自动保存只更新当前工程文件。重启后读取上次成功写入的状态。',
      () => write({ action: 'project_create', name: $('#projectName').value.trim() }),
      '创建工程',
    )
    $('#modal').insertAdjacentHTML(
      'beforeend',
      '<div class="line"><button data-act="saveSlot">保存当前工程</button><button data-act="autoSave">' +
        (state().settings.autosave ? '关闭' : '开启') +
        '自动保存</button></div><div class="shelf">' +
        projects
          .map(
            (v) =>
              '<button data-act="openSlot:' +
              v.projectId +
              '" ' +
              (v.error || v.projectId === state().projectId ? 'disabled' : '') +
              '><b>' +
              esc(v.name) +
              '</b><small>' +
              (v.error
                ? '读取失败'
                : v.timelines +
                  ' 条时间线 · ' +
                  v.assets +
                  ' 个素材 · ' +
                  new Date(v.modified).toLocaleString()) +
              '</small></button>',
          )
          .join('') +
        '</div><label class="outputRow">新工程<input id="projectName" placeholder="输入工程名称" maxlength="120"></label>',
    )
  }
  const handlers = {
    home,
    keys,
    addLane: () => laneDialog(),
    lane: laneDialog,
    targetLane: (id) => {
      lastLane = lastLane === id ? '' : id
      timeline()
      toast(lastLane ? '已选目标轨道，点击同类型素材即可添加' : '恢复默认轨道')
    },
    group: () => commit([{ op: 'group', ids: checkIds() }]),
    ungroup: () => commit([{ op: 'ungroup', ids: checkIds() }]),
    delete: () => commit(checkIds().map((id) => ({ op: 'remove', id }))),
    crossfade: () => {
      const ids = checkIds()
      if (ids.length !== 2) throw Error('请按住 Shift 选中两个音乐或配音片段')
      dialog(
        '音频交叉淡化',
        '将后一段移到前一段末尾，并设置重叠区间的淡出和淡入。',
        () => commit([{ op: 'crossfade', ids, duration: $('#fadeTime').valueAsNumber }]),
        '应用',
      )
      $('#modal').insertAdjacentHTML(
        'beforeend',
        '<label class="outputRow">时长（秒）<input id="fadeTime" type="number" min=".01" step=".05" value=".5"></label>',
      )
    },
    autoSave: () => {
      $('dialog').close()
      return write({ action: 'preferences', settings: { autosave: !state().settings.autosave } })
    },
    saveSlot: () => {
      $('dialog').close()
      return write({ action: 'save' })
    },
    openSlot: (projectId) => {
      $('dialog').close()
      return write({ action: 'project_switch', projectId })
    },
    volumeKey: () => {
      const c = current(),
        time = round(Math.max(0, Math.min(c.duration, engine.time - c.start)))
      dialog(
        '音量关键帧',
        '片段内 ' + time.toFixed(3) + ' 秒，1 为原音量，0 为静音。',
        () =>
          ctx.change({
            volumeKeys: [
              ...c.volumeKeys.filter((v) => Math.abs(v.time - time) > 0.00001),
              { time, value: $('#gainValue').valueAsNumber },
            ].sort((a, b) => a.time - b.time),
          }),
        '写入',
      )
      $('#modal').insertAdjacentHTML(
        'beforeend',
        '<label class="outputRow">音量倍数<input id="gainValue" type="number" min="0" max="3" step=".01" value="' +
          round(volumeAt(c, time)) +
          '"></label>',
      )
    },
    jumpVolume: (i) => ctx.seek(current().start + current().volumeKeys[i].time),
    clearVolume: () => ctx.change({ volumeKeys: [] }),
    dropVolume: (i) =>
      ctx.change({ volumeKeys: current().volumeKeys.filter((_, index) => +i !== index) }),
    slowMotion: () => ctx.change({ flow: true, speed: 0.5 }),
    reverse: () => ctx.change({ reverse: !current().reverse }),
    flow: () => ctx.change({ flow: !current().flow }),
    pointIn: () => out.mark('in'),
    pointOut: () => out.mark('out'),
    export: (opts) => out.show(opts),
    nativePick: () => $('#nativePick').click(),
  }
  $('#stage .title>div').insertAdjacentHTML(
    'afterbegin',
    '<select id="viewSize" aria-label="预览清晰度"><option value="1">全清</option><option value="0.5">1/2</option><option value="0.25">1/4</option></select>',
  )
  $('#viewSize').onchange = (e) =>
    write({ action: 'preferences', settings: { quality: +e.target.value } })
  $('#files').insertAdjacentHTML(
    'afterbegin',
    '<button data-act="home">我的工程 · 自动保存</button><button data-act="nativePick">通过 FFmpeg 导入…</button>',
  )
  $('.brand').insertAdjacentHTML(
    'afterend',
    '<button class="homeEntry" data-act="home" title="工程管理"><span>工程</span><small id="autoLamp"></small></button>',
  )
  document.body.insertAdjacentHTML(
    'beforeend',
    '<input type="file" id="nativePick" hidden accept="video/*,.mxf,.mkv,.mov,.avi,.hevc">',
  )
  $('#nativePick').onchange = async (e) => {
    try {
      if (e.target.files.length) await ctx.importFiles([...e.target.files], false, true)
    } catch (err) {
      toast(err.message)
    } finally {
      e.target.value = ''
    }
  }
  return {
    handlers,
    pick,
    choose,
    reset,
    sync,
    inspect,
    ids,
    rect,
    batch,
    updateSelection,
    shortcut,
    out,
    waveform,
    nativeFile,
    nativeDisk,
    target: () => project().lanes.find((v) => v.id === lastLane),
  }
}
