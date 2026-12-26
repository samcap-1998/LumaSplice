import {
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  renameSync,
  readdirSync,
  statSync,
} from 'node:fs'
import { join } from 'node:path'
import { empty, uid } from './web/model.js'
import { preferences } from './web/preferences.js'
import { openWorkspace } from './workspace.js'
export function shelf(root) {
  const filename = (id) => {
    if (typeof id !== 'string' || !/^(project|p-[0-9a-f-]{36})$/.test(id)) throw Error('工程编号无效')
    return join(root, id + '.json')
  }
  const meta = join(root, 'settings.json')
  const read = (f) => JSON.parse(readFileSync(f, 'utf8'))
  function write(f, data) {
    mkdirSync(root, { recursive: true, mode: 0o700 })
    const temp = join(root, uid() + '.tmp')
    writeFileSync(temp, JSON.stringify(data), { flag: 'wx', mode: 0o600 })
    renameSync(temp, f)
  }
  const data = existsSync(meta) ? read(meta) : {}
  let settings = preferences(data.settings),
    id = data.id || 'project'
  const configure = (next, newId = id) => {
    const valid = preferences(next)
    write(meta, { settings: valid, id: newId })
    settings = valid
    id = newId
  }
  return {
    info: () => ({ projectId: id, settings }),
    exists: () => existsSync(filename(id)),
    load: () => openWorkspace(read(filename(id))),
    save: (p) => write(filename(id), p),
    settings: (patch) => configure({ ...settings, ...patch }),
    open(body) {
      const next = body.action === 'project_create' ? 'p-' + uid() : body.projectId
      let p
      if (body.action === 'project_create') {
        p = openWorkspace({ ...empty(), name: body.name?.trim() })
        write(filename(next), p)
      } else p = openWorkspace(read(filename(next)))
      configure(settings, next)
      return p
    },
    list() {
      if (!existsSync(root)) return []
      return readdirSync(root, { withFileTypes: true })
        .filter((e) => e.isFile() && /^(project|p-[0-9a-f-]{36})\.json$/.test(e.name))
        .map((e) => {
          const path = join(root, e.name),
            projectId = e.name.slice(0, -5)
          try {
            const p = read(path)
            return {
              projectId,
              name: p.name,
              modified: statSync(path).mtimeMs,
              timelines: p.timelines?.length || 1,
              assets: p.assets?.filter((a) => a.type !== 'scene').length || 0,
            }
          } catch {
            return { projectId, error: true, name: '无法读取工程' }
          }
        })
        .sort((a, b) => b.modified - a.modified)
    },
  }
}
