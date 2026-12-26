import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cameraDelta, correction, match, captions, inverseTime } from '../web/analysis.js'
import { evaluate } from '../web/color.js'
import { preset, edit, base, gradeKeys, verify, timing, curves, meanRate } from '../web/model.js'

test('grades migrate, copy, reset, and reject invalid parameters atomically', () => {
  const p = preset(),
    [a, b] = p.clips
  for (const key of ['tones', 'bands', 'exposure', 'portrait', 'gradeMix']) delete a[key]
  verify(p)
  assert.equal(a.portrait, false)
  const props = {
    temperature: -30,
    shadows: 5,
    bands: { red: [-10, 44, 90] },
    tones: { g: [1, 15, 55, 70, 98] },
  }
  const q = edit(p, [
    { op: 'grade', id: a.id, props },
    { op: 'grade', id: b.id, fromId: a.id },
  ])
  assert.deepEqual(q.clips[1].tones, props.tones)
  const r = edit(q, [{ op: 'grade', id: b.id, reset: true }])
  for (const k of gradeKeys) assert.deepEqual(r.clips[1][k], base[k])
  for (const bad of [
    { x: 3 },
    { exposure: 5 },
    { bands: { red: [65, 0, 0] } },
    { tones: { r: [1, 2] } },
    { tones: { w: [1, 2, 3, 4, 5] } },
  ]) {
    assert.throws(() => edit(q, [{ op: 'grade', id: a.id, props: bad }]))
  }
  assert.throws(() => edit(p, [{ op: 'set', id: p.clips.at(-1).id, props: { portrait: true } }]))
  assert.throws(() => edit({ ...q, locked: ['main'] }, [{ op: 'grade', id: a.id, reset: true }]))
})
test('SDR math preserves neutral, isolates bands and applies per-channel curves', () => {
  const color = [0.45, 0.18, 0.79]
  const near = (a, b) => a.forEach((v, i) => assert(Math.abs(v - b[i]) < 1e-6))
  near(evaluate(base, ...color), color)
  near(evaluate({ ...base, gradeMix: 0, exposure: 2 }, ...color), color)
  near(evaluate({ ...base, bands: { red: [0, -100, 0] } }, 1, 0, 0), [0.5, 0.5, 0.5])
  near(evaluate({ ...base, bands: { red: [0, -100, 0] } }, 0, 0, 1), [0, 0, 1])
  near(evaluate({ ...base, tones: { b: [0, 25, 75, 80, 100] } }, 0.5, 0.5, 0.5), [0.5, 0.5, 0.75])
})
test('track known translations, reject blanks, damp jitter without crossing cuts', () => {
  const w = 180,
    h = 104,
    a = new Uint8Array(w * h),
    b = new Uint8Array(w * h)
  for (let i = 0; i < w * h; i++) {
    const x = i % w,
      y = Math.floor(i / w)
    a[i] = Math.round(
      120 +
        41 * Math.sin(x * 0.43 + y * 0.17) +
        35 * Math.cos(x * 0.07 - y * 0.39) +
        31 * Math.sin(x * y * 0.002),
    )
    if (x + 4 < w && y >= 2) b[i + 4 - 2 * w] = a[i]
  }
  const best = match(a, b, w, h, 88, 53)
  assert.deepEqual([best.dx, best.dy], [4, -2])
  assert.deepEqual(cameraDelta(a, b, w, h), { dx: 4, dy: -2 })
  assert.equal(match(a.fill(0), b, w, h, 88, 53), null)
  const path = [0, 3, 0, 100].map((x, i) => ({ x, y: 1, segment: +(i === 3) }))
  const smooth = correction(path, 2, 0.9)
  assert(smooth[1].x < 0)
  assert.equal(smooth[3].x, 0)
})
test('caption times invert trimmed source timestamps under speed ramps', () => {
  for (const [, curve] of Object.values(curves)) {
    const c = { ...base, curve, duration: 8, speed: meanRate(curve), offset: 1.78, start: 5 }
    const t = timing(c, 2.55).time - c.offset
    assert.equal(inverseTime(c, t), 2.55)
    const result = captions(c, { chunks: [{ text: ' 测试字幕 ', timestamp: [t, null] }] })
    assert.equal(result[0].props.start, 7.55)
    assert.equal(result[0].props.duration, 5.45)
    assert.equal(result[0].props.caption, true)
  }
})
test('long multilingual captions split to the canvas and preserve timing', () => {
  const text = '大家好，欢迎来到今天的节目。我们现在开始学习视频剪辑。'
  const ops = captions({ ...base, start: 3, duration: 6 }, { text }, [1080, 1920])
  assert.equal(ops[0].props.text, '大家好，欢迎来到今天的节目。')
  assert.equal(ops.map((o) => o.props.text).join(''), text)
  assert.equal(ops[0].props.start, 3)
  const last = ops.at(-1).props
  assert.equal(last.start + last.duration, 9)
  assert.throws(() => captions(base, { text: '   ' }))
})

test('component cache stays offline until requested and rejects tampering', async (t) => {
  const { mkdtempSync } = await import('node:fs')
  const { tmpdir } = await import('node:os')
  const { join } = await import('node:path')
  const dir = mkdtempSync(join(tmpdir(), 'lumasplice-components-'))
  const prev = process.env.LUMA_MODEL_DIR
  process.env.LUMA_MODEL_DIR = dir
  t.after(() => {
    if (prev === undefined) delete process.env.LUMA_MODEL_DIR
    else process.env.LUMA_MODEL_DIR = prev
  })
  const { ensure, inventory } = await import('../models.js')
  const mock = t.mock.method(globalThis, 'fetch', async () => new Response(new Uint8Array(136870)))
  assert.equal((await inventory()).speech.cached, 0)
  await assert.rejects(ensure('../portrait'), /未知模型/)
  assert.equal(mock.mock.callCount(), 0)
  const requests = await Promise.allSettled([ensure('portrait'), ensure('portrait')])
  assert.equal(mock.mock.callCount(), 1)
  for (const result of requests) assert.match(result.reason.message, /校验失败/)
  assert.equal((await inventory()).portrait.cached, 0)
})
