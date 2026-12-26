// Desktop packages include their own Node runtime, keeping data outside the install directory.
import { homedir } from 'node:os'
import { join } from 'node:path'
import { existsSync } from 'node:fs'
import { spawn } from 'node:child_process'
const win = process.platform === 'win32'
const root = join(
  win ? process.env.LOCALAPPDATA : join(homedir(), 'Library', 'Application Support'),
  'LumaSplice',
  'data',
)
process.env.LUMA_HOME ??= join(root, 'projects')
process.env.LUMA_MODEL_DIR ??= join(root, 'models')
process.env.LUMA_PORT ??= '4389'
const url = 'http://127.0.0.1:' + Number(process.env.LUMA_PORT)
if (process.argv.includes('--mcp')) await import('./mcp.js')
else {
  const active = async () => {
    try {
      const r = await fetch(url + '/api/status', {
        headers: { 'X-Luma': '1' },
        signal: AbortSignal.timeout(1200),
      })
      return (await r.json()).desk === true
    } catch {
      return false
    }
  }
  const old = await active()
  if (!old) {
    process.env.LUMA_DESKTOP = '1'
    await import('./server.js')
    for (let i = 0; i < 40 && !(await active()); i++) await new Promise((ok) => setTimeout(ok, 150))
  }
  if (win) {
    const dirs = [
      process.env['ProgramFiles(x86)'],
      process.env.ProgramFiles,
      process.env.LOCALAPPDATA,
    ].filter(Boolean)
    const exe = ['Microsoft/Edge/Application/msedge.exe', 'Google/Chrome/Application/chrome.exe']
      .flatMap((app) => dirs.map((d) => join(d, app)))
      .find((f) => existsSync(f))
    const child = exe
      ? spawn(exe, ['--app=' + url], { detached: true, stdio: 'ignore' })
      : spawn('rundll32.exe', ['url.dll,FileProtocolHandler', url], { detached: true, stdio: 'ignore' })
    child.unref()
  }
}
