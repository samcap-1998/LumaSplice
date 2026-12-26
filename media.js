// An explicit, flat media directory is the only disk namespace exposed to clients.
import { readdirSync, lstatSync, createReadStream, realpathSync } from 'node:fs'
import { extname, join, basename } from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { createHash } from 'node:crypto'
const probe = promisify(execFile)
const root = process.env.LUMA_MEDIA_DIR ? realpathSync(process.env.LUMA_MEDIA_DIR) : null
const formats = {
  '.mp4': 'video/mp4',
  '.mov': 'video/quicktime',
  '.webm': 'video/webm',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.flac': 'audio/flac',
  '.png': 'image/png',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
}
function info(name) {
  if (
    !root ||
    typeof name !== 'string' ||
    name !== basename(name) ||
    name.startsWith('.') ||
    name.includes('\\') ||
    name.includes(':')
  )
    throw Error('未授权的素材路径')
  const mime = formats[extname(name).toLowerCase()]
  if (!mime) throw Error('不支持此格式')
  const path = join(root, name)
  const stat = lstatSync(path)
  if (!stat.isFile()) throw Error('仅允许普通文件')
  const size = stat.size
  const id =
    'disk_' +
    createHash('sha256')
      .update(JSON.stringify([name, size, stat.mtimeMs]))
      .digest('hex')
      .slice(0, 32)
  return { id, name, size, type: mime.split('/')[0], mime, path }
}
export function list() {
  return root
    ? readdirSync(root, { withFileTypes: true })
        .filter(
          (e) =>
            e.isFile() &&
            !e.name.startsWith('.') &&
            !/[:\\]/.test(e.name) &&
            formats[extname(e.name).toLowerCase()],
        )
        .slice(0, 1000)
        .map((e) => {
          const { id, name, type, size } = info(e.name)
          return { id, name, type, size }
        })
    : []
}
export async function inspect(name) {
  const { id, type, size, path } = info(name)
  let duration = 0
  if (type !== 'image') {
    try {
      const { stdout } = await probe(
        'ffprobe',
        [
          '-v',
          'error',
          '-protocol_whitelist',
          'file',
          '-format_whitelist',
          'mov,mp4,m4a,3gp,3g2,mj2,matroska,webm,mp3,wav,ogg,flac',
          '-show_entries',
          'format=duration',
          '-of',
          'csv=p=0',
          path,
        ],
        { timeout: 12000 },
      )
      duration = Number(stdout.trim())
      if (!Number.isFinite(duration) || duration <= 0) throw Error()
    } catch {
      throw Error('请检查 ffprobe 和文件格式，或在页面手动导入')
    }
  }
  return { id, name, type, size, duration }
}
export function serve(req, res, project) {
  const id = req.url.slice('/source/'.length)
  const a = project.assets.find((x) => x.id === id)
  if (!a || !id.startsWith('disk_') || !['HEAD', 'GET'].includes(req.method)) throw Error('素材未登记')
  const file = info(a.name)
  if (file.id !== a.id || file.size !== a.size || file.type !== a.type) throw Error('素材已变更')
  const size = file.size,
    range = req.headers.range
  const match = range && /^bytes=(\d*)-(\d*)$/.exec(range)
  const start = match ? (match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]))) : 0
  const end = match && match[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1
  if (start > end || (range && !match)) {
    res.writeHead(416, { 'Content-Range': 'bytes */' + size })
    res.end()
    return
  }
  res.writeHead(range ? 206 : 200, {
    'Accept-Ranges': 'bytes',
    'Content-Length': end - start + 1,
    'Content-Type': file.mime,
    ...(range ? { 'Content-Range': 'bytes ' + start + '-' + end + '/' + size } : {}),
  })
  if (req.method === 'HEAD') {
    res.end()
    return
  }
  const stream = createReadStream(file.path, { start, end })
  stream.on('error', () => res.destroy())
  res.on('close', () => stream.destroy())
  stream.pipe(res)
}
