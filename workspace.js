import { edit, empty, get, length, preset, templates, uid, verify } from './web/model.js'

// Only the project owns media. Editing a sequence never copies a source or changes siblings.
function sequence(p, title, id = uid()) {
  const { ratio, fps, muted, locked, clips, markers } = p
  return { id, title, ratio, fps, muted, locked, clips, markers, lanes: p.lanes }
}
function find(w, id) {
  const t = w.timelines.find((t) => t.id === id)
  if (!t) throw Error('找不到时间线')
  return t
}
export function view(w, id = w.activeId) {
  const { id: _, title, ...data } = find(w, id)
  return { ...data, version: 1, name: w.name, assets: w.assets }
}
export function summary(w) {
  return {
    activeId: w.activeId,
    timelines: w.timelines.map((t) => ({
      id: t.id,
      title: t.title,
      fps: t.fps,
      ratio: t.ratio,
      duration: length(t),
      count: t.clips.length,
    })),
  }
}
function checkNames(w) {
  if (!Array.isArray(w.timelines) || !w.timelines.length || w.timelines.length > 100)
    throw Error('请保留 1–100 条时间线')
  const ids = new Set(),
    names = new Set()
  for (const t of w.timelines) {
    if (typeof t.id !== 'string' || !/^[\w-]{1,100}$/.test(t.id) || ids.has(t.id))
      throw Error('时间线标识无效或重复')
    if (
      typeof t.title !== 'string' ||
      !t.title.trim() ||
      t.title.length > 80 ||
      names.has(t.title.trim())
    )
      throw Error('时间线名称为空、重名或超过 80 字')
    ids.add(t.id)
    names.add(t.title.trim())
  }
  find(w, w.activeId)
  return w
}
export function openWorkspace(input) {
  if (input.version === 1) {
    const p = verify(input)
    const t = sequence(p, '时间线 01')
    return { version: 2, name: p.name, assets: p.assets, activeId: t.id, timelines: [t] }
  }
  if (input.version !== 2) throw Error('不支持的工程版本')
  const { version, name, assets, activeId, timelines } = checkNames(input)
  return {
    version,
    name,
    assets,
    activeId,
    timelines: timelines.map((t) => sequence(verify(view(input, t.id)), t.title.trim(), t.id)),
  }
}
function replace(w, t, p) {
  return {
    ...w,
    name: p.name,
    assets: p.assets,
    timelines: w.timelines.map((other) => (other === t ? sequence(p, t.title, t.id) : other)),
  }
}
export function changeWorkspace(w, body) {
  const { action, id = w.activeId } = body
  if (action === 'replace') return openWorkspace(body.project)
  const t = find(w, id)
  if (action === 'switch') return { ...w, activeId: t.id }
  if (action === 'create' || action === 'duplicate') {
    const p =
      action === 'duplicate'
        ? structuredClone(view(w, id))
        : { ...empty(), name: w.name, ratio: t.ratio, fps: t.fps, assets: w.assets }
    if (action === 'duplicate') for (const c of [...p.clips, ...p.markers]) c.id = uid()
    if (body.ratio !== undefined) p.ratio = body.ratio
    if (body.fps !== undefined) p.fps = body.fps
    const next = sequence(verify(p), body.title?.trim())
    return checkNames({ ...w, activeId: next.id, timelines: [...w.timelines, next] })
  }
  if (action === 'rename')
    return checkNames({
      ...w,
      timelines: w.timelines.map((x) => (x === t ? { ...t, title: body.title?.trim() } : x)),
    })
  if (action === 'delete') {
    if (w.timelines.length === 1) throw Error('不能删除最后一条时间线')
    const timelines = w.timelines.filter((x) => x !== t)
    return { ...w, timelines, activeId: t.id === w.activeId ? timelines[0].id : w.activeId }
  }
  if (action === 'reorder') {
    const timelines = [...w.timelines]
    if (!Number.isInteger(body.index) || body.index < 0 || body.index >= timelines.length)
      throw Error('位置无效')
    timelines.splice(timelines.indexOf(t), 1)
    timelines.splice(body.index, 0, t)
    return { ...w, timelines }
  }
  if (action === 'transfer') {
    const target = find(w, body.target)
    if (
      t === target ||
      !Array.isArray(body.clips) ||
      !body.clips.length ||
      new Set(body.clips).size !== body.clips.length
    )
      throw Error('请指定另一条时间线和不同片段')
    const clips = t.clips.filter((c) => body.clips.includes(c.id))
    if (clips.length !== body.clips.length) throw Error('片段不存在')
    const groups = new Map()
    const ops = clips.map(({ id, track, ...props }) => {
      if (!target.lanes.some((l) => l.id === props.lane && l.type === track)) props.lane = ''
      if (props.group) {
        if (!groups.has(props.group)) groups.set(props.group, uid())
        props.group = groups.get(props.group)
      }
      return { op: 'add', track, props }
    })
    const next = replace(w, target, edit(view(w, target.id), ops))
    return body.move
      ? replace(
          next,
          t,
          edit(
            view(w, id),
            body.clips.map((id) => ({ op: 'remove', id })),
          ),
        )
      : next
  }
  if (action === 'template') {
    if (!Number.isInteger(body.index) || !templates[body.index]) throw Error('模板不存在')
    const p = preset(body.index)
    p.name = w.name
    p.assets = w.assets
    return replace(w, t, verify(p))
  }
  if (action && action !== 'import' && action !== 'edit') throw Error('未知工程操作')
  for (const op of body.ops ?? []) {
    if (op.op === 'unregister' && w.timelines.some((x) => x.clips.some((c) => c.asset === op.id)))
      throw Error('仍有时间线在使用这个素材')
    if (
      op.op === 'register' &&
      w.timelines.some((x) => get(x, op.asset.id) || x.markers.some((m) => m.id === op.asset.id))
    )
      throw Error('素材 ID 与片段冲突')
  }
  return replace(w, t, edit(view(w, id), body.ops))
}
