import test from 'node:test'
import assert from 'node:assert/strict'
import {
  empty,
  preset,
  edit,
  get,
  pose,
  parseSrt,
  srt,
  curves,
  meanRate,
  timing,
  length,
} from '../web/model.js'
import { openWorkspace, view, changeWorkspace } from '../workspace.js'

const set = (props) => ({ op: 'set', id: 'shot', props })
const make = () =>
  edit(empty(), [
    { op: 'register', asset: { id: 'video', name: 'demo.mp4', size: 10, type: 'video', duration: 16 } },
    { op: 'add', track: 'main', props: { asset: 'video', id: 'shot', duration: 12, offset: 2 } },
  ])
const near = (a, b) => assert(Math.abs(a - b) < 0.00002, a + ' != ' + b)

test('rate integrals and source continuity across trim, split, constant reset and hold', () => {
  for (const [, curve] of Object.values(curves)) {
    const p = edit(make(), [set({ curve })])
    const c = get(p, 'shot')
    near(c.duration, 12 / meanRate(curve))
    near(timing(c, c.duration).time, 14)
    const cut = 2.342
    const q = edit(p, [{ op: 'split', id: c.id, at: cut }])
    const r = edit(p, [{ op: 'trim', id: c.id, from: cut, to: c.duration - 0.2 }])
    for (const time of [0.05, 1, cut, cut + 0.75, c.duration - 1]) {
      const part = q.clips[time < cut ? 0 : 1]
      near(timing(part, time - part.start).time, timing(c, time).time)
      if (time > cut) near(timing(r.clips[0], time - cut).time, timing(c, time).time)
    }
    near(length(edit(p, [set({ speed: 1 })])), 12)
    const held = edit(p, [{ op: 'freeze', id: c.id, at: cut, duration: 2 }])
    near(length(held), c.duration + 2)
    const still = held.clips[1]
    assert.equal(still.hold, true)
    near(timing(still, 1.7).time, timing(held.clips[2], 0).time)
    assert.equal(timing(still, 1).rate, 0)
  }
  for (const curve of [
    [
      [0, 1],
      [0.5, 1],
    ],
    [
      [0, 1],
      [0.5, 0],
      [1, 2],
    ],
    [
      [0, 1],
      [0.5, 1],
      [0.5, 2],
      [1, 3],
    ],
  ])
    assert.throws(() => edit(make(), [set({ curve })]))
})
test('keyframe easing, blend and chroma parameters; separation retains audio settings', () => {
  const key = (time, x) => ({ time, x, y: 50, opacity: 1, scale: 1, angle: 0 })
  const p = edit(make(), [
    set({
      ease: 'in',
      keys: [key(0, 0), key(12, 100)],
      pan: -0.4,
      lowCut: 80,
      bass: 3,
      chroma: true,
      blend: 'screen',
      volume: 0.8,
    }),
    { op: 'extract', id: 'shot' },
    { op: 'duplicate', id: 'shot' },
  ])
  near(pose(p.clips[0], 6).x, 25)
  assert.equal(p.clips[0].volume, 0)
  assert.equal(p.clips.at(-1).pan, -0.4)
  assert.equal(p.clips.at(-1).volume, 0.8)
  assert.equal(p.clips[1].blend, 'screen')
  for (const props of [
    { blend: 'invalid' },
    { lowCut: 1e6 },
    { pan: 2 },
    { keyColor: 'red' },
    { softness: -0.1 },
  ])
    assert.throws(() => edit(p, [set(props)]))
})
test('caption batch respects titles, style, literal replacement and valid start times', () => {
  const p = edit(preset(), parseSrt('1\n00:00:02,010 --> 00:00:03,000\nA+混剪'))
  const q = edit(p, [
    { op: 'captions', styleFrom: p.clips[4].id, find: 'A+', replacement: '$&', shift: -1 },
  ])
  assert.match(srt(q, true), /00:00:01,010.*\n\$&混剪/)
  assert(!srt(q, true).includes('山野来信'))
  assert.equal(q.clips.at(-1).size, p.clips[4].size)
  assert.throws(() => edit(q, [{ op: 'captions', shift: -5 }]))
})
test('v1 migration, shared references, locked transfers and independent sequences', () => {
  const p = make()
  delete p.clips[0].curve
  const w = openWorkspace(p)
  const q = changeWorkspace(w, { action: 'duplicate', title: '短版', ratio: '9:16' })
  assert.equal(q.assets, w.assets)
  assert.equal(view(q).clips[0].asset, view(w).clips[0].asset)
  assert.equal(view(w).ratio, '16:9')
  assert.throws(() => changeWorkspace(q, { action: 'rename', title: '时间线 01' }))
  assert.throws(() => changeWorkspace(w, { action: 'delete' }))
  const lock = changeWorkspace(q, { ops: [{ op: 'project', locked: ['main'] }] })
  const transfer = {
    action: 'transfer',
    id: w.activeId,
    target: q.activeId,
    clips: ['shot'],
    move: true,
  }
  assert.throws(() => changeWorkspace(lock, transfer))
  assert.equal(view(lock, w.activeId).clips.length, 1)
  const moved = changeWorkspace(q, transfer)
  assert.equal(view(moved, w.activeId).clips.length, 0)
  assert.equal(view(moved).clips.length, 2)
  assert.throws(() =>
    changeWorkspace(moved, { id: w.activeId, ops: [{ op: 'unregister', id: 'video' }] }),
  )
  assert.deepEqual(openWorkspace(JSON.parse(JSON.stringify(moved))), moved)
})
