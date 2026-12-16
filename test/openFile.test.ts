import { mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { request } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { handleFile } from '../server/api.ts'
import { OpenFile } from '../server/openFile.ts'
import type { FileUpdate } from '../src/ui/fileUpdate.ts'

let dir: string
let path: string
let file: OpenFile
let seen: FileUpdate[]

const texts = () => seen.map((u) => ('text' in u ? u.text : '<error>'))
const next = (text: string) => vi.waitFor(() => expect(texts().at(-1)).toBe(text), 3000)
const version = () => (seen.at(-1) as { version: number }).version

async function open(content: string | Buffer) {
  await writeFile(path, content)
  file = new OpenFile(path)
  file.subscribe((update) => seen.push(update))
  await vi.waitFor(() => expect(seen).toHaveLength(1))
}

beforeEach(async () => {
  seen = []
  dir = await mkdtemp(join(tmpdir(), 'lean-editor-'))
  path = join(dir, 'A.lean')
})
afterEach(async () => {
  file.close()
  await rm(dir, { recursive: true })
})

test('reports the text, later edits, deletion, and replacement by another file', async () => {
  await open('one')
  await writeFile(path, 'two')
  await next('two')
  await rm(path)
  await next('<error>')
  await writeFile(join(dir, 'temp'), 'three')
  await rename(join(dir, 'temp'), path)
  await next('three')
  expect(texts()).toEqual(['one', 'two', '<error>', 'three'])
})

test('saves exactly the text it is given, and reports that once', async () => {
  await open('﻿one\r\n')
  expect(await file.save({ version: version(), text: '﻿ℝ\r\ntwo\n' })).toEqual({ saved: version() })
  expect(await readFile(path, 'utf8')).toBe('﻿ℝ\r\ntwo\n')
  await new Promise((resolve) => setTimeout(resolve, 200))
  expect(texts()).toEqual(['﻿one\r\n', '﻿ℝ\r\ntwo\n'])
})

test("doesn't save over a change it was not told about, even a very recent one", async () => {
  await open('one')
  const old = version()
  await writeFile(path, 'theirs')
  expect(await file.save({ version: old, text: 'mine' })).toEqual({ conflict: { version: version(), text: 'theirs' } })
  expect(await readFile(path, 'utf8')).toBe('theirs')
})

test("doesn't recreate a deleted file, or touch one that isn't text", async () => {
  await open('one')
  const old = version()
  await rm(path)
  expect(await file.save({ version: old, text: 'mine' })).toHaveProperty('error')
  file.close()
  seen = []
  const bytes = Buffer.from([0x61, 0xff, 0x62])
  await open(bytes)
  expect(seen[0]).toMatchObject({ error: "it isn't UTF-8 text" })
  expect(await file.save({ version: old, text: 'mine' })).toHaveProperty('error')
  expect(await readFile(path)).toEqual(bytes)
})

test('only answers requests from its own page', async () => {
  await open('one')
  const server = createServer((req, res) => void handleFile(req, res, file))
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address() as AddressInfo
  const post = (headers: Record<string, string>) =>
    new Promise<number>((resolve, reject) => {
      const req = request({ port, host: '127.0.0.1', method: 'POST', headers }, (res) => {
        res.resume()
        resolve(res.statusCode!)
      })
      req.on('error', reject)
      req.end(JSON.stringify({ version: version(), text: 'two' }))
    })
  const own = `127.0.0.1:${port}`
  try {
    expect(await post({ host: own, origin: 'http://evil.example' })).toBe(403)
    expect(await post({ host: own })).toBe(403)
    expect(await post({ host: `evil.example:${port}`, origin: `http://evil.example:${port}` })).toBe(403)
    expect(await readFile(path, 'utf8')).toBe('one')
    expect(await post({ host: own, origin: `http://${own}` })).toBe(200)
    expect(await readFile(path, 'utf8')).toBe('two')
  } finally {
    server.close()
  }
})
