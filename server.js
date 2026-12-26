import { webFiles } from './files.js'
import { shelf } from './projects.js'
import { nativeRequest } from './native.js'
import { inventory, ensure, serveModel } from './models.js'
import { list, inspect, serve } from './media.js'
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { preset } from './web/model.js'
import { openWorkspace, view, summary, changeWorkspace } from './workspace.js'

const root = fileURLToPath(new URL('.', import.meta.url))
const local = process.env.LUMA_HOME || join(root, '.local', 'v4'),
  store = shelf(local)
const port = Number(process.env.LUMA_PORT || 4387)
const host = '127.0.0.1:' + port
const allowed = new Set(webFiles)
const types = { html: 'text/html', css: 'text/css', js: 'text/javascript' }
const max = 8 * 1024 * 1024
let project = store.exists() ? store.load() : openWorkspace(preset())
let rev = crypto.randomUUID(),
  saved = store.exists() ? project : null
let past = [],
  future = []
const status = () => ({
  rev,
  format: 2,
  studio: true,
  desk: true,
  ...store.info(),
  dirty: saved?.timelines !== project.timelines,
  undo: !!past.length,
  redo: !!future.length,
})
// One visible tab claims each transient playback request. Never persist or replay commands.
let pending
const jobQuery = (body) => body.command === 'studio' && ['status', 'cancel'].includes(body.options?.task)
function bridge(body, json, res) {
  if (body.type === 'claim') {
    if (!pending || pending.claimed || body.rev !== rev || pending.request.rev !== rev) return json({})
    if (
      jobQuery(pending.request) &&
      pending.request.options.jobId &&
      pending.request.options.jobId !== body.jobId
    )
      return json({})
    pending.claimed = true
    return json({ ticket: pending.ticket, request: pending.request })
  }
  if (body.type === 'reply') {
    if (!pending || !pending.claimed || body.ticket !== pending.ticket)
      return json({ error: '请求已失效' }, 409)
    pending.finish(body.result, body.result?.error ? 400 : 200)
    return json({ ok: true })
  }
  if (jobQuery(body)) body.rev = rev
  if (body.rev !== rev) return json({ error: '工程已变化，请重新读取' }, 409)
  if (pending) return json({ error: '已有等待中的浏览器操作' }, 409)
  const ticket = crypto.randomUUID()
  const timer = setTimeout(
    () => finish({ error: '未收到浏览器确认，请检查可见编辑页、弹窗或播放权限' }, 408),
    6000,
  )
  function finish(result, status) {
    if (pending?.ticket !== ticket) return
    clearTimeout(timer)
    pending = null
    if (!res.destroyed) json(result, status)
  }
  pending = { ticket, request: body, finish }
  res.on('close', () => finish({}, 499))
}
function update(body) {
  if (body.rev !== rev) throw Object.assign(Error('工程已变化，请刷新后再试'), { status: 409 })
  const before = { project, saved, past: [...past], future: [...future] }
  if (body.action === 'project_create' || body.action === 'project_switch') {
    if (
      saved !== project &&
      saved?.timelines !== project.timelines &&
      (past.length || future.length || saved)
    )
      throw Error('请先保存当前工程')
    project = store.open(body)
    past = []
    future = []
    saved = project
  } else if (body.action === 'preferences') {
    if (!body.settings || typeof body.settings !== 'object') throw Error('缺少偏好设置')
    store.settings(body.settings)
  } else if (body.action === 'save') {
    store.save(project)
    saved = project
  } else if (body.action === 'switch') {
    project = changeWorkspace(project, body)
  } else if (body.action === 'undo' || body.action === 'redo') {
    const [from, to] = body.action === 'undo' ? [past, future] : [future, past]
    if (!from.length) throw Error('没有可用历史')
    to.push(project)
    const restored = from.pop()
    // Switching tabs is navigation, so history keeps the current tab if it survives.
    project = restored.timelines.some((t) => t.id === project.activeId)
      ? { ...restored, activeId: project.activeId }
      : restored
  } else {
    const next = changeWorkspace(project, body)
    if (Buffer.byteLength(JSON.stringify(next)) > max - 1024) throw Error('工程描述超过 8 MiB')
    past.push(project)
    if (past.length > 40) past.shift()
    future = []
    project = next
  }
  if (store.info().settings.autosave && project !== saved) {
    try {
      store.save(project)
      saved = project
    } catch (error) {
      ;({ project, saved, past, future } = before)
      throw error
    }
  }
  rev = crypto.randomUUID()
  // A job can finish between a status request and its next browser poll.
  if (pending && !pending.claimed) {
    if (jobQuery(pending.request)) pending.request.rev = rev
    else pending.finish({ error: '工程已变化，请重新读取' }, 409)
  }
}
let lastClient = Date.now()
const service = createServer(async (req, res) => {
  function json(value, code = 200) {
    res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' })
    res.end(JSON.stringify(value))
  }
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; connect-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; object-src 'none'",
  )
  try {
    if (req.headers.host !== host || (req.headers.origin && req.headers.origin !== 'http://' + host))
      return json({ error: '本机来源无效' }, 403)
    if (req.url.startsWith('/models/') && req.method === 'GET') return await serveModel(req, res)
    if (req.url.startsWith('/source/')) return serve(req, res, project)
    if (req.url.startsWith('/api/')) {
      if (req.headers['x-luma'] !== '1') return json({ error: '请求头无效' }, 403)
      if (req.url === '/api/projects' && req.method === 'GET')
        return json({ ...status(), projects: store.list() })
      if (req.url.startsWith('/api/native/'))
        return await nativeRequest(req, res, json, rev, view(project))
      if (req.url === '/api/models' && req.method === 'GET') return json(await inventory())
      if (req.url.startsWith('/api/models/') && req.method === 'POST') {
        await ensure(req.url.slice('/api/models/'.length))
        return json(await inventory())
      }
      if (req.url === '/api/library' && req.method === 'GET') return json({ files: list() })
      if (req.url === '/api/status') lastClient = Date.now()
      if (req.url === '/api/status' && req.method === 'GET')
        return json({ ...status(), pending: !!pending && !pending.claimed })
      if (req.url === '/api/control' && req.method === 'POST') {
        const chunks = []
        let size = 0
        for await (const chunk of req) {
          if ((size += chunk.length) > 16384) throw Error('控制请求过长')
          chunks.push(chunk)
        }
        return bridge(JSON.parse(Buffer.concat(chunks).toString()), json, res)
      }
      if (req.url === '/api/workspace' && req.method === 'GET')
        return json({ ...status(), workspace: project })
      if (req.method === 'GET' && req.url.startsWith('/api/timeline/')) {
        const timelineId = req.url.slice('/api/timeline/'.length)
        return json({ ...status(), ...summary(project), timelineId, project: view(project, timelineId) })
      }
      if (req.url !== '/api/project') return json({ error: '路径无效' }, 404)
      if (req.method === 'POST') {
        const chunks = []
        let size = 0
        for await (const chunk of req) {
          size += chunk.length
          if (size > max) throw Error('请求超限')
          chunks.push(chunk)
        }
        const body = JSON.parse(Buffer.concat(chunks).toString())
        if (body.action === 'import') {
          if (body.rev !== rev) return json({ error: '工程已变化' }, 409)
          const asset = await inspect(body.name)
          if (project.assets.some((a) => a.id === asset.id)) throw Error('素材已经在工程中')
          body.ops = [{ op: 'register', asset }]
        }
        if (body.timelineId !== undefined) {
          if (!['template', 'edit'].includes(body.action)) throw Error('不能为此操作指定目标时间线')
          if (typeof body.timelineId !== 'string') throw Error('时间线标识无效')
          body.id = body.timelineId
        }
        update(body)
        if (body.timelineId !== undefined)
          return json({
            ...status(),
            ...summary(project),
            timelineId: body.timelineId,
            project: view(project, body.timelineId),
          })
      } else if (req.method !== 'GET') return json({ error: '不支持该请求' }, 405)
      return json({
        ...status(),
        ...summary(project),
        timelineId: project.activeId,
        project: view(project),
      })
    }
    const name = req.url === '/' ? 'index.html' : req.url.slice(1)
    if (!allowed.has(name) || req.method !== 'GET') return json({ error: '未找到' }, 404)
    const data = readFileSync(join(root, 'web', name))
    res.writeHead(200, { 'Content-Type': types[name.split('.').pop()] + '; charset=utf-8' })
    res.end(data)
  } catch (e) {
    json({ error: e.code ? '本地文件操作失败' : e.message }, e.status || 400)
  }
}).listen(port, '127.0.0.1', () => console.log('LumaSplice  http://' + host))

// The Windows app window is hosted by Edge. Release the local process after the last saved editor closes.
if (process.env.LUMA_DESKTOP === '1' && process.platform === 'win32') {
  const idle = setInterval(() => {
    if (
      Date.now() - lastClient > 300000 &&
      !pending &&
      (!status().dirty || (!past.length && !future.length && !saved))
    ) {
      clearInterval(idle)
      service.close()
    }
  }, 30000)
  idle.unref()
}
