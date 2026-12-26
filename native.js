import { spawn, execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { mkdtemp, writeFile, unlink, rmdir, stat } from 'node:fs/promises'
import { createReadStream } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { plan } from './web/output.js'
const exec = promisify(execFile)
const ff = process.env.LUMA_FFMPEG || 'ffmpeg'
const jobs = new Map()
const base = ['-hide_banner', '-loglevel', 'error', '-nostdin', '-n']
export function encoderArgs(q, audio, out) {
  const profile = { fast: '0', high: '2', best: '3' }[q.quality]
  const enc =
    q.codec === 'prores'
      ? ['-c:v', 'prores_ks', '-profile:v', profile, '-pix_fmt', 'yuv422p10le', '-c:a', 'pcm_s16le']
      : [
          '-c:v',
          q.codec === 'hevc' ? 'libx265' : 'libx264',
          ...(q.codec === 'hevc' ? ['-tag:v', 'hvc1'] : []),
          '-pix_fmt',
          'yuv420p',
          '-b:v',
          q.mbps + 'M',
          '-preset',
          { fast: 'veryfast', high: 'medium', best: 'slow' }[q.quality],
          '-c:a',
          'aac',
          '-b:a',
          '320k',
          '-movflags',
          '+faststart',
        ]
  return [
    ...base,
    '-f',
    'rawvideo',
    '-pix_fmt',
    'rgba',
    '-s:v',
    q.width + 'x' + q.height,
    '-framerate',
    String(q.fps),
    '-i',
    'pipe:0',
    '-f',
    'wav',
    '-i',
    audio,
    '-map',
    '0:v:0',
    '-map',
    '1:a:0',
    ...enc,
    '-t',
    String(q.to - q.from),
    out,
  ]
}
export function inputArgs(options) {
  const { start = 0, duration, reverse = false, flow = 0 } = options
  if (
    !Number.isFinite(start) ||
    start < 0 ||
    start > 86400 ||
    typeof reverse !== 'boolean' ||
    !Number.isInteger(flow) ||
    flow < 0 ||
    flow > 120 ||
    (duration !== undefined && (!Number.isFinite(duration) || duration <= 0 || duration > 86400))
  )
    throw Error('解码参数无效')
  if (reverse && (!duration || duration > 30)) throw Error('倒放一次最多 30 秒，请先分割镜头')
  const vf = ['scale=trunc(iw/2)*2:trunc(ih/2)*2', 'setsar=1']
  if (reverse) vf.push('reverse', 'setpts=PTS-STARTPTS')
  if (flow)
    vf.push(
      'tpad=stop_mode=clone:stop_duration=0.2',
      'minterpolate=fps=' + flow + ':mi_mode=mci:mc_mode=aobmc:vsbmc=1',
    )
  return [
    ...base,
    '-protocol_whitelist',
    'cache,pipe',
    '-format_whitelist',
    'mov,mp4,m4a,3gp,3g2,mj2,matroska,webm,avi,mpegts,mxf,hevc,h264',
    '-read_ahead_limit',
    '-1',
    ...(start ? ['-ss', String(start)] : []),
    ...(duration ? ['-t', String(duration)] : []),
    '-i',
    'cache:pipe:0',
    '-map',
    '0:v:0',
    '-map',
    '0:a:0?',
    '-vf',
    vf.join(','),
    ...(reverse ? ['-af', 'areverse'] : []),
    '-c:v',
    'libx264',
    '-crf',
    '15',
    '-preset',
    'veryfast',
    '-pix_fmt',
    'yuv420p',
    '-c:a',
    'aac',
    '-b:a',
    '256k',
    ...(duration ? ['-t', String(duration)] : []),
    '-f',
    'mp4',
    '-movflags',
    'frag_keyframe+empty_moov+default_base_moof',
    'pipe:1',
  ]
}
async function read(req, max) {
  let size = 0
  const chunks = []
  for await (const chunk of req) {
    size += chunk.length
    if (size > max) throw Error('输入超限')
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}
function run(args) {
  const child = spawn(ff, args, { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true })
  let errors = ''
  child.stdin.on('error', () => {})
  child.stderr.on('data', (s) => (errors = (errors + s).slice(-700)))
  const done = new Promise((resolve) => {
    child.on('error', () => resolve('请先安装 FFmpeg 并加入 PATH'))
    child.on('close', (code) => resolve(code === 0 ? '' : errors || 'FFmpeg 处理失败'))
  })
  return { child, done }
}
async function convert(req, res, u) {
  const args = inputArgs(JSON.parse(u.searchParams.get('settings') || '{}'))
  const { child, done } = run(args)
  res.on('close', () => {
    if (child.exitCode === null) child.kill()
  })
  req.pipe(child.stdin)
  res.setHeader('Content-Type', 'video/mp4')
  child.stdout.pipe(res, { end: false })
  const error = await done
  if (error) {
    if (res.headersSent) return res.destroy()
    throw Error(error)
  }
  res.end()
}
async function dispose(j) {
  if (!jobs.delete(j.id)) return
  clearTimeout(j.timer)
  if (j.child?.exitCode === null) j.child.kill()
  await j.done
  for (const file of [j.audio, j.out]) await unlink(file).catch(() => {})
  await rmdir(j.dir).catch(() => {})
}
function touch(j) {
  clearTimeout(j.timer)
  j.timer = setTimeout(() => dispose(j), 300000)
  j.timer.unref()
}
export async function nativeRequest(req, res, json, rev, project) {
  const u = new URL(req.url, 'http://localhost')
  const op = u.pathname.slice('/api/native/'.length)
  if (op === 'status') {
    try {
      const opts = { timeout: 6000, windowsHide: true }
      const [enc, filters] = await Promise.all(
        ['-encoders', '-filters'].map((arg) => exec(ff, ['-hide_banner', arg], opts)),
      )
      return json({
        available: true,
        encoders: ['libx264', 'libx265', 'prores_ks', 'aac'].filter((s) => enc.stdout.includes(s)),
        motion: filters.stdout.includes('minterpolate'),
      })
    } catch {
      return json({ available: false })
    }
  }
  if (req.method !== 'POST') throw Error('仅支持 POST')
  if (op === 'decode') return convert(req, res, u)
  if (op === 'begin') {
    if (jobs.size >= 2) throw Error('已有导出任务，请先结束或取消')
    const options = JSON.parse(u.searchParams.get('settings'))
    if (rev !== options.rev) throw Error('工程已改变')
    const q = plan(project, options)
    if (q.kind !== 'video') throw Error('请选择视频')
    const wave = await read(req, 512 * 1024 * 1024)
    if (
      wave.toString('ascii', 0, 4) !== 'RIFF' ||
      wave.toString('ascii', 8, 12) !== 'WAVE' ||
      Math.abs(wave.length - 44 - Math.round((q.to - q.from) * 48000) * 4) > 4
    )
      throw Error('混音长度错误')
    const dir = await mkdtemp(join(tmpdir(), 'lumasplice-encode-'))
    const audio = join(dir, 'mix.wav'),
      out = join(dir, 'final.' + q.extension)
    try {
      await writeFile(audio, wave, { flag: 'wx', mode: 0o600 })
    } catch (e) {
      await unlink(audio).catch(() => {})
      await rmdir(dir).catch(() => {})
      throw e
    }
    const j = {
      id: crypto.randomUUID(),
      audio,
      out,
      dir,
      q,
      count: 0,
      ...run(encoderArgs(q, audio, out)),
    }
    jobs.set(j.id, j)
    touch(j)
    return json({ id: j.id })
  }
  const j = jobs.get(u.searchParams.get('id'))
  if (!j) throw Error('导出任务已失效')
  if (op === 'cancel') {
    await dispose(j)
    return json({ ok: true })
  }
  if (j.busy) throw Error('请按顺序提交帧')
  j.busy = true
  touch(j)
  try {
    if (op === 'frame') {
      const bytes = j.q.width * j.q.height * 4
      const data = await read(req, bytes)
      if (
        data.length !== bytes ||
        String(j.count) !== u.searchParams.get('index') ||
        j.count >= j.q.frames
      )
        throw Error('帧大小或顺序错误')
      const error = await Promise.race([
        j.done,
        new Promise((resolve) => j.child.stdin.write(data, (e) => resolve(e?.message || ''))),
      ])
      if (error) throw Error(error)
      return json({ count: ++j.count })
    }
    if (op !== 'finish' || j.count !== j.q.frames) throw Error('离线合成帧数不完整')
    j.child.stdin.end()
    const error = await j.done
    if (error) throw Error(error)
    const size = (await stat(j.out)).size
    if (res.destroyed) {
      await dispose(j)
      return
    }
    res.writeHead(200, {
      'Content-Type': j.q.extension === 'mov' ? 'video/quicktime' : 'video/mp4',
      'Content-Length': size,
    })
    const stream = createReadStream(j.out)
    res.on('close', () => {
      stream.destroy()
      dispose(j)
    })
    stream.on('error', () => res.destroy())
    stream.pipe(res)
  } catch (e) {
    await dispose(j)
    throw e
  } finally {
    if (op !== 'finish') j.busy = false
  }
}
