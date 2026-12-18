/**
 * Tests run inside VS Code by `run.ts`, in a workspace holding a copy of a fixture as `Test.lean`.
 * VS Code calls `run`, and a thrown error means a failure.
 */
import * as assert from 'node:assert/strict'
import type { Browser, Frame, Page } from 'playwright-core'
import * as vscode from 'vscode'
import { VIEW_TYPE, type TestApi } from '../src/extension.ts'

const tests: { name: string; fn: () => Promise<void> }[] = []
const test = (name: string, fn: () => Promise<void>) => tests.push({ name, fn })

/** Waits for `get` to give a value that `accept` accepts, and returns it. */
async function waitFor<T>(what: string, get: () => T | undefined | Promise<T | undefined>, accept: (value: T) => boolean = () => true): Promise<T> {
  const deadline = Date.now() + 20_000
  for (;;) {
    const value = await get()
    if (value !== undefined && accept(value)) return value
    if (Date.now() > deadline) throw new Error(`Timed out waiting for ${what}. Last value: ${JSON.stringify(value)}`)
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
}

const lf = (text: string) => text.replaceAll('\r\n', '\n')

let api: TestApi
let uri: vscode.Uri
let browser: Browser | undefined
/** VS Code's window, as Chromium sees it. */
let workbench: Page

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const documentOf = () => vscode.workspace.textDocuments.find((d) => d.uri.toString() === uri.toString())!
const documentText = () => lf(documentOf().getText())
const documentIs = (text: string) => waitFor(`the document to be ${JSON.stringify(text)}`, documentText, (t) => t === text)

/**
 * Our editor's page, inside its webview. It's reached through Chromium's debugging protocol, as
 * Playwright, so that keys are pressed as a person would press them, and go through VS Code's handling.
 */
async function editor(): Promise<Frame> {
  if (!browser) {
    const { chromium } = await import('playwright-core')
    browser = await chromium.connectOverCDP(`http://127.0.0.1:${process.env.LEAN_EDITOR_DEBUG_PORT}`)
    workbench = browser.contexts()[0]!.pages()[0]!
  }
  return waitFor('the page in the webview', async () => {
    for (const frame of workbench.frames()) {
      if (!frame.isDetached() && (await frame.locator('.cm-content').count().catch(() => 0)) > 0) return frame
    }
    return undefined
  })
}
const press = (key: string) => workbench.keyboard.press(key)
async function type(text: string) {
  for (const c of text) {
    await workbench.keyboard.type(c)
    await pause(10)
  }
}

/** Replaces the whole document, as a change made elsewhere, and waits for the page to show it. */
async function setDocument(text: string) {
  const document = documentOf()
  const edit = new vscode.WorkspaceEdit()
  edit.replace(uri, new vscode.Range(new vscode.Position(0, 0), document.positionAt(document.getText().length)), text)
  assert.ok(await vscode.workspace.applyEdit(edit))
  await waitFor('the page to show the new text', () => api.shown(uri), (shown) => shown === text)
}

const START = `-- A comment
example {x y : ℝ} (h : x = 2) : x = 1 := by
  simp
`

test('the editor opens a Lean file and shows its text', async () => {
  const original = new TextDecoder().decode(await vscode.workspace.fs.readFile(uri))
  await vscode.commands.executeCommand('vscode.openWith', uri, VIEW_TYPE)
  const shown = await waitFor('the page to show the file', () => api.shown(uri))
  assert.equal(lf(shown), lf(original))
})

test('changes made elsewhere reach the page', async () => {
  const edit = new vscode.WorkspaceEdit()
  edit.insert(uri, new vscode.Position(0, 0), '-- Added by the test\n')
  assert.ok(await vscode.workspace.applyEdit(edit))
  await waitFor('the change to reach the page', () => api.shown(uri), (text) => text.startsWith('-- Added by the test\n'))
})

test('typing reaches the document', async () => {
  await setDocument(START)
  const frame = await editor()
  await frame.locator('.cm-line').first().click()
  await press('End')
  await type(' here')
  await documentIs(START.replace('comment', 'comment here'))
})

test('Ctrl+Z undoes once, in the page and the document, and Ctrl+Y redoes', async () => {
  const typed = START.replace('comment', 'comment here')
  await press('Control+Z')
  await documentIs(START)
  // VS Code would undo as well, if the key reached it.
  await pause(500)
  assert.equal(documentText(), START)
  await press('Control+Y')
  await documentIs(typed)
})

test("undo and redo from VS Code's menu change the document, and the page follows", async () => {
  // VS Code undoes the document itself, one edit from the page at a time, as an extension can't take
  // over its Undo command. The keys are the page's own (above).
  await vscode.commands.executeCommand('undo')
  await waitFor('the document to change', documentText, (text) => text !== START.replace('comment', 'comment here'))
  await waitFor('the page to follow', () => api.shown(uri), (shown) => shown === documentText())
  await vscode.commands.executeCommand('redo')
  await documentIs(START.replace('comment', 'comment here'))
  await waitFor('the page to follow', () => api.shown(uri), (shown) => shown === documentText())
})

test("Ctrl+M opens a maths field, and isn't also VS Code's key", async () => {
  await setDocument(START)
  const frame = await editor()
  await frame.locator('.cm-line').first().click()
  await press('End')
  await press('Control+M')
  await waitFor('a maths field', () => frame.locator('math-field').count(), (n) => n === 1)
  await press('Escape')
  // VS Code's Ctrl+M makes Tab move the focus, and says so in the status bar.
  assert.equal(await workbench.locator('.statusbar').getByText('Tab Moves Focus').count(), 0)
})

test('Ctrl+S saves', async () => {
  const frame = await editor()
  await frame.locator('.cm-line').first().click()
  await press('End')
  await type('!')
  await waitFor('the document to have changes', () => documentOf().isDirty, (dirty) => dirty)
  await press('Control+S')
  await waitFor('the document to be saved', () => documentOf().isDirty, (dirty) => !dirty)
})

test('a change made elsewhere while maths is being typed', async () => {
  await setDocument(START)
  const frame = await editor()
  await frame.locator('.maths').nth(1).click()
  await frame.locator('math-field').waitFor()
  await pause(100)
  await press('End')
  await type('+y')
  const goal = START.replace('x = 1', 'x = 1 + y')
  await documentIs(goal)
  const edit = new vscode.WorkspaceEdit()
  edit.insert(uri, new vscode.Position(0, 0), '-- Added elsewhere\n')
  assert.ok(await vscode.workspace.applyEdit(edit))
  await waitFor('the change to reach the page', () => api.shown(uri), (text) => text.startsWith('-- Added elsewhere\n'))
  assert.equal(await frame.locator('math-field').count(), 1, 'The maths field is still open')
  await type('+2')
  await documentIs(`-- Added elsewhere\n${goal.replace('1 + y', '1 + y + 2')}`)
})

test('reopening as text and with our editor', async () => {
  const kind = () => vscode.window.tabGroups.activeTabGroup.activeTab?.input
  await vscode.commands.executeCommand('leanEditor.reopenAsText')
  await waitFor('a text editor', kind, (input) => input instanceof vscode.TabInputText)
  await vscode.commands.executeCommand('leanEditor.reopenWithLeanEditor')
  await waitFor('our editor', kind, (input) => input instanceof vscode.TabInputCustom)
  const tabs = vscode.window.tabGroups.all.flatMap((group) => group.tabs)
  assert.equal(tabs.length, 1, `Only one tab: ${tabs.map((tab) => tab.label).join(', ')}`)
  await editor()
})

export async function run() {
  const extension = vscode.extensions.getExtension<TestApi>('local.lean-editor')
  assert.ok(extension, 'The extension is not loaded')
  api = await extension.activate()
  uri = vscode.Uri.joinPath(vscode.workspace.workspaceFolders![0]!.uri, 'Test.lean')

  const failures: string[] = []
  for (const { name, fn } of tests) {
    try {
      await fn()
      console.log(`  ✓ ${name}`)
    } catch (e) {
      console.log(`  ✗ ${name}\n    ${(e as Error).message}`)
      failures.push(name)
    }
  }
  await browser?.close()
  if (api.errors.length > 0) {
    console.log(`  ✗ the page reported errors:\n    ${api.errors.join('\n    ')}`)
    failures.push('page errors')
  }
  if (failures.length > 0) throw new Error(`${failures.length} of ${tests.length} tests failed`)
  console.log(`  All ${tests.length} tests passed`)
}
