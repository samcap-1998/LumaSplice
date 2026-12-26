import test from 'node:test'
import assert from 'node:assert/strict'
import { lstatSync, readFileSync } from 'node:fs'
import { posix } from 'node:path'
import { execFileSync } from 'node:child_process'
import { desktopFiles, webFiles } from '../files.js'

test('desktop payload contains the local modules, static entry points and notices', () => {
  const files = new Set(desktopFiles)
  assert.equal(files.size, desktopFiles.length)
  for (const name of ['LICENSE', 'THIRD_PARTY.md', 'models.json', 'package.json', 'mcp.js', 'server.js'])
    assert(files.has(name), name)
  for (const file of desktopFiles) {
    assert.match(file, /^(?:web\/)?[\w.-]+$/)
    assert(lstatSync(file).isFile(), file)
    if (!file.endsWith('.js')) continue
    const source = readFileSync(file, 'utf8')
    for (const [, ref] of source.matchAll(/(?:from\s+|import\s*\(?\s*)['"](\.[^'"]+)['"]/g)) {
      const path = posix.join(posix.dirname(file), ref)
      assert(files.has(path), file + ' imports ' + path)
    }
  }
  for (const [, ref] of readFileSync('web/index.html', 'utf8').matchAll(/(?:src|href)="\/?([\w.-]+)"/g))
    assert(webFiles.includes(ref), ref)
})

test('MCP tool list and public documentation agree', () => {
  const input = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }) + '\n'
  const reply = execFileSync(process.execPath, ['mcp.js'], { input, encoding: 'utf8', timeout: 5000 })
  const tools = JSON.parse(reply)
    .result.tools.map((tool) => tool.name)
    .sort()
  const guide = readFileSync('GUIDE.md', 'utf8')
  const names = guide
    .split('\n')
    .filter((row) => row.startsWith('| `'))
    .flatMap((row) => [...row.split('|')[1].matchAll(/`(\w+)`/g)].map((m) => m[1]))
  assert.deepEqual(names.sort(), tools)
  assert(readFileSync('README.md', 'utf8').includes(tools.length + ' MCP tools'))
})
