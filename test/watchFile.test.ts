import { mkdtemp, rename, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { watchFile } from '../server/watchFile.ts'

let dir: string
let stop: () => void
const seen: string[] = []

beforeEach(async () => {
  seen.length = 0
  dir = await mkdtemp(join(tmpdir(), 'lean-editor-'))
})
afterEach(async () => {
  stop()
  await rm(dir, { recursive: true })
})

test('reports the text, later edits, deletion, and replacement by another file', async () => {
  const path = join(dir, 'A.lean')
  const next = (text: string) => vi.waitFor(() => expect(seen.at(-1)).toBe(text), 3000)
  await writeFile(path, 'one')
  stop = watchFile(path, (text) => seen.push(text), () => seen.push('<error>'))
  await next('one')
  await writeFile(path, 'two')
  await next('two')
  await rm(path)
  await next('<error>')
  await writeFile(join(dir, 'temp'), 'three')
  await rename(join(dir, 'temp'), path)
  await next('three')
  expect(seen).toEqual(['one', 'two', '<error>', 'three'])
})
