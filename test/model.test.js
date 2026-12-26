import test from 'node:test'
import assert from 'node:assert/strict'
import {
  preset,
  empty,
  edit,
  pose,
  main,
  length,
  verify,
  templates,
  parseSrt,
  srt,
  transitions,
} from '../web/model.js'
const add = (track, props) => ({ op: 'add', track, props })
const set = (id, props) => ({ op: 'set', id, props })
test('templates and every transition have finite timings', () => {
  for (let i = 0; i < templates.length; i++) {
    const p = preset(i)
    assert(Math.abs(length(p) - 16) < 0.0001)
    for (const transition of Object.keys(transitions)) {
      const list = main(edit(p, [set(p.clips[1].id, { transition })]))
      assert.equal(list[1].start, list[0].duration - (transition === 'none' ? 0 : 0.6))
    }
  }
})
test('split retimes source, preserves poses and overall duration', () => {
  const k = (time, x) => ({ time, x, y: 50, scale: 1, opacity: 1, angle: 0 })
  const p = edit(empty(), [
    add('main', { id: 'a', asset: 'art0', duration: 5, speed: 2, keys: [k(0, 0), k(5, 100)] }),
  ])
  const q = edit(p, [{ op: 'split', id: 'a', at: 2, newId: 'b' }])
  assert.equal(length(q), 5)
  assert.equal(q.clips[1].offset, 4)
  assert.equal(pose(q.clips[1], 1).x, 60)
  assert.equal(pose(q.clips[0], 2).x, 40)
  assert.equal(length(edit(q, [set('b', { speed: 1 })])), 8)
  assert.equal(p.clips.length, 1)
})
test('atomic invalid changes, locked tracks and clip limits', () => {
  const p = preset(),
    id = p.clips[0].id
  assert.throws(() => edit(p, [set(id, { opacity: 0.5 }), set(id, { duration: -1 })]))
  assert.equal(p.clips[0].opacity, 1)
  assert.throws(() =>
    edit(p, [
      { op: 'project', locked: ['main'] },
      { op: 'remove', id },
    ]),
  )
  assert.throws(() => edit(p, [add('main', { id, asset: 'art0' })]))
  assert.throws(() => edit(p, [set(id, { filter: 'random' })]))
  assert.throws(() => edit(p, [set(id, { start: 1 })]))
  assert.throws(() =>
    edit(p, [
      { op: 'register', asset: { id: 'v', size: 99, type: 'video', duration: 2, name: 'v' } },
      add('main', { asset: 'v', duration: 2, speed: 3 }),
    ]),
  )
  assert.throws(() => verify({ ...p, ratio: '__proto__' }))
})
test('subtitle round trip preserves multiline Chinese and milliseconds', () => {
  const source =
    '1\n00:00:01,220 --> 00:00:02,010\n你好\nHello\n\n2\n00:00:03,000 --> 00:00:05,021\n再见\n'
  assert.equal(srt(edit(empty(), parseSrt(source))), source)
  assert.throws(() => parseSrt('invalid file'))
})
test('trim and reordering recompute overlaps, independent tracks stay put', () => {
  const p = preset(),
    a = p.clips[0],
    b = p.clips[1]
  const q = edit(p, [
    { op: 'trim', id: a.id, from: 1, to: 2 },
    { op: 'move', id: b.id, index: 0 },
  ])
  assert.equal(main(q)[0].id, b.id)
  assert.equal(main(q)[1].duration, 1)
  assert.equal(q.clips.at(-1).start, 0.22)
})
test('template media replacement preserves styling and respects shorter sources', () => {
  const p = preset(),
    id = p.clips[0].id
  const q = edit(p, [
    set(id, { filter: 'film', cropL: 12 }),
    { op: 'register', asset: { id: 'v', name: 'shot', duration: 2, type: 'video', size: 10 } },
    { op: 'replace_asset', id, asset: 'v' },
  ])
  assert.equal(q.clips[0].duration, 2)
  assert.equal(q.clips[0].filter, 'film')
  assert.equal(q.clips[0].asset, 'v')
  assert.throws(() => edit(q, [set(id, { cropR: 90 })]))
})
