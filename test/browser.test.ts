/** Types into the real page, in Edge, and checks what ends up in the file. Uses temporary files only. */
import { spawn, type ChildProcess } from 'node:child_process'
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium, type Browser, type Page } from 'playwright-core'
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest'

const START = `import Mathlib

example {x y : ℝ} (h : x = 2) : x = 1 := by
  calc
    x = y := by ring
    _ = 2 * x := by ring

example {a b : ℝ} : a = b := by
  simp
`

let dir: string
let path: string
let server: ChildProcess
let url: string
let browser: Browser
let page: Page
const errors: string[] = []

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'lean-editor-'))
  path = join(dir, 'Test.lean')
  await writeFile(path, START)
  server = spawn(process.execPath, ['server/main.ts', path], { env: { ...process.env, PORT: '0' } })
  url = await new Promise((resolve, reject) => {
    let output = ''
    const read = (data: Buffer) => {
      output += data.toString()
      const found = /http:\S+/.exec(output)
      if (found) resolve(found[0])
    }
    server.stdout!.on('data', read)
    server.stderr!.on('data', read)
    server.on('exit', () => reject(new Error(`The server stopped: ${output}`)))
  })
  browser = await chromium.launch({ channel: 'msedge' })
}, 60_000)

afterAll(async () => {
  await browser?.close()
  server?.kill()
  await rm(dir, { recursive: true, force: true })
})

async function open(text: string) {
  await writeFile(path, text)
  page = await (await browser.newContext()).newPage()
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(url)
  await page.waitForSelector('.maths')
  await status('Saved')
}
beforeEach(() => void (errors.length = 0))
afterEach(async () => {
  await page.context().close()
  expect(errors).toEqual([])
})

const file = () => readFile(path, 'utf8')
const fileIs = (text: string) => vi.waitFor(async () => expect(await file()).toBe(text), 3000)
const status = (text: string) => vi.waitFor(async () => expect(await page.locator('#status').innerText()).toBe(text), 5000)
const pause = (ms: number) => page.waitForTimeout(ms)
const press = (key: string) => page.keyboard.press(key)
async function type(text: string) {
  for (const c of text) {
    if (c === '\n') await press('Enter')
    else await page.keyboard.type(c)
    await pause(10)
  }
}
async function openMaths(index: number) {
  await page.locator('.maths').nth(index).click()
  await page.waitForSelector('math-field')
  await pause(100)
}
async function goToEnd() {
  await page.locator('.cm-line').first().click()
  await press('Control+End')
}

test('a proof typed straight through is saved', { timeout: 30_000 }, async () => {
  await open(START)
  await goToEnd()
  await type('\nexample {x : \\R} (h : 3x = 6) : x^2/4>=1 := by\n  calc\n  x^2/4 = (3x)^2/36 := by ring\n_ = 1 := by rw [h]')
  await fileIs(`${START}
example {x : ℝ} (h : 3 * x = 6) : x ^ 2 / 4 ≥ 1 := by
  calc
    x ^ 2 / 4 = (3 * x) ^ 2 / 36 := by ring
    _ = 1 := by rw [h]`)
  await status('Saved')
})

test('a block comment is closed as it is typed', { timeout: 30_000 }, async () => {
  await open(START)
  await goToEnd()
  await type('\n/--\nShow a^2=0.')
  await fileIs(`${START}\n/--\nShow a^2=0.\n-/`)
  await press('ArrowDown')
  await type('\nexample {a : \\R} : a=1')
  await press('Enter')
  await fileIs(`${START}\n/--\nShow a^2=0.\n-/\nexample {a : ℝ} : a = 1`)
})

test('looking without changing anything never writes, and line endings are kept', { timeout: 30_000 }, async () => {
  const mixed = START.replace(/\n/g, '\r\n').replace('\r\n  calc', '\n  calc')
  await open(mixed)
  const { mtimeMs } = await stat(path)
  for (const key of ['Enter', 'Escape', 'ArrowDown']) {
    await openMaths(1)
    await press(key)
  }
  await press('Escape')
  await pause(600)
  expect((await stat(path)).mtimeMs).toBe(mtimeMs)
  await openMaths(1)
  await press('End')
  await type('+y')
  await press('Enter')
  await fileIs(mixed.replace(': x = 1 :=', ': x = 1 + y :='))
})

test('unfinished maths is saved if it has some Lean, and kept in the page if not', { timeout: 30_000 }, async () => {
  await open(START)
  await openMaths(1)
  await press('End')
  await type('+')
  await press('Enter')
  await fileIs(START.replace(': x = 1 :=', ': x = 1 + :='))
  await openMaths(1)
  await press('End')
  await type('1/')
  await press('Enter')
  await pause(600)
  expect(await file()).toBe(START.replace(': x = 1 :=', ': x = 1 + :='))
  expect(await page.locator('.unfinished').count()).toBe(1)
})

test('changes from elsewhere come in, and undoing one is saved', { timeout: 30_000 }, async () => {
  await open(START)
  const changed = START.replace('simp', 'norm_num')
  await writeFile(path, changed)
  await vi.waitFor(async () => expect(await page.locator('.cm-content').innerText()).toContain('norm_num'), 3000)
  await pause(500)
  expect(await file()).toBe(changed)
  await goToEnd()
  await press('Control+z')
  await fileIs(START)
  await press('Control+y')
  await fileIs(changed)
})

test.each(['#take-file', '#keep-mine'])('a change on both sides at once: %s', { timeout: 30_000 }, async (choice) => {
  await open(START)
  // The field holds an edit that hasn't been put in the text yet, and the same maths changes in the file.
  await openMaths(1)
  await press('End')
  await type('+y')
  const theirs = START.replace(': x = 1 :=', ': x = 5 :=')
  await writeFile(path, theirs)
  await page.waitForSelector('#conflict:not([hidden])')
  await pause(600)
  expect(await file()).toBe(theirs)
  await page.locator(choice).click()
  await status('Saved')
  const expected = choice === '#take-file' ? theirs : START.replace(': x = 1 :=', ': x = 1 + y :=')
  await fileIs(expected)
  expect(await page.locator('#conflict').isVisible()).toBe(false)
})

test("the examples aren't saved, and switching files loses nothing", { timeout: 30_000 }, async () => {
  await open(START)
  await openMaths(1)
  await press('End')
  await type('+y')
  await page.locator('#files button').nth(1).click()
  const edited = START.replace(': x = 1 :=', ': x = 1 + y :=')
  await fileIs(edited)
  await status("Example: changes aren't saved")
  await goToEnd()
  await type('-- test')
  await pause(600)
  expect(await file()).toBe(edited)
  // A change that comes in while the file isn't being shown.
  await writeFile(path, edited.replace('simp', 'norm_num'))
  await pause(300)
  await page.locator('#files button').nth(0).click()
  await vi.waitFor(async () => expect(await page.locator('.cm-content').innerText()).toContain('norm_num'), 3000)
  await pause(500)
  expect(await file()).toBe(edited.replace('simp', 'norm_num'))
})

test('maths still being typed is saved when the page is closed', { timeout: 30_000 }, async () => {
  await open(START)
  await openMaths(1)
  await press('End')
  await type('+y')
  // Closing the only tab of a Playwright context also cancels its requests, which a real browser doesn't do.
  await page.context().newPage()
  await page.close({ runBeforeUnload: true })
  await fileIs(START.replace(': x = 1 :=', ': x = 1 + y :='))
})
