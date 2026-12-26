import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, readFileSync, symlinkSync } from 'node:fs'
import { spawn, spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { once } from 'node:events'
import { createServer } from 'node:net'

test('stdio MCP ↔ editor, conflict control, persistence and scoped file serving', async (t) => {
  const tmp = mkdtempSync(join(tmpdir(), 'lumasplice-test-'))
  const listener = createServer().listen(0, '127.0.0.1')
  await once(listener, 'listening')
  const port = listener.address().port
  listener.close()
  const url = 'http://127.0.0.1:' + port
  const env = {
    ...process.env,
    LUMA_PORT: String(port),
    LUMA_HOME: tmp,
    LUMA_MEDIA_DIR: tmp,
    LUMA_MODEL_DIR: join(tmp, '.models'),
  }
  // Source fixture only tests reference and byte ranges, no image decoder involved.
  writeFileSync(join(tmp, 'test.png'), '0123456789')
  writeFileSync(join(tmp, '.hidden.jpg'), 'hidden')
  if (process.platform !== 'win32') symlinkSync(join(tmp, 'test.png'), join(tmp, 'alias.png'))
  let server
  async function start() {
    server = spawn(process.execPath, ['server.js'], { env })
    await once(server.stdout, 'data')
  }
  t.after(() => server?.kill())
  await start()
  const api = (path) => fetch(url + path, { headers: { 'X-Luma': '1' } })
  assert.equal((await fetch(url + '/api/project')).status, 403)
  assert.equal(
    (await fetch(url + '/api/project', { headers: { Origin: 'https://example.org', 'X-Luma': '1' } }))
      .status,
    403,
  )
  assert.equal((await api('/.local/project.json')).status, 404)
  function rpc(method, params = {}) {
    const input = JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) + '\n'
    const proc = spawnSync(process.execPath, ['mcp.js'], { env, input, encoding: 'utf8', timeout: 5000 })
    assert.equal(proc.status, 0, proc.stderr)
    return JSON.parse(proc.stdout).result
  }
  const call = (name, args = {}, error = false) => {
    const r = rpc('tools/call', { name, arguments: args })
    assert.equal(!!r.isError, error, r.content[0].text)
    if (!error) return name === 'captions_read' ? r.content[0].text : JSON.parse(r.content[0].text)
  }
  assert.equal(rpc('initialize', { protocolVersion: '2025-06-18' }).protocolVersion, '2025-06-18')
  const tools = rpc('tools/list').tools
  assert.equal(new Set(tools.map((t) => t.name)).size, tools.length)
  assert.equal(call('editor_catalog').templates.length, 6)
  for (const name of [
    'color_grade',
    'model_status',
    'color_scope',
    'analysis_start',
    'analysis_status',
    'analysis_cancel',
  ])
    assert(tools.some((t) => t.name === name))
  const modelState = call('model_status')
  assert.equal(modelState.speech.cached, 0)
  assert.equal(modelState.portrait.ready, false)
  assert.equal((await api('/models/speech/unlisted')).ok, false)
  const first = call('timeline_read')
  call('analysis_start', { rev: first.rev, task: 'unsupported', id: first.project.clips[0].id }, true)
  assert.deepEqual(
    call('media_list').files.map((f) => f.name),
    ['test.png'],
  )
  for (const name of ['../test.png', '.hidden.jpg', 'alias.png'])
    call('media_import', { rev: first.rev, name }, true)
  const media = call('media_import', { rev: first.rev, name: 'test.png' })
  const bytes = await fetch(url + '/source/' + media.asset.id, { headers: { Range: 'bytes=2-5' } })
  assert.equal(bytes.status, 206)
  assert.equal(await bytes.text(), '2345')
  call('timeline_edit', { rev: first.rev, ops: [{ op: 'project', name: 'stale' }] }, true)
  call(
    'timeline_edit',
    {
      rev: media.rev,
      ops: [
        { op: 'project', name: 'rollback' },
        { op: 'remove', id: 'missing' },
      ],
    },
    true,
  )
  assert.equal(call('timeline_read').project.name, first.project.name)
  const next = call('timeline_edit', {
    rev: media.rev,
    ops: [
      { op: 'project', name: 'edited' },
      { op: 'add', track: 'main', props: { asset: media.asset.id } },
    ],
  })
  const read = async () => await (await api('/api/project')).json()
  assert.equal((await read()).project.name, 'edited')
  const undo = call('timeline_undo', { rev: next.rev })
  assert.equal((await read()).project.name, first.project.name)
  const redo = call('timeline_redo', { rev: undo.rev })
  const preset = call('template_apply', { rev: redo.rev, index: 2 })
  const sub = call('captions_add', {
    rev: preset.rev,
    srt: '1\n00:00:01,000 --> 00:00:02,000\n字幕测试',
  })
  assert.match(call('captions_read'), /字幕测试/)
  const before = call('timelines_list')
  const firstId = before.activeId
  const blank = call('timeline_create', { rev: sub.rev, title: '抖音', ratio: '9:16', fps: 25 })
  const secondId = blank.activeId
  assert.equal(blank.timelines.length, 2)
  assert.equal(blank.clips.length, 0)
  const copied = call('timeline_transfer', {
    rev: blank.rev,
    id: firstId,
    target: secondId,
    clips: [sub.clips[0].id],
  })
  assert.equal(copied.clips.length, 1)
  assert.notEqual(copied.clips[0].id, sub.clips[0].id)
  const renamed = call('timeline_rename', { rev: copied.rev, id: secondId, title: '竖版' })
  const moved = call('timeline_reorder', { rev: renamed.rev, id: secondId, index: 0 })
  const dup = call('timeline_duplicate', { rev: moved.rev, id: secondId, title: '方形', ratio: '1:1' })
  assert.equal(dup.timelines[2].ratio, '1:1')
  const applied = call('template_apply', { rev: dup.rev, index: 1 })
  assert.equal(applied.timelines[0].count, 1)
  const removed = call('timeline_delete', { rev: applied.rev, id: dup.activeId })
  const switched = call('timeline_switch', { rev: removed.rev, id: firstId })
  assert.match(call('captions_read'), /字幕测试/)
  const hidden = call('timeline_read', { timelineId: secondId })
  assert.equal(hidden.activeId, firstId)
  assert.equal(hidden.project.ratio, '9:16')
  const targeted = call('timeline_edit', {
    timelineId: secondId,
    rev: hidden.rev,
    ops: [
      {
        op: 'set',
        id: hidden.project.clips[0].id,
        props: { blend: 'screen', ease: 'smooth', chroma: true },
      },
      { op: 'marker', at: 1, label: '检查节奏' },
    ],
  })
  assert.equal(targeted.activeId, firstId)
  assert.equal(call('timeline_read', { timelineId: secondId }).project.markers[0].label, '检查节奏')
  assert.equal(call('timeline_read').project.markers.length, 0)
  assert.equal(call('timeline_read', { timelineId: secondId }).project.clips[0].chroma, true)
  assert.equal(call('timeline_read').project.clips[0].chroma, false)
  const grade = call('color_grade', {
    rev: targeted.rev,
    timelineId: secondId,
    ids: [hidden.project.clips[0].id],
    preset: 'coast',
    props: { exposure: 0.45 },
  })
  assert.equal(grade.activeId, firstId)
  const graded = call('timeline_read', { timelineId: secondId }).project.clips[0]
  assert.equal(graded.exposure, 0.45)
  assert.deepEqual(graded.bands.blue, [-18, 30, -12])
  assert.equal(call('timeline_read').project.clips[0].exposure, 0)
  const batch = call('captions_edit', {
    rev: grade.rev,
    timelineId: firstId,
    find: '字幕测试',
    replacement: '字幕校正',
  })
  assert.match(call('captions_read', { timelineId: firstId, onlyCaptions: true }), /字幕校正/)
  assert.equal(call('captions_read', { timelineId: secondId }), '')
  const lockedRead = call('timeline_switch', { rev: batch.rev, id: secondId })
  const undone = call('timeline_undo', { rev: lockedRead.rev })
  assert.equal(undone.activeId, secondId)
  assert.match(call('captions_read', { timelineId: firstId }), /字幕测试/)
  const redone = call('timeline_redo', { rev: undone.rev })
  assert.equal(redone.activeId, secondId)
  const back = call('timeline_switch', { rev: redone.rev, id: firstId })
  const doc = call('project_read').workspace
  const fresh = call('project_new', { rev: back.rev })
  assert.equal(fresh.clips.length, 0)
  const restored = call('project_open', { rev: fresh.rev, project: doc })
  assert.equal(restored.timelines.length, 2)
  const saved = call('project_save', { rev: restored.rev })
  assert.equal(saved.dirty, false)
  const expected = JSON.parse(readFileSync(join(tmp, 'project.json'), 'utf8'))
  server.kill()
  await once(server, 'exit')
  await start()
  assert.deepEqual(call('project_read').workspace, expected)
  assert.equal((await read()).activeId, firstId)
})
