export const scenes = ['晨雾山谷', '碧海孤帆', '暮色松林', '极光之夜']
export const transitions = {
  none: '无转场',
  fade: '交叉溶解',
  black: '淡出黑场',
  white: '闪白',
  left: '向左推入',
  right: '向右推入',
  up: '上移',
  down: '下移',
  wipe: '水平擦除',
  vertical: '垂直擦除',
  iris: '圆形展开',
  zoom: '放大溶解',
  spin: '旋转进入',
  blinds: '百叶窗',
  diamond: '菱形展开',
}
export const filters = {
  normal: ['原片', 'none'],
  film: ['胶片', 'contrast(1.15) saturate(.83) sepia(.19)'],
  mono: ['黑白', 'grayscale(1) contrast(1.2)'],
  sun: ['暖阳', 'sepia(.32) saturate(1.5)'],
  ice: ['冷调', 'hue-rotate(22deg) saturate(.75)'],
  soft: ['柔光', 'contrast(.8) brightness(1.18)'],
  pop: ['鲜艳', 'saturate(1.65) contrast(1.08)'],
  print: ['褪色', 'sepia(.5) contrast(.8)'],
}
export const tracks = { text: '文字', overlay: '叠加', main: '主轨', audio: '音乐', voice: '配音' }
export const ratios = {
  '16:9': [1920, 1080],
  '9:16': [1080, 1920],
  '1:1': [1080, 1080],
  '4:5': [1080, 1350],
  '4:3': [1440, 1080],
  '2.35:1': [1920, 816],
}
export const templates = [
  ['山野来信', 'LETTERS FROM THE WILD', '16:9', [0, 1, 2, 3], 'fade'],
  ['向海而生', 'THE COASTLINE', '9:16', [1, 0, 1], 'left'],
  ['暮色漫游', 'AN EVENING WALK', '1:1', [2, 0, 3], 'iris'],
  ['追光之旅', 'INTO THE NIGHT', '2.35:1', [3, 2, 1, 0], 'black'],
  ['新品上市', 'NEW COLLECTION', '4:5', [1, 3, 2], 'wipe'],
  ['旅行日记', 'A TRAVEL DIARY', '4:3', [0, 2, 1], 'zoom'],
]
export const blends = {
  'source-over': '正常',
  screen: '滤色',
  multiply: '正片叠底',
  overlay: '叠加',
  lighten: '变亮',
  darken: '变暗',
  'soft-light': '柔光',
  'hard-light': '强光',
  difference: '差值',
  'color-dodge': '颜色减淡',
}
export const curves = {
  rise: [
    '渐快',
    [
      [0, 0.5],
      [1, 2],
    ],
  ],
  fall: [
    '渐慢',
    [
      [0, 2],
      [1, 0.5],
    ],
  ],
  focus: [
    '慢动作强调',
    [
      [0, 1.5],
      [0.25, 1],
      [0.42, 0.35],
      [0.62, 0.35],
      [0.8, 1],
      [1, 1.5],
    ],
  ],
  rush: [
    '加速掠过',
    [
      [0, 1],
      [0.2, 0.7],
      [0.5, 3],
      [0.8, 0.7],
      [1, 1],
    ],
  ],
  pulse: [
    '双峰',
    [
      [0, 1],
      [0.25, 2.5],
      [0.5, 0.5],
      [0.75, 2.5],
      [1, 1],
    ],
  ],
}
export const easings = { linear: '线性', in: '缓入', out: '缓出', smooth: '缓入缓出' }
export const gradeRanges = {
  exposure: [-3, 3],
  temperature: [-100, 100],
  tint: [-100, 100],
  shadows: [-100, 100],
  highlights: [-100, 100],
  whites: [-100, 100],
  blacks: [-100, 100],
  vibrance: [-100, 100],
  fade: [0, 100],
  gradeMix: [0, 1],
}
export const neutralGrade = {
  ...Object.fromEntries(Object.keys(gradeRanges).map((k) => [k, 0])),
  gradeMix: 1,
  bands: {},
  tones: {},
}
export const gradeKeys = [
  ...Object.keys(neutralGrade),
  'brightness',
  'contrast',
  'saturation',
  'hue',
  'filter',
]
export const bandNames = {
  red: 0,
  orange: 30,
  yellow: 60,
  green: 120,
  cyan: 180,
  blue: 240,
  purple: 280,
  pink: 320,
}
export const grades = {
  warm: { temperature: 24, tint: 4, highlights: -24, shadows: 24, contrast: 1.1, vibrance: 16 },
  coast: {
    temperature: -14,
    tint: -6,
    blacks: -18,
    vibrance: 25,
    bands: { blue: [-18, 30, -12], cyan: [-5, 18, 12], orange: [3, 10, 8] },
  },
  analog: {
    temperature: 12,
    fade: 18,
    contrast: 1.08,
    saturation: 0.87,
    tones: { master: [4, 20, 51, 81, 97], b: [9, 30, 51, 72, 94] },
  },
  bnw: { saturation: 0, contrast: 1.18, blacks: -10, highlights: -15 },
}
const additions = {
  lane: '',
  group: '',
  reverse: false,
  flow: false,
  volumeKeys: [],
  ...neutralGrade,
  portrait: false,
  matteThreshold: 0.5,
  matteSoftness: 0.28,
  curve: [],
  hold: false,
  blend: 'source-over',
  ease: 'linear',
  chroma: false,
  keyColor: '#00ff00',
  tolerance: 0.22,
  softness: 0.12,
  hue: 0,
  pan: 0,
  bass: 0,
  treble: 0,
  lowCut: 0,
  duck: 0,
}
export const styles = {
  caption: false,
  font: 'sans',
  size: 8,
  color: '#ffffff',
  bold: true,
  box: false,
  stroke: 0,
  align: 'center',
  animate: 'none',
}
export const base = {
  ...additions,
  start: 0,
  duration: 4,
  offset: 0,
  speed: 1,
  x: 50,
  y: 50,
  scale: 1,
  angle: 0,
  opacity: 1,
  fit: 'cover',
  cropL: 0,
  cropT: 0,
  cropR: 0,
  cropB: 0,
  flip: false,
  mask: 'none',
  brightness: 1,
  contrast: 1,
  saturation: 1,
  blur: 0,
  filter: 'normal',
  volume: 1,
  fadeIn: 0,
  fadeOut: 0,
  transition: 'none',
  overlap: 0.6,
  keys: [],
}
export const uid = () => crypto.randomUUID()
export const round = (n) => Math.round(n * 1e6) / 1e6
export const end = (c) => round(c.start + c.duration)
export const length = (p) => Math.max(0, ...p.clips.map(end))
export const main = (p) => p.clips.filter((c) => c.track === 'main')
export const get = (p, id) => p.clips.find((c) => c.id === id)
export const asset = (p, id) => p.assets.find((a) => a.id === id)
export const motion = ['x', 'y', 'angle', 'scale', 'opacity']
export const bounds = {
  ...gradeRanges,
  matteThreshold: [0, 1],
  matteSoftness: [0.01, 1],
  hue: [-180, 180],
  tolerance: [0, 1],
  softness: [0, 1],
  pan: [-1, 1],
  bass: [-18, 18],
  treble: [-18, 18],
  lowCut: [0, 500],
  duck: [0, 1],
  start: [0, 86400],
  duration: [0.01, 86400],
  offset: [0, 86400],
  speed: [0.25, 4],
  x: [-100, 200],
  y: [-100, 200],
  scale: [0.01, 10],
  angle: [-360, 360],
  opacity: [0, 1],
  brightness: [0, 3],
  contrast: [0, 3],
  saturation: [0, 4],
  blur: [0, 50],
  cropL: [0, 95],
  cropT: [0, 95],
  cropR: [0, 95],
  cropB: [0, 95],
  volume: [0, 3],
  fadeIn: [0, 86400],
  fadeOut: [0, 86400],
  overlap: [0.03, 5],
  size: [1, 80],
  stroke: [0, 20],
}
export const choices = {
  blend: Object.keys(blends),
  ease: Object.keys(easings),
  track: Object.keys(tracks),
  transition: Object.keys(transitions),
  filter: Object.keys(filters),
  fit: ['cover', 'contain'],
  mask: ['none', 'circle', 'round'],
  align: ['left', 'center', 'right'],
  animate: ['none', 'rise', 'type', 'fade', 'pop'],
  font: ['sans', 'serif', 'mono'],
}
function check(ok, msg) {
  if (!ok) throw Error(msg)
}
const str = (v, n = 250) => typeof v === 'string' && v.length > 0 && v.length <= n
const num = (v, min, max) => Number.isFinite(v) && v >= min && v <= max
const validID = (v) => str(v, 100) && /^[a-zA-Z0-9_-]+$/.test(v)
function validate(c, p) {
  for (const [k, v] of Object.entries(additions)) if (!Object.hasOwn(c, k)) c[k] = v
  check(typeof c.reverse === 'boolean' && typeof c.flow === 'boolean', '倒放或补帧开关无效')
  if (c.reverse) check(c.duration * c.speed <= 30.000001, '倒放请先分割为 30 秒内的片段')
  if (c.reverse || c.flow)
    check(
      !c.hold && asset(p, c.asset)?.type === 'video' && ['main', 'overlay'].includes(c.track),
      '倒放和光流需要视频',
    )
  check(c.group === '' || validID(c.group), '编组无效')
  check(
    typeof c.lane === 'string' && p.lanes.some((l) => l.id === laneId(c) && l.type === c.track),
    '片段轨道无效',
  )
  check(
    Array.isArray(c.volumeKeys) &&
      c.volumeKeys.length <= 2000 &&
      c.volumeKeys.every(
        (k, i, a) => num(k.time, 0, c.duration) && num(k.value, 0, 3) && (!i || k.time > a[i - 1].time),
      ),
    '音量关键帧无效',
  )
  check(c.bands && typeof c.bands === 'object' && !Array.isArray(c.bands), 'HSL 参数无效')
  for (const [k, v] of Object.entries(c.bands))
    check(
      Object.hasOwn(bandNames, k) &&
        Array.isArray(v) &&
        v.length === 3 &&
        num(v[0], -60, 60) &&
        v.slice(1).every((x) => num(x, -100, 100)),
      '色相范围 ±60°，饱和度和亮度范围 ±100',
    )
  check(c.tones && typeof c.tones === 'object' && !Array.isArray(c.tones), '曲线参数无效')
  for (const [k, v] of Object.entries(c.tones))
    check(
      ['master', 'r', 'g', 'b'].includes(k) &&
        Array.isArray(v) &&
        v.length === 5 &&
        v.every((x) => num(x, 0, 100)),
      'RGB 曲线需要 5 个 0–100 的值',
    )
  check(
    typeof c.portrait === 'boolean' && (!c.portrait || ['main', 'overlay'].includes(c.track)),
    '人像抠图仅适用于画面',
  )
  if (c.track === 'text' && !Object.hasOwn(c, 'caption')) c.caption = false
  check(typeof c.keyColor === 'string' && /^#[a-fA-F0-9]{6}$/.test(c.keyColor), '抠像颜色无效')
  check(Array.isArray(c.curve), '曲线无效')
  if (c.curve.length)
    check(!c.hold && Math.abs(c.speed - meanRate(c.curve)) < 1e-7, '平均速度与曲线不一致')
  check(validID(c.id), '无效片段 ID')
  check(c.cropL + c.cropR <= 95 && c.cropT + c.cropB <= 95, '裁切后画面至少要保留 5%')
  for (const key of Object.keys(c)) {
    check(
      Object.hasOwn(base, key) ||
        Object.hasOwn(styles, key) ||
        ['id', 'track', 'asset', 'text'].includes(key),
      '未知属性 ' + key,
    )
    if (Object.hasOwn(bounds, key)) check(num(c[key], ...bounds[key]), key + ' 超出范围')
    if (Object.hasOwn(choices, key)) check(choices[key].includes(c[key]), key + ' 选项无效')
    if (['flip', 'bold', 'box', 'hold', 'chroma', 'caption'].includes(key))
      check(typeof c[key] === 'boolean', key + ' 必须为布尔值')
  }
  check(
    Object.keys(base).every((k) => Object.hasOwn(c, k)) && Object.hasOwn(tracks, c.track),
    '片段属性不完整',
  )
  check(Array.isArray(c.keys) && c.keys.length <= 1000, '关键帧数量无效')
  let last = -1
  for (const k of c.keys) {
    check(
      num(k.time, 0, c.duration) && k.time > last && motion.every((n) => num(k[n], ...bounds[n])),
      '关键帧时间或数值无效',
    )
    last = k.time
  }
  if (c.track === 'text') {
    check(
      !c.hold &&
        !c.curve.length &&
        str(c.text, 5000) &&
        Object.keys(styles).every((k) => Object.hasOwn(c, k)) &&
        /^#[a-fA-F0-9]{6}$/.test(c.color) &&
        !c.asset,
      '文字属性无效',
    )
  } else {
    const a = asset(p, c.asset)
    check(a, '找不到素材')
    check(
      ['voice', 'audio'].includes(c.track) ? ['audio', 'video'].includes(a.type) : a.type !== 'audio',
      '素材与轨道类型不匹配',
    )
    if (c.hold)
      check(
        a.type === 'video' && ['main', 'overlay'].includes(c.track) && c.offset < a.duration,
        '定格需要有效视频帧',
      )
    if (c.curve.length) check(a.duration > 0, '变速曲线需要音视频素材')
    if (a.duration && !c.hold)
      check(c.offset + c.duration * c.speed <= a.duration + 0.00001, '片段超过素材可用时长')
  }
}
export function layout(p) {
  let prev
  for (const c of main(p)) {
    const overlap =
      prev && c.transition !== 'none' ? Math.min(c.overlap, prev.duration / 2, c.duration / 2) : 0
    c.start = prev ? round(end(prev) - overlap) : 0
    prev = c
  }
  return p
}
export function verify(p) {
  check(
    p.version === 1 &&
      str(p.name, 120) &&
      Object.hasOwn(ratios, p.ratio) &&
      [24, 25, 30, 50, 60].includes(p.fps),
    '工程参数无效',
  )
  check(
    Array.isArray(p.assets) &&
      Array.isArray(p.clips) &&
      p.assets.length <= 1000 &&
      p.clips.length <= 5000,
    '工程容量超限',
  )
  const ids = new Set()
  for (const obj of [...p.assets, ...p.clips]) {
    check(validID(obj.id) && !ids.has(obj.id), 'ID 无效或重复')
    ids.add(obj.id)
  }
  for (const a of p.assets) {
    check(
      str(a.name, 512) && ['scene', 'video', 'audio', 'image'].includes(a.type) && num(a.size, 0, 1e13),
      '素材无效',
    )
    if (a.type === 'scene') check(Number.isInteger(a.scene) && scenes[a.scene], '场景不存在')
    check(
      ['scene', 'image'].includes(a.type) ? a.duration === 0 : num(a.duration, 0.01, 86400),
      '素材时长无效',
    )
  }
  if (p.markers === undefined) p.markers = []
  check(Array.isArray(p.markers) && p.markers.length <= 1000, '时间线最多可有 1000 个标记')
  for (const m of p.markers) {
    check(
      validID(m.id) &&
        !ids.has(m.id) &&
        num(m.at, 0, 86400) &&
        str(m.label, 120) &&
        typeof m.color === 'string' &&
        /^#[0-9a-f]{6}$/i.test(m.color),
      '时间线标记无效',
    )
    ids.add(m.id)
  }
  p.markers.sort((a, b) => a.at - b.at)
  p.lanes ??= defaultLanes()
  check(
    Array.isArray(p.lanes) &&
      p.lanes.length <= 64 &&
      p.lanes.some((l) => l.id === 'main') &&
      new Set(p.lanes.map((l) => l.id)).size === p.lanes.length,
    '轨道数量或标识无效',
  )
  for (const l of p.lanes)
    check(
      validID(l.id) &&
        str(l.name, 36) &&
        Object.hasOwn(tracks, l.type) &&
        (Object.hasOwn(tracks, l.id) ? l.type === l.id : l.type !== 'main'),
      '轨道类型无效',
    )
  for (const c of p.clips) validate(c, p)
  for (const key of ['muted', 'locked'])
    check(Array.isArray(p[key]) && p[key].every((t) => p.lanes.some((l) => l.id === t)), '轨道参数无效')
  return layout(p)
}
export const laneId = (c) => c.lane || c.track
export const defaultLanes = () => Object.entries(tracks).map(([id, name]) => ({ id, name, type: id }))
export function volumeAt(c, t, cursor) {
  const keys = c.volumeKeys
  if (!keys?.length) return c.volume
  const i = cursor ?? keys.findIndex((k) => k.time >= t)
  if (i < 0 || i >= keys.length) return keys.at(-1).value
  if (!i) return keys[0].value
  const a = keys[i - 1],
    b = keys[i]
  return a.value + ((b.value - a.value) * (t - a.time)) / (b.time - a.time)
}
function cropVolume(c, from, to) {
  if (!c.volumeKeys.length) return []
  return [
    { time: 0, value: volumeAt(c, from) },
    ...c.volumeKeys
      .filter((k) => k.time > from && k.time < to)
      .map((k) => ({ ...k, time: round(k.time - from) })),
    { time: round(to - from), value: volumeAt(c, to) },
  ]
}
export function empty() {
  return {
    version: 1,
    lanes: defaultLanes(),
    name: '未命名工程',
    ratio: '16:9',
    fps: 30,
    assets: scenes.map((name, scene) => ({
      id: 'art' + scene,
      name,
      scene,
      type: 'scene',
      duration: 0,
      size: 0,
    })),
    clips: [],
    markers: [],
    muted: [],
    locked: [],
  }
}
export function clip(track, props = {}) {
  return {
    ...base,
    keys: [],
    ...(track === 'text' ? styles : {}),
    ...(track === 'overlay' ? { scale: 0.38, fit: 'contain' } : {}),
    id: uid(),
    track,
    ...props,
  }
}
export function preset(i = 0) {
  const [name, subtitle, ratio, art, transition] = templates[i]
  const p = empty()
  p.name = name
  p.ratio = ratio
  const duration = (16 + (art.length - 1) * 0.6) / art.length
  p.clips = art.map((s, j) =>
    clip('main', { asset: 'art' + s, duration: round(duration), transition: j ? transition : 'none' }),
  )
  p.clips.push(
    clip('text', { text: name, start: 0, duration: 3.6, size: 10.5, y: 46, animate: 'rise' }),
    clip('text', {
      text: subtitle.split('').join(' '),
      start: 0.22,
      duration: 3.35,
      size: 2.25,
      y: 58.5,
      bold: false,
      animate: 'fade',
    }),
  )
  return verify(p)
}
export function pose(c, t) {
  const a = c.keys.findLast((k) => k.time <= t) || c.keys[0],
    b = c.keys.find((k) => k.time >= t) || a
  const u = a === b ? 0 : (t - a.time) / (b.time - a.time)
  const f =
    c.ease === 'smooth'
      ? u * u * (3 - 2 * u)
      : c.ease === 'in'
        ? u * u
        : c.ease === 'out'
          ? 1 - (1 - u) ** 2
          : u
  return Object.fromEntries(motion.map((n) => [n, a ? a[n] + (b[n] - a[n]) * f : c[n]]))
}
// Control points are [fraction of output duration, playback rate].
// The integral of the piecewise linear rate gives source time, including after a trim.
export function meanRate(points) {
  check(Array.isArray(points) && points.length >= 2 && points.length <= 64, '需要 2–64 个曲线点')
  let area = 0
  for (let i = 0; i < points.length; i++) {
    const v = points[i],
      prev = points[i - 1]
    check(
      Array.isArray(v) &&
        v.length === 2 &&
        num(v[0], 0, 1) &&
        num(v[1], 0.25, 4) &&
        (!i ? v[0] === 0 : v[0] > prev[0]),
      '速度点需递增，范围 0.25–4 倍',
    )
    if (i) area += ((v[0] - prev[0]) * (prev[1] + v[1])) / 2
  }
  check(points.at(-1)[0] === 1, '最后一点的位置必须是 1')
  return Math.max(0.25, Math.min(4, area))
}
export function timing(c, dt) {
  const point = forwardTime(c, dt)
  if (c.reverse && !c.hold) point.time = 2 * c.offset + c.duration * c.speed - point.time
  return point
}
function forwardTime(c, dt) {
  if (c.hold) return { rate: 0, time: c.offset }
  const u = Math.min(1, Math.max(0, dt / c.duration))
  if (!c.curve?.length) return { rate: c.speed, time: c.offset + u * c.duration * c.speed }
  let area = 0
  for (let i = 1; i < c.curve.length; i++) {
    const [x, v] = c.curve[i - 1],
      [y, w] = c.curve[i]
    const span = Math.min(y, u) - x
    const rate = v + (w - v) * (span / (y - x))
    area += (span * (v + rate)) / 2
    if (y >= u) return { rate, time: c.offset + area * c.duration }
  }
}
function cropCurve(c, from, to) {
  if (!c.curve.length) return {}
  const points = [[0, timing(c, from).rate]]
  for (const [u, v] of c.curve) {
    const t = u * c.duration
    if (t > from + 1e-9 && t < to - 1e-9) points.push([(t - from) / (to - from), v])
  }
  points.push([1, timing(c, to).rate])
  return { curve: points, speed: meanRate(points) }
}
function cropKeys(c, from, to) {
  if (!c.keys.length) return []
  return [
    { time: 0, ...pose(c, from) },
    ...c.keys
      .filter((k) => k.time > from && k.time < to)
      .map((k) => ({ ...k, time: round(k.time - from) })),
    { time: round(to - from), ...pose(c, to) },
  ]
}
function apply(p, o) {
  const c = get(p, o.id)
  const unlocked = (t) => check(!p.locked.includes(t), '请先解锁轨道')
  const ensureLane = (id, type) => {
    if (!p.lanes.some((l) => l.id === id) && id === type && Object.hasOwn(tracks, type))
      p.lanes.push({ id, type, name: tracks[type] })
    unlocked(id)
  }
  if (o.op === 'lane') {
    const i = p.lanes.findIndex((l) => l.id === o.id)
    if (o.action === 'add') {
      check(i < 0 && o.track !== 'main' && Object.hasOwn(tracks, o.track), '请选择其他轨道标识或类型')
      const index = o.index ?? (o.track === 'overlay' || o.track === 'text' ? 0 : p.lanes.length)
      check(Number.isInteger(index) && num(index, 0, p.lanes.length), '位置无效')
      p.lanes.splice(index, 0, { id: o.id ?? uid(), type: o.track, name: o.name ?? tracks[o.track] })
    } else {
      check(i >= 0, '轨道不存在')
      unlocked(o.id)
      if (o.action === 'delete') {
        check(
          o.id !== 'main' && !p.clips.some((v) => laneId(v) === o.id),
          '保留主轨，请先移走其他轨道上的片段',
        )
        p.lanes.splice(i, 1)
        p.muted = p.muted.filter((id) => id !== o.id)
      } else if (o.action === 'rename') p.lanes[i].name = o.name
      else if (o.action === 'move') {
        check(Number.isInteger(o.index) && num(o.index, 0, p.lanes.length - 1), '位置无效')
        p.lanes.splice(o.index, 0, p.lanes.splice(i, 1)[0])
      } else throw Error('未知轨道操作')
    }
    return
  }
  if (['group', 'ungroup', 'shift', 'crossfade'].includes(o.op)) {
    check(
      Array.isArray(o.ids) && o.ids.length > 0 && new Set(o.ids).size === o.ids.length,
      '请指定不同的片段',
    )
    const selected = o.ids.map((id) => get(p, id))
    check(selected.every(Boolean), '片段不存在')
    const groups = new Set(selected.map((x) => x.group).filter(Boolean))
    const items =
      o.op === 'crossfade'
        ? selected
        : p.clips.filter((x) => selected.includes(x) || groups.has(x.group))
    for (const x of items) unlocked(laneId(x))
    if (o.op === 'crossfade') {
      check(
        items.length === 2 && items.every((x) => ['audio', 'voice'].includes(x.track)),
        '请选择两个音乐或配音片段',
      )
      const [a, b] = items.sort((x, y) => x.start - y.start)
      check(num(o.duration, 0.01, Math.min(a.duration, b.duration)), '交叉时长超限')
      a.fadeOut = b.fadeIn = o.duration
      b.start = round(end(a) - o.duration)
    } else if (o.op === 'shift') {
      let delta = o.delta ?? 0
      check(num(delta, -86400, 86400), '移动距离无效')
      const block = items.filter((x) => x.track === 'main')
      if (block.length) {
        const first = block[0].start
        const rest = main(p).filter((x) => !block.includes(x))
        const index = o.index ?? rest.filter((x) => x.start + x.duration / 2 < first + delta).length
        check(Number.isInteger(index) && num(index, 0, rest.length), '主轨位置无效')
        p.clips = p.clips.filter((x) => !block.includes(x))
        p.clips.splice(rest[index] ? p.clips.indexOf(rest[index]) : p.clips.length, 0, ...block)
        layout(p)
        delta = block[0].start - first
      }
      for (const x of items)
        if (x.track !== 'main') {
          x.start = round(x.start + delta)
          if (o.lane !== undefined) {
            const dest = p.lanes.find((l) => l.id === o.lane)
            check(dest && dest.type === x.track, '请移到同类型轨道')
            unlocked(dest.id)
            x.lane = dest.id
          }
        }
    } else {
      check(items.length > 1 || o.op === 'ungroup', '至少选择两个片段')
      const group = o.op === 'group' ? uid() : ''
      for (const x of items) x.group = group
    }
    return
  }
  if (o.op === 'project') {
    for (const k of ['name', 'ratio', 'fps', 'muted', 'locked']) if (Object.hasOwn(o, k)) p[k] = o[k]
    return
  }
  if (o.op === 'marker' || o.op === 'unmark') {
    const i = p.markers.findIndex((m) => m.id === o.id)
    if (o.op === 'unmark') {
      check(i >= 0, '标记不存在')
      p.markers.splice(i, 1)
    } else {
      const old = p.markers[i]
      const m = {
        id: o.id ?? uid(),
        at: o.at ?? old?.at,
        label: o.label ?? old?.label ?? '标记',
        color: o.color ?? old?.color ?? '#ffbd52',
      }
      if (i < 0) p.markers.push(m)
      else p.markers[i] = m
    }
    return
  }
  if (o.op === 'captions') {
    const list = p.clips.filter((c) => c.track === 'text' && (c.caption || o.includeTitles === true))
    for (const x of list) unlocked(laneId(x))
    check(list.length, '没有字幕，请先导入 SRT 或标记字幕')
    if (o.styleFrom) {
      const source = get(p, o.styleFrom)
      check(source?.track === 'text', '请选择要套用的文字样式')
      const props = Object.keys(styles).filter((k) => k !== 'caption')
      for (const target of list) for (const key of props) target[key] = source[key]
    }
    if (o.find !== undefined) {
      check(
        str(o.find, 5000) && typeof o.replacement === 'string' && o.replacement.length <= 5000,
        '查找或替换文本无效',
      )
      for (const target of list) {
        const hits = target.text.split(o.find)
        check(
          target.text.length + (hits.length - 1) * (o.replacement.length - o.find.length) <= 5000,
          '替换结果过长',
        )
        target.text = hits.join(o.replacement)
      }
    }
    if (o.shift !== undefined) {
      check(num(o.shift, -86400, 86400), '字幕时间偏移无效')
      for (const target of list) target.start = round(target.start + o.shift)
    }
    check(o.styleFrom || o.find !== undefined || o.shift !== undefined, '未指定字幕操作')
    return
  }
  if (o.op === 'register') {
    p.assets.push(o.asset)
    return
  }
  if (o.op === 'unregister') {
    const target = asset(p, o.id)
    check(target && target.type !== 'scene', '只允许移除已登记的外部媒体')
    check(!p.clips.some((v) => v.asset === o.id), '该素材正在使用')
    p.assets = p.assets.filter((a) => a.id !== o.id)
    return
  }
  if (o.op === 'add') {
    ensureLane(o.props?.lane || o.track, o.track)
    check(!o.props?.track, '请用 track 指定轨道')
    const v = clip(o.track, o.props)
    if (v.curve?.length) v.speed = meanRate(v.curve)
    check(v.track === o.track, '轨道不可覆盖')
    p.clips.push(v)
    return
  }
  check(c, '片段不存在')
  unlocked(laneId(c))
  const i = p.clips.indexOf(c)
  if (o.op === 'grade') {
    check(['main', 'overlay'].includes(c.track), '请选择画面片段')
    const source = o.fromId ? get(p, o.fromId) : null
    if (o.fromId) check(source && ['main', 'overlay'].includes(source.track), '调色来源无效')
    if (source || o.reset) for (const k of gradeKeys) c[k] = structuredClone((source || base)[k])
    const props = o.props ?? {}
    check(
      typeof props === 'object' &&
        !Array.isArray(props) &&
        Object.keys(props).every((k) => gradeKeys.includes(k)),
      '未知调色属性',
    )
    Object.assign(c, props)
  } else if (o.op === 'freeze') {
    check(c.track === 'main' && !c.hold && asset(p, c.asset)?.type === 'video', '请选择主轨视频')
    check(num(o.duration, 0.04, 3600), '定格时长无效')
    const dt = round(o.at - c.start)
    const frozen = {
      ...c,
      ...pose(c, dt),
      keys: [],
      id: o.newId || uid(),
      transition: 'none',
      duration: o.duration,
      hold: true,
      reverse: false,
      flow: false,
      volumeKeys: [],
      offset: timing(c, dt).time,
      speed: 1,
      curve: [],
      volume: 0,
    }
    apply(p, { op: 'split', id: c.id, at: o.at })
    p.clips.splice(i + 1, 0, frozen)
  } else if (o.op === 'duplicate') {
    const next = { ...structuredClone(c), id: o.newId || uid(), start: end(c) }
    p.clips.splice(i + 1, 0, next)
  } else if (o.op === 'extract') {
    ensureLane('audio', 'audio')
    check(
      ['main', 'overlay'].includes(c.track) && !c.hold && asset(p, c.asset)?.type === 'video',
      '请选择带声音的视频',
    )
    p.clips.push({
      ...structuredClone(c),
      track: 'audio',
      lane: '',
      group: '',
      reverse: false,
      flow: false,
      portrait: false,
      id: o.newId || uid(),
      transition: 'none',
      keys: [],
    })
    c.volume = 0
    c.volumeKeys = []
  } else if (o.op === 'replace_asset') {
    const a = asset(p, o.asset)
    check(a && c.track !== 'text', '请选中可替换的片段')
    c.asset = a.id
    if (a.type !== 'video') {
      c.flow = false
      c.reverse = false
    }
    c.offset = 0
    if (!a.duration || c.hold) {
      c.hold = false
      c.curve = []
      c.speed = 1
    }
    if (a.duration && a.duration < c.duration * c.speed) {
      const to = round(a.duration / c.speed)
      c.keys = cropKeys(c, 0, to)
      c.volumeKeys = cropVolume(c, 0, to)
      c.duration = to
    }
  } else if (o.op === 'remove') p.clips.splice(i, 1)
  else if (o.op === 'move') {
    check(
      c.track === 'main' && Number.isInteger(o.index) && o.index >= 0 && o.index < main(p).length,
      '主轨位置无效',
    )
    p.clips.splice(i, 1)
    const target = main(p)[o.index]
    p.clips.splice(target ? p.clips.indexOf(target) : p.clips.length, 0, c)
  } else if (o.op === 'set') {
    const v = o.props
    check(v && typeof v === 'object' && !Array.isArray(v) && !Object.hasOwn(v, '__proto__'), '属性无效')
    check(!Object.hasOwn(v, 'id') && !Object.hasOwn(v, 'track'), '不能改写标识或轨道')
    check(c.track !== 'main' || !Object.hasOwn(v, 'start'), '主轨自动吸附，请用 move 排序')
    if (v.lane !== undefined) unlocked(v.lane || c.track)
    if (v.curve !== undefined) {
      check(Array.isArray(v.curve), '曲线格式无效')
      v.speed = v.curve.length ? meanRate(v.curve) : (v.speed ?? 1)
    } else if (v.speed !== undefined) v.curve = []
    if (v.speed !== undefined && v.duration === undefined)
      v.duration = round((c.duration * c.speed) / v.speed)
    if (v.duration && c.volumeKeys.length && !v.volumeKeys)
      v.volumeKeys = c.volumeKeys.map((k) => ({ ...k, time: round((k.time * v.duration) / c.duration) }))
    if (v.duration && c.keys.length && !v.keys)
      v.keys = c.keys.map((k) => ({ ...k, time: round((k.time * v.duration) / c.duration) }))
    Object.assign(c, v)
  } else if (o.op === 'split' || o.op === 'trim') {
    const from = round(o.op === 'split' ? o.at - c.start : (o.from ?? 0))
    const to = round(o.op === 'split' ? c.duration : (o.to ?? c.duration))
    check(from >= 0 && to <= c.duration && to - from >= 0.01, '裁切点超出片段')
    const right = {
      ...c,
      keys: cropKeys(c, from, to),
      volumeKeys: cropVolume(c, from, to),
      start: round(c.start + from),
      duration: round(to - from),
      offset: round(timing(c, c.reverse ? to : from).time),
      ...cropCurve(c, from, to),
    }
    if (o.op === 'split') {
      check(from >= 0.01, '分割点需要位于片段内')
      if (c.track === 'main') {
        const list = main(p),
          idx = list.indexOf(c),
          prev = list[idx - 1],
          next = list[idx + 1]
        check(
          (!prev || from >= 2 * (end(prev) - c.start) - 1e-6) &&
            (!next || to - from >= 2 * (end(c) - next.start) - 1e-6),
          '分割位置太靠近转场，请先缩短转场',
        )
      }
      c.keys = cropKeys(c, 0, from)
      c.volumeKeys = cropVolume(c, 0, from)
      if (c.reverse) c.offset = round(timing(c, from).time)
      Object.assign(c, cropCurve(c, 0, from))
      c.duration = from
      c.fadeOut = 0
      p.clips.splice(i + 1, 0, { ...right, id: o.newId || uid(), transition: 'none', fadeIn: 0 })
    } else Object.assign(c, right)
  } else throw Error('未知操作')
}
export function edit(project, ops) {
  check(Array.isArray(ops) && ops.length > 0 && ops.length <= 5000, '需要 1–5000 条操作')
  const p = structuredClone(project)
  p.lanes ??= defaultLanes()
  for (const o of structuredClone(ops)) {
    apply(p, o)
    if (
      ['set', 'add', 'split', 'move', 'trim', 'remove', 'replace_asset', 'freeze', 'duplicate'].includes(
        o.op,
      )
    )
      layout(p)
  }
  return verify(p)
}
export function parseSrt(source) {
  const seconds = (t) => t.split(/[:,.]/).reduce((n, x, i) => n + Number(x) * [3600, 60, 1, 0.001][i], 0)
  const result = []
  for (const block of source
    .trim()
    .replace(/\r/g, '')
    .split(/\n\s*\n/)) {
    const m = block.match(/(\d+:\d\d:\d\d[.,]\d{3})\s*-->\s*(\d+:\d\d:\d\d[.,]\d{3})[^\n]*\n([\s\S]+)/)
    if (m)
      result.push({
        op: 'add',
        track: 'text',
        props: {
          start: seconds(m[1]),
          duration: round(seconds(m[2]) - seconds(m[1])),
          text: m[3].trim(),
          caption: true,
          y: 87,
          size: 5,
          stroke: 3,
        },
      })
  }
  check(result.length, '无法识别 SRT 字幕')
  return result
}
export function srt(p, onlyCaptions = false) {
  const time = (n) => {
    const ms = Math.round(n * 1000)
    return (
      [Math.floor(ms / 3600000), Math.floor(ms / 60000) % 60, Math.floor(ms / 1000) % 60]
        .map((x) => String(x).padStart(2, '0'))
        .join(':') +
      ',' +
      String(ms % 1000).padStart(3, '0')
    )
  }
  return p.clips
    .filter((c) => c.track === 'text' && (!onlyCaptions || c.caption))
    .sort((a, b) => a.start - b.start)
    .map((c, i) => [i + 1, time(c.start) + ' --> ' + time(end(c)), c.text + '\n'].join('\n'))
    .join('\n')
}
