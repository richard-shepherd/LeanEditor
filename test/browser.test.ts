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
    _ = 1 := by rw [h]
`)
  await status('Saved')
})

test('a block comment is closed as it is typed', { timeout: 30_000 }, async () => {
  await open(START)
  await goToEnd()
  await type('\n/--\nShow a^2=0.')
  await fileIs(`${START}\n/--\nShow a^2=0.\n-/\n`)
  await press('ArrowDown')
  await type('\nexample {a : \\R} : a=1')
  await press('Enter')
  await fileIs(`${START}\n/--\nShow a^2=0.\n-/\nexample {a : ℝ} : a = 1\n`)
})

test('maths in comments', { timeout: 40_000 }, async () => {
  const before = '/-- For a,b: a^2+3ab=0. -/\nexample {a b : ℝ} : a = b := by\n  nlinarith\n'
  await open(before)
  // Entering it, with punctuation typed straight after
  await page.locator('.cm-line').first().click()
  await press('Home')
  for (let i = 0; i < 4; i++) await press('ArrowRight')
  await press('Control+m')
  await press('Control+m')
  await type('a^2/2, so ')
  const entered = before.replace('/-- ', '/-- `a ^ 2 / 2`, so ')
  await fileIs(entered)
  await vi.waitFor(async () => expect(await page.locator('.maths').count()).toBe(2))
  // Converting what's there
  await press('End')
  for (let i = 0; i < 4; i++) await press('ArrowLeft')
  for (let i = 0; i < 9; i++) await press('Shift+ArrowLeft')
  await press('Control+m')
  await pause(150)
  await press('Enter')
  const converted = entered.replace('a^2+3ab=0', '`a ^ 2 + 3 * a * b = 0`')
  await fileIs(converted)
  // Plain Lean and back
  await press('Control+l')
  await press('Control+l')
  await vi.waitFor(async () => expect(await page.locator('.maths').count()).toBe(2))
  await press('Control+m')
  await pause(150)
  await press('Escape')
  await vi.waitFor(async () => expect(await page.locator('.maths').count()).toBe(3))
  await pause(500)
  expect(await file()).toBe(converted)
  await press('Control+z')
  await fileIs(entered)
})

test('a chain such as a = b = c is drawn in a comment', { timeout: 30_000 }, async () => {
  await open(START)
  const count = await page.locator('.maths').count()
  await goToEnd()
  await type('\n-- a) ')
  await press('Control+m')
  await pause(150)
  await type('3m=3*4=12')
  await press('Enter')
  await fileIs(`${START}\n-- a) \`3 * m = 3 * 4 = 12\`\n`)
  // After a reload, it can only come from the file
  await page.reload()
  await vi.waitFor(async () => expect(await page.locator('.maths').count()).toBe(count + 1), 5000)
})

