// Only the release manifest determines the network origin, file name, byte limit and digest.
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile, rename, stat } from 'node:fs/promises'
import { readFileSync } from 'node:fs'
import { dirname, join, extname } from 'node:path'
const manifest = JSON.parse(readFileSync(new URL('./models.json', import.meta.url)))
const root = process.env.LUMA_MODEL_DIR || new URL('./.local/models/', import.meta.url)
import { fileURLToPath } from 'node:url'
const dir = typeof root === 'string' ? root : fileURLToPath(root)
const pending = new Map()
function valid(data, desc) {
  return (
    data.byteLength === desc.bytes && createHash('sha256').update(data).digest('hex') === desc.sha256
  )
}
function entry(group, name) {
  if (!Object.hasOwn(manifest, group) || !Object.hasOwn(manifest[group], name))
    throw Error('未知模型文件')
  return manifest[group][name]
}
export async function inventory() {
  const result = {}
  for (const [group, files] of Object.entries(manifest)) {
    let bytes = 0,
      cached = 0
    for (const [name, desc] of Object.entries(files)) {
      bytes += desc.bytes
      const s = await stat(join(dir, group, name)).catch(() => null)
      if (s?.isFile() && s.size === desc.bytes) cached += s.size
    }
    result[group] = { bytes, cached, ready: cached === bytes, loading: pending.has(group) }
  }
  return result
}
async function install(group) {
  for (const [name, desc] of Object.entries(manifest[group])) {
    const path = join(dir, group, name)
    const prev = await readFile(path).catch(() => null)
    if (prev && valid(prev, desc)) continue
    const response = await fetch(desc.url, { signal: AbortSignal.timeout(180000) })
    if (!response.ok) throw Error('下载失败 ' + response.status + ' · ' + name)
    let size = 0
    const chunks = []
    for await (const chunk of response.body) {
      size += chunk.length
      if (size > desc.bytes) throw Error('文件大小不符 · ' + name)
      chunks.push(chunk)
    }
    const data = Buffer.concat(chunks)
    if (!valid(data, desc)) throw Error('文件校验失败 · ' + name)
    await mkdir(dirname(path), { recursive: true, mode: 0o700 })
    const temp = path + '.part'
    await writeFile(temp, data, { mode: 0o600 })
    await rename(temp, path)
  }
}
export async function ensure(group) {
  if (!Object.hasOwn(manifest, group)) throw Error('未知模型')
  if (!pending.has(group))
    pending.set(
      group,
      install(group).finally(() => pending.delete(group)),
    )
  await pending.get(group)
}
export async function serveModel(req, res) {
  const [, , group, ...parts] = req.url.split('/')
  const name = parts.join('/')
  const desc = entry(group, name)
  const data = await readFile(join(dir, group, name))
  if (!valid(data, desc)) throw Error('模型损坏，请重新载入')
  const type =
    {
      '.js': 'text/javascript',
      '.mjs': 'text/javascript',
      '.wasm': 'application/wasm',
      '.json': 'application/json',
    }[extname(name)] || 'application/octet-stream'
  res.writeHead(200, { 'Content-Type': type, 'Content-Length': data.length })
  res.end(data)
}
