import { desktopFiles as files } from '../files.js'
import { mkdirSync, copyFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { join, resolve } from 'node:path'
const root = fileURLToPath(new URL('../', import.meta.url))
process.chdir(root)
const dest = resolve(process.env.DEST || 'output/installers'),
  notice = resolve(process.env.NODE_NOTICE || 'NODE-LICENSE')
if (!existsSync(notice)) throw Error('Set NODE_NOTICE to the Node distribution license')
const exec = (cmd, ...args) => execFileSync(cmd, args, { stdio: 'inherit' })
mkdirSync(dest, { recursive: true })
const targets = process.argv.slice(2)
if (targets.includes('mac')) {
  const bundle = join(dest, 'LumaSplice.app'),
    bin = join(bundle, 'Contents/MacOS'),
    res = join(bundle, 'Contents/Resources')
  if (existsSync(bundle)) {
    const expected = new Set([
      'Contents',
      'Contents/Info.plist',
      'Contents/MacOS',
      'Contents/MacOS/node',
      'Contents/MacOS/LumaSplice',
      'Contents/Resources',
      'Contents/Resources/web',
      'Contents/_CodeSignature',
      'Contents/_CodeSignature/CodeResources',
      ...[...files, 'launch.js', 'NODE-LICENSE'].map((name) => 'Contents/Resources/' + name),
    ])
    for (const entry of readdirSync(bundle, { recursive: true, withFileTypes: true })) {
      const name = join(entry.parentPath, entry.name).slice(bundle.length + 1)
      if (entry.isSymbolicLink() || !expected.has(name))
        throw Error('Use a clean DEST. Unexpected file: ' + name)
    }
  }
  mkdirSync(bin, { recursive: true })
  mkdirSync(join(res, 'web'), { recursive: true })
  for (const file of files) copyFileSync(file, join(res, file))
  copyFileSync('desktop/launch.js', join(res, 'launch.js'))
  copyFileSync(notice, join(res, 'NODE-LICENSE'))
  copyFileSync('desktop/Info.plist', join(bundle, 'Contents/Info.plist'))
  const node = join(bin, 'node')
  if (execFileSync('lipo', ['-archs', process.execPath], { encoding: 'utf8' }).trim() === 'arm64')
    copyFileSync(process.execPath, node)
  else exec('lipo', process.execPath, '-thin', 'arm64', '-output', node)
  exec(
    'clang',
    '-arch',
    'arm64',
    '-mmacosx-version-min=14',
    '-fobjc-arc',
    '-O2',
    '-framework',
    'Cocoa',
    '-framework',
    'WebKit',
    'desktop/Mac.m',
    '-o',
    join(bin, 'LumaSplice'),
  )
  exec('codesign', '--force', '--sign', '-', node)
  exec('codesign', '--force', '--sign', '-', bundle)
  exec('codesign', '--verify', '--deep', '--strict', bundle)
  exec(
    'pkgbuild',
    '--component',
    bundle,
    '--install-location',
    '/Applications',
    '--identifier',
    'org.lumasplice.editor',
    '--version',
    '0.4.0',
    join(dest, 'LumaSplice-0.4-Mac-arm64.pkg'),
  )
}
if (targets.includes('win')) {
  const nsis = process.env.MAKENSIS || 'makensis',
    node = resolve(process.env.NODE_WIN || 'node.exe')
  const include = []
  for (const dir of ['', 'web']) {
    include.push('SetOutPath "$INSTDIR' + (dir ? '\\' + dir : '') + '"')
    for (const file of files) {
      if (file.split('/').slice(0, -1).join('/') === dir) include.push('File "${ROOT}/' + file + '"')
    }
  }
  writeFileSync(join(dest, 'included.nsh'), include.join('\n'))
  writeFileSync(
    join(dest, 'installed.nsh'),
    [...files, 'node.exe', 'LumaSplice.exe', 'NODE-LICENSE', 'launch.js']
      .map((f) => 'Delete "$INSTDIR\\' + f.replaceAll('/', '\\') + '"')
      .join('\n'),
  )
  for (const script of ['launcher', 'installer'])
    exec(
      nsis,
      '-V2',
      '-DDEST=' + dest,
      '-DROOT=' + root.slice(0, -1),
      '-DNODE_WIN=' + node,
      '-DNOTICE=' + notice,
      'desktop/' + script + '.nsi',
    )
}
