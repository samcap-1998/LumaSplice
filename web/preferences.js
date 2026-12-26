export const labels = {
  play: '播放 / 暂停',
  prev: '上一帧',
  next: '下一帧',
  split: '分割',
  key: '画面关键帧',
  marker: '标记',
  delete: '删除',
  copy: '复制',
  group: '编组',
  ungroup: '解除编组',
  undo: '撤销',
  redo: '重做',
  save: '保存工程',
  volumeKey: '音量关键帧',
  pointIn: '设入点',
  pointOut: '设出点',
}
export const shortcuts = {
  play: 'Space',
  prev: 'ArrowLeft',
  next: 'ArrowRight',
  split: 'S',
  key: 'K',
  marker: 'M',
  delete: 'Backspace',
  copy: 'Mod+D',
  group: 'Mod+G',
  ungroup: 'Mod+Shift+G',
  undo: 'Mod+Z',
  redo: 'Mod+Shift+Z',
  save: 'Mod+S',
  volumeKey: 'V',
  pointIn: 'I',
  pointOut: 'O',
}
export function preferences(input = {}) {
  const { quality = 1, keys = {}, autosave = false } = input
  if (
    ![1, 0.5, 0.25].includes(quality) ||
    typeof autosave !== 'boolean' ||
    !keys ||
    typeof keys !== 'object'
  )
    throw Error('偏好设置无效')
  const map = { ...shortcuts, ...keys }
  const used = new Set()
  for (const [command, v] of Object.entries(map)) {
    if (
      !Object.hasOwn(labels, command) ||
      typeof v !== 'string' ||
      !/^(Mod\+)?(Alt\+)?(Shift\+)?([A-Z0-9]|Arrow(Left|Right|Up|Down)|Space|Backspace|Delete|F[1-9]|F1[0-2])$/.test(
        v,
      )
    )
      throw Error('按键组合无效')
    if (used.has(v)) throw Error('按键冲突 ' + v)
    used.add(v)
  }
  return { quality, keys: map, autosave }
}
export function keyChord(e) {
  const key = e.code === 'Space' ? 'Space' : e.code.replace(/^(Key|Digit)/, '') || e.key
  return (
    (e.ctrlKey || e.metaKey ? 'Mod+' : '') +
    (e.altKey ? 'Alt+' : '') +
    (e.shiftKey ? 'Shift+' : '') +
    key
  )
}