test('maths can be entered anywhere', { timeout: 30_000 }, async () => {
  await open('example {a b : ℝ} : a = b := by\n  nlinarith')
  await goToEnd()
  await type(' [sq_nonneg (')
  await press('Control+m')
  await type('3a-b^2)]')
  await fileIs('example {a b : ℝ} : a = b := by\n  nlinarith [sq_nonneg (3 * a - b ^ 2)]\n')
  // Selecting that Lean opens it as maths again
  await press('ArrowLeft')
  await press('ArrowLeft')
  for (let i = 0; i < 13; i++) await press('Shift+ArrowLeft')
  await press('Control+m')
  await pause(150)
  await type('+1')
  await press('Enter')
  await fileIs('example {a b : ℝ} : a = b := by\n  nlinarith [sq_nonneg (3 * a - b ^ 2 + 1)]\n')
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
  // It's still drawn, and any problem with it is for Lean to say.
  expect(await page.locator('.maths').count()).toBe(5)
  expect(await page.locator('.unsaved').count()).toBe(0)
  await openMaths(1)
  expect(await page.locator('.unsaved-note').count()).toBe(0)
  await press('End')
  // MathLive reports changes slightly late, so typed together these could count as one.
  await type('1')
  await fileIs(START.replace(': x = 1 :=', ': x = 1 + 1 :='))
  await type('/')
  await vi.waitFor(async () => expect(await page.locator('.unsaved-note').innerText()).toBe('Not saved yet: empty box'))
  await press('Enter')
  await pause(600)
  // There's no Lean for an empty denominator, so this is from before the `/`.
  expect(await file()).toBe(START.replace(': x = 1 :=', ': x = 1 + 1 :='))
  expect(await page.locator('.unsaved').count()).toBe(1)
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

test('turning text into maths tidies its spacing', { timeout: 30_000 }, async () => {
  await open('-- so a^2 here\nexample {a b : ℝ} : a = b := by\n  simp')
  await page.locator('.cm-line').first().click()
  await press('Home')
  for (let i = 0; i < 6; i++) await press('ArrowRight')
  for (let i = 0; i < 3; i++) await press('Shift+ArrowRight')
  await press('Control+m')
  await pause(150)
  await press('Enter')
  await fileIs('-- so `a ^ 2` here\nexample {a b : ℝ} : a = b := by\n  simp\n')
})

test('End and Home go to the end of the maths, then of the line', { timeout: 30_000 }, async () => {
  await open(START)
  await openMaths(2)
  await press('Home')
  await press('End')
  await type('+1')
  await press('Home')
  await press('End')
  await press('End')
  await type('!')
  const edited = START.replace('x = y := by ring', 'x = y + 1 := by ring!')
  await fileIs(edited)
  await openMaths(2)
  await press('Home')
  await press('Home')
  await press('Home')
  await type(' ')
  await fileIs(edited.replace('    x = y', '     x = y'))
  // With Shift, the rest of the line is selected.
  await openMaths(2)
  await press('End')
  await press('Shift+End')
  await press('Delete')
  await fileIs(edited.replace('    x = y', '     x = y').replace(' := by ring!', ''))
})

test('selected maths is highlighted, and so is what is past 100 characters', { timeout: 30_000 }, async () => {
  const long = `    _ = 2 * x := by ring -- ${'long '.repeat(15)}\`x ^ 2\``
  await open(START.replace('    _ = 2 * x := by ring', long))
  await vi.waitFor(async () => expect(await page.locator('.too-long .maths').count()).toBe(1))
  await page.locator('.cm-line').nth(5).click()
  await press('End')
  await press('Shift+Home')
  const maths = (await page.locator('.too-long .maths').boundingBox())!
  const selected = (await page.locator('.cm-selectionBackground').first().boundingBox())!
  expect(selected.x + selected.width).toBeGreaterThanOrEqual(maths.x + maths.width - 1)
  // While maths is being edited, its tooltip says so instead.
  await page.locator('.too-long .maths').click()
  await vi.waitFor(async () => expect(await page.locator('.long-note').innerText()).toContain('110 characters'))
})

test("Ctrl+S doesn't save the web page", { timeout: 30_000 }, async () => {
  await open(START)
  await page.evaluate(() => {
    window.addEventListener('keydown', (e) => (document.title = `${e.key} ${e.defaultPrevented}`), { capture: true })
  })
  await page.locator('.cm-line').first().click()
  await press('Control+s')
  expect(await page.title()).toBe('s true')
  await openMaths(1)
  await press('Control+s')
  expect(await page.title()).toBe('s true')
})

test('maths is saved while it is being typed, finished or not, and Esc puts the file back', { timeout: 40_000 }, async () => {
  const goal = (lean: string) => START.replace(': x = 1 :=', `: ${lean} :=`)
  await open(START)
  await openMaths(1)
  await press('End')
  await type('+')
  await fileIs(goal('x = 1 +'))
  await type('y')
  await fileIs(goal('x = 1 + y'))
  // There's no Lean for an empty denominator.
  await type('/')
  await pause(600)
  expect(await file()).toBe(goal('x = 1 + y'))
  await type('2')
  await fileIs(goal('x = 1 + y / 2'))
  // Switching to another window leaves the field open.
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  expect(await page.locator('math-field').count()).toBe(1)
  await press('Escape')
  await fileIs(START)
  // Leaving it any other way keeps it, as one step to undo.
  await openMaths(1)
  await press('End')
  await type('+y')
  await fileIs(goal('x = 1 + y'))
  await press('Enter')
  await status('Saved')
  expect(await file()).toBe(goal('x = 1 + y'))
  await press('Control+z')
  await fileIs(START)
})

test('changes from elsewhere while maths is being typed', { timeout: 40_000 }, async () => {
  const goal = START.replace(': x = 1 :=', ': x = 1 + y :=')
  await open(START)
  await openMaths(1)
  await press('End')
  await type('+y')
  await fileIs(goal)
  await status('Saved')
  // Before and after the maths, which stays open
  const around = goal.replace('import Mathlib', 'import Mathlib.Tactic').replace('simp', 'norm_num')
  await writeFile(path, goal.replace('import Mathlib', 'import Mathlib.Tactic'))
  await vi.waitFor(async () => expect(await page.locator('.cm-content').innerText()).toContain('Mathlib.Tactic'), 3000)
  await writeFile(path, around)
  await vi.waitFor(async () => expect(await page.locator('.cm-content').innerText()).toContain('norm_num'), 3000)
  await type('+2')
  await fileIs(around.replace('1 + y', '1 + y + 2'))
  await status('Saved')
  // The maths itself, which replaces what's in the field
  const replaced = around.replace('1 + y', '7')
  await writeFile(path, replaced)
  await vi.waitFor(async () => expect(await page.locator('math-field').count()).toBe(0), 3000)
  await pause(600)
  expect(await file()).toBe(replaced)
  await status('Saved')
})

test('the file is saved tidily, but the page stays as typed', { timeout: 30_000 }, async () => {
  const before = START.replace('by\n  calc', 'by  \n  calc') + '\n'
  await open(before)
  await goToEnd()
  await pause(500)
  expect(await file()).toBe(before)
  await type('-- One\n  -- Two\n')
  await fileIs(`${START}\n-- One\n  -- Two\n`)
  await status('Saved')
  // A change from elsewhere leaves the new line, with its indentation and the cursor
  const changed = `${START.replace('simp', 'norm_num')}\n-- One\n  -- Two\n`
  await writeFile(path, changed)
  await vi.waitFor(async () => expect(await page.locator('.cm-content').innerText()).toContain('norm_num'), 3000)
  await pause(500)
  expect(await file()).toBe(changed)
  await type('-- Three')
  await fileIs(`${changed}  -- Three\n`)
})

test('the end of the file can be scrolled up the screen, and typed at there', { timeout: 30_000 }, async () => {
  const long = START + '-- A line\n'.repeat(60)
  await open(long)
  await goToEnd()
  await page.locator('.cm-scroller').hover()
  await page.mouse.wheel(0, 10_000)
  const lastLine = async () => (await page.locator('.cm-line').last().boundingBox())!.y
  const { y: top, height } = (await page.locator('.cm-scroller').boundingBox())!
  await vi.waitFor(async () => expect(await lastLine()).toBeLessThan(top + height / 4), 3000)
  // Typing stays at that height, and so does clicking in the space below
  const before = await lastLine()
  await type('-- One')
  expect(Math.abs((await lastLine()) - before)).toBeLessThan(2)
  await page.mouse.click(300, top + height * 0.8)
  await type(' two')
  expect(Math.abs((await lastLine()) - before)).toBeLessThan(2)
  await fileIs(`${long}-- One two\n`)
})

test('the look of the maths can be changed, and is remembered', { timeout: 30_000 }, async () => {
  const text = 'example {x : ℝ} (h : x ^ 2 = 4) : x = 2 := by\n  simp\n'
  await open(text)
  /** Sizes as percentages: the maths of the text, and the exponent of the maths. */
  const look = (selector: string) =>
    page.locator(selector).first().evaluate((el) => {
      const size = (e: Element) => parseFloat(getComputedStyle(e).fontSize)
      const letters = [...(el.shadowRoot ?? el).querySelectorAll('.ML__mathit, .ML__cmr')]
      const [x, two] = ['x', '2'].map((t) => letters.find((e) => e.textContent === t)!) as [Element, Element]
      const { fontWeight, webkitTextStrokeWidth } = getComputedStyle(two)
      return {
        size: Math.round((100 * size(x)) / size(el.closest('.cm-line')!)),
        exponent: Math.round((100 * size(two)) / size(x)),
        isBold: Number(fontWeight) > 400,
        isItalic: getComputedStyle(x).fontStyle === 'italic',
        isThick: parseFloat(webkitTextStrokeWidth) > 0,
      }
    })
  const start = { size: 110, exponent: 70, isBold: false, isItalic: true, isThick: false }
  const chosen = { size: 105, exponent: 85, isBold: true, isItalic: false, isThick: true }
  expect(await look('.maths')).toEqual(start)
  await page.locator('#maths-size').fill('105')
  await page.locator('#maths-exponents').fill('85')
  await page.locator('#maths-thickness').fill('3')
  await page.locator('#maths-bold').check()
  await page.locator('#maths-italic').uncheck()
  expect(await page.locator('#maths-exponents-value').innerText()).toBe('85%')
  expect(await look('.maths')).toEqual(chosen)
  await page.reload()
  await page.waitForSelector('.maths')
  expect(await look('.maths')).toEqual(chosen)
  await openMaths(0)
  expect(await look('math-field')).toEqual(chosen)
  await page.locator('#maths-reset').click()
  expect(await look('.maths')).toEqual(start)
  expect(await file()).toBe(text)
})
