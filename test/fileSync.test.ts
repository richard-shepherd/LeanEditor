import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { FileSync, SAVE_DELAY_MS } from '../src/editor/fileSync.ts'
import type { SaveRequest, SaveResult } from '../src/ui/fileUpdate.ts'

let text: string
let status: string
let saves: SaveRequest[]
let answer: (request: SaveRequest) => Promise<SaveResult>
let sync: FileSync

const edit = (newText: string) => {
  text = newText
  sync.edited()
}
const wait = (ms = SAVE_DELAY_MS) => vi.advanceTimersByTimeAsync(ms)

function start(disk: string) {
  text = disk.replaceAll('\r\n', '\n')
  sync = new FileSync(
    { version: 1, text: disk },
    {
      getText: () => text,
      setText: (newText) => {
        text = newText
        sync.edited()
      },
      beforeReload: () => {},
      save: (request) => {
        saves.push(request)
        return answer(request)
      },
      show: (s) => (status = s.kind),
    },
  )
}

beforeEach(() => {
  vi.useFakeTimers()
  saves = []
  answer = async ({ version }) => ({ saved: version + 1 })
  start('a\r\n')
})
afterEach(() => void vi.useRealTimers())

test('saves once, shortly after the last edit, with the original line endings', async () => {
  edit('ab\n')
  await wait(SAVE_DELAY_MS - 1)
  edit('abc\n')
  await wait(SAVE_DELAY_MS - 1)
  expect([saves, status]).toEqual([[], 'unsaved'])
  await wait(1)
  expect([saves, status]).toEqual([[{ version: 1, text: 'abc\r\n' }], 'saved'])
  edit('d\n')
  await wait()
  expect(saves[1]).toEqual({ version: 2, text: 'd\r\n' })
})

test('never writes when nothing changed', async () => {
  sync.edited()
  edit('b\n')
  edit('a\n')
  await wait(5000)
  await sync.saveNow()
  expect([saves, status]).toEqual([[], 'saved'])
})

test('takes in changes to the file, without writing them back', async () => {
  sync.received({ version: 2, text: 'b\r\n' })
  await wait(5000)
  expect([text, saves, status]).toEqual(['b\n', [], 'saved'])
})

test('undoing a change that came from the file is saved', async () => {
  sync.received({ version: 2, text: 'b\r\n' })
  edit('a\n')
  await wait()
  expect(saves).toEqual([{ version: 2, text: 'a\r\n' }])
})

test('the file going back to what was saved before is a change like any other', async () => {
  edit('b\n')
  await wait()
  sync.received({ version: 3, text: 'c\r\n' })
  sync.received({ version: 4, text: 'b\r\n' })
  await wait(5000)
  expect([text, saves.length, status]).toEqual(['b\n', 1, 'saved'])
})

test('edits made during a save are saved after it', async () => {
  let finish!: (result: SaveResult) => void
  answer = () => new Promise((resolve) => (finish = resolve))
  edit('b\n')
  await wait()
  edit('c\n')
  await wait()
  sync.received({ version: 2, text: 'b\r\n' }) // the server reporting our own save
  expect(saves).toHaveLength(1)
  finish({ saved: 2 })
  await wait()
  expect(saves[1]).toEqual({ version: 2, text: 'c\r\n' })
  expect(text).toBe('c\n')
})

test.each(['file', 'editor'] as const)('a conflict stops saving until it is settled: %s', async (keep) => {
  edit('mine\n')
  sync.received({ version: 5, text: 'theirs\r\n' })
  edit('mine too\n')
  await wait(5000)
  await sync.saveNow()
  expect([text, saves, status]).toEqual(['mine too\n', [], 'conflict'])
  sync.resolve(keep)
  await wait(5000)
  expect(status).toBe('saved')
  expect(text).toBe(keep === 'file' ? 'theirs\n' : 'mine too\n')
  expect(saves).toEqual(keep === 'file' ? [] : [{ version: 5, text: 'mine too\r\n' }])
})

test('a conflict can be found by the server', async () => {
  answer = async () => ({ conflict: { version: 7, text: 'theirs' } })
  edit('mine\n')
  await wait()
  expect([text, status]).toEqual(['mine\n', 'conflict'])
  sync.received({ version: 8, text: 'mine' })
  expect(status).toBe('conflict')
  sync.received({ version: 9, text: 'mine\n' }) // both sides are now the same
  expect(status).toBe('saved')
})

test('a failed save is tried again, and a lost answer is not a conflict', async () => {
  answer = async () => {
    throw new Error('offline')
  }
  edit('b\n')
  await wait()
  expect(status).toBe('error')
  answer = async ({ version }) => ({ saved: version + 1 })
  await wait(2000)
  expect([saves.length, status]).toEqual([2, 'saved'])

  answer = async () => {
    throw new Error('lost')
  }
  edit('c\n')
  await wait()
  edit('cd\n')
  sync.received({ version: 9, text: 'c\r\n' })
  answer = async ({ version }) => ({ saved: version + 1 })
  await wait()
  expect([saves.at(-1), status]).toEqual([{ version: 9, text: 'cd\r\n' }, 'saved'])
})

test('saves a tidy copy, and leaves the editor alone', async () => {
  edit('a\nb \n  ')
  await wait()
  expect([saves, text, status]).toEqual([[{ version: 1, text: 'a\r\nb\r\n' }], 'a\nb \n  ', 'saved'])
  // Only the spacing is different, so there's nothing to save
  edit('a\nb\n\n')
  expect(status).toBe('saved')
  sync.received({ version: 3, text: 'A\r\nb\r\n' })
  await wait(5000)
  expect([saves.length, text, status]).toEqual([1, 'A\nb\n\n', 'saved'])
})

test('an untidy file is only tidied once it is edited', async () => {
  start('a  \n\n')
  sync.edited()
  sync.received({ version: 2, text: 'b  ' })
  await wait(5000)
  expect([saves, text, status]).toEqual([[], 'b  ', 'saved'])
  edit('c  ')
  await wait()
  expect([saves, text]).toEqual([[{ version: 2, text: 'c\n' }], 'c  '])
})
