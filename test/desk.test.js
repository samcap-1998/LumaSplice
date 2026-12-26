import test from 'node:test'
import assert from 'node:assert/strict'
import { edit, empty, preset, timing, volumeAt, get, main } from '../web/model.js'
import { openWorkspace, changeWorkspace, view } from '../workspace.js'
import { plan } from '../web/output.js'
import { gainAt, waveFile } from '../web/audio.js'
import { preferences, keyChord } from '../web/preferences.js'
import { encoderArgs, inputArgs } from '../native.js'
import { spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:net'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { mkdtempSync, readdirSync } from 'node:fs'
const layer = { op: 'lane', action: 'add', id: 'b-roll', track: 'overlay', index: 0, name: 'B 机' }
const add = (id, start = 0) => ({
  op: 'add',
  track: 'overlay',
  props: { asset: 'art0', start, id, lane: 'b-roll' },
})
test('lane order, lock, mute, deletion, legacy workspaces and cross-timeline transfer', () => {
  const p = preset()
  delete p.lanes
  for (const c of p.clips)
    for (const key of ['lane', 'group', 'flow', 'reverse', 'volumeKeys']) delete c[key]
  const original = openWorkspace(p)
  const a = changeWorkspace(original, {
    ops: [
      layer,
      add('b'),
      { op: 'lane', action: 'rename', id: 'b-roll', name: 'B' },
      { op: 'lane', action: 'move', index: 1, id: 'b-roll' },
    ],
  })
  assert.equal(view(a).lanes[1].name, 'B')
  const remove = { op: 'lane', action: 'delete', id: 'b-roll' }
  assert.throws(() => edit(view(a), [remove]))
  const src = view(a)
  const locked = edit(src, [{ op: 'project', locked: ['b-roll'] }])
  assert.throws(() => edit(locked, [{ op: 'remove', id: 'b' }]))
  assert.throws(() => edit(locked, [{ op: 'set', id: main(locked)[0].id, props: { lane: 'b-roll' } }]))
  const b = changeWorkspace(a, { action: 'create', title: 'B' })
  const w = changeWorkspace(b, { action: 'transfer', id: a.activeId, target: b.activeId, clips: ['b'] })
  assert.equal(view(w).clips[0].lane, '')
  assert.equal(view(w, a.activeId).lanes[1].name, 'B')
  assert.deepEqual(openWorkspace(JSON.parse(JSON.stringify(w))), w)
  const q = edit(src, [{ op: 'project', muted: ['b-roll'] }, { op: 'remove', id: 'b' }, remove])
  assert.equal(q.lanes.length, 5)
  assert.deepEqual(q.muted, [])
})
test('group shift is atomic, handles mixed lanes and preserves relative offsets', () => {
  const p = edit(empty(), [layer, add('a', 1), add('b', 3), { op: 'group', ids: ['a', 'b'] }])
  const q = edit(p, [{ op: 'shift', ids: ['a'], delta: 1, lane: 'overlay' }])
  assert.deepEqual(
    q.clips.map((c) => c.start),
    [2, 4],
  )
  assert(q.clips.every((c) => c.lane === 'overlay'))
  assert.throws(() => edit(q, [{ op: 'shift', ids: ['b'], delta: -3 }]))
  assert.deepEqual(
    q.clips.map((c) => c.start),
    [2, 4],
  )
  assert(edit(q, [{ op: 'ungroup', ids: ['a'] }]).clips.every((c) => !c.group))
  const mainEdit = preset(),
    id = main(mainEdit)[0].id
  const grouped = edit(mainEdit, [
    layer,
    add('e', 0),
    { op: 'group', ids: [id, 'e'] },
    { op: 'shift', ids: ['e'], index: 2 },
  ])
  assert.equal(get(grouped, id).start, get(grouped, 'e').start)
})
test('reverse speed ramp, trim, split and gain envelope are continuous', () => {
  const p = edit(empty(), [
    { op: 'register', asset: { name: 'v.mov', type: 'video', duration: 40, id: 'v', size: 44 } },
    {
      op: 'add',
      track: 'main',
      props: {
        id: 'a',
        asset: 'v',
        offset: 3,
        duration: 8,
        curve: [
          [0, 0.5],
          [1, 2],
        ],
        reverse: true,
        flow: true,
        volumeKeys: [
          { time: 0, value: 0.1 },
          { time: 8, value: 0.9 },
        ],
      },
    },
  ])
  const c = get(p, 'a')
  assert.equal(timing(c, 0).time, 13)
  assert.equal(timing(c, 8).time, 3)
  const q = edit(p, [{ op: 'split', id: 'a', at: 3, newId: 'b' }])
  const trim = edit(p, [{ op: 'trim', id: 'a', from: 1, to: 6 }])
  for (const t of [1, 2.5, 3, 5, 6]) {
    const part = get(q, t < 3 ? 'a' : 'b')
    assert(Math.abs(timing(part, t - part.start).time - timing(c, t).time) < 1e-5)
    assert(Math.abs(timing(trim.clips[0], t - 1).time - timing(c, t).time) < 1e-5)
    assert(Math.abs(volumeAt(part, t - part.start) - volumeAt(c, t)) < 1e-5)
  }
  const slow = edit(p, [{ op: 'set', id: 'a', props: { speed: 0.5 } }]).clips[0]
  assert.equal(slow.volumeKeys.at(-1).time, 20)
  assert.throws(() => edit(p, [{ op: 'set', id: 'a', props: { volumeKeys: [{ time: 3, value: 4 }] } }]))
})
test('overlap produces complementary gain and valid stereo PCM layout', async () => {
  const p = edit(empty(), [
    { op: 'register', asset: { name: 'a.wav', type: 'audio', duration: 10, id: 'x', size: 44 } },
    ...['a', 'b'].map((id, i) => ({
      op: 'add',
      track: 'audio',
      props: { id, asset: 'x', start: i * 4 },
    })),
    { op: 'crossfade', ids: ['a', 'b'], duration: 1 },
  ])
  assert.equal(p.clips[1].start, 3)
  assert.equal(gainAt(p.clips[0], 3.25, [], []), 0.75)
  assert.equal(gainAt(p.clips[1], 3.25, [], []), 0.25)
  const bytes = new DataView(await waveFile([1, 0], [-1, 0]).arrayBuffer())
  assert.equal(bytes.getUint16(22, true), 2)
  assert.equal(bytes.getUint32(24, true), 48000)
  assert.equal(bytes.getInt16(44, true), 32767)
  assert.equal(bytes.getInt16(46, true), -32767)
})
test('binding collisions, invalid quality and modifiers', () => {
  assert.equal(keyChord({ ctrlKey: true, shiftKey: true, code: 'KeyS' }), 'Mod+Shift+S')
  assert.throws(() => preferences({ keys: { split: 'K' } }))
  assert.throws(() => preferences({ quality: 0.3 }))
  assert.equal(preferences({ keys: { split: 'B' } }).keys.split, 'B')
})
test('output plan, codecs, range and interpolation without encoding', () => {
  const p = preset()
  const q = plan(p, { from: 0.2, to: 1.5, fps: 60, width: 3840, height: 2160, mbps: 120, codec: 'hevc' })
  assert.equal(q.frames, 78)
  assert.deepEqual(
    encoderArgs(q, 'audio', 'out').filter((s) => ['libx265', '120M', '3840x2160'].includes(s)),
    ['3840x2160', 'libx265', '120M'],
  )
  assert(encoderArgs(plan(p, { codec: 'prores' }), 'audio', 'out').includes('prores_ks'))
  assert.equal(plan(p, { kind: 'png' }).frames, 1)
  for (const bad of [
    { from: 10, to: 1 },
    { from: -0.01 },
    { mbps: 0 },
    { height: 701 },
    { codec: 'evil' },
    { width: 4096, height: 4096 },
  ])
    assert.throws(() => plan(p, bad))
  const args = inputArgs({ start: 1, duration: 5, flow: 60, reverse: true })
  assert(args.some((v) => v.includes('minterpolate=fps=60')))
  assert(args.includes('areverse'))
  assert.throws(() => inputArgs({ flow: '30,other' }))
})
test('MCP project shelf, recovery after abrupt shutdown and preferences', async (t) => {
  const home = mkdtempSync(join(tmpdir(), 'luma-shelf-'))
  const listener = createServer().listen(0, '127.0.0.1')
  await once(listener, 'listening')
  const env = { ...process.env, LUMA_PORT: String(listener.address().port), LUMA_HOME: home }
  listener.close()
  let server
  async function start() {
    server = spawn(process.execPath, ['server.js'], { env })
    await once(server.stdout, 'data')
  }
  t.after(() => server?.kill())
  await start()
  function call(name, args = {}, error = false) {
    const input =
      JSON.stringify({
        jsonrpc: '2.0',
        method: 'tools/call',
        id: 1,
        params: { name, arguments: args },
      }) + '\n'
    const result = JSON.parse(
      spawnSync(process.execPath, ['mcp.js'], { env, input, encoding: 'utf8' }).stdout,
    ).result
    assert.equal(!!result.isError, error, result.content[0].text)
    return error ? null : JSON.parse(result.content[0].text)
  }
  const first = call('projects_list')
  assert.equal(first.settings.autosave, false)
  let a = call('project_create', { name: '一号', rev: first.rev })
  a = call('editor_preferences', { rev: a.rev, autosave: true, quality: 0.25, keys: { split: 'B' } })
  call('timeline_edit', {
    rev: a.rev,
    ops: [layer, add('n'), add('m'), { op: 'group', ids: ['n', 'm'] }],
  })
  server.kill('SIGKILL')
  await once(server, 'exit')
  await start()
  const restored = call('timeline_read')
  assert.equal(restored.settings.keys.split, 'B')
  assert.equal(restored.settings.quality, 0.25)
  assert.equal(restored.project.clips[0].lane, 'b-roll')
  assert.equal(restored.dirty, false)
  const b = call('project_create', { name: '二号', rev: restored.rev })
  call('project_switch', { rev: b.rev, projectId: '../' }, true)
  const old = call('project_switch', { rev: b.rev, projectId: a.projectId })
  assert.equal(old.project.name, '一号')
  assert.equal(old.project.clips.length, 2)
  assert.equal(call('projects_list').projects.length, 2)
  assert.equal(readdirSync(home).length, 3)
})
