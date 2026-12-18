/**
 * Tests run inside VS Code by `run.ts`, in a workspace holding a copy of a fixture as `Test.lean`.
 * VS Code calls `run`, and a thrown error means a failure.
 */
import * as assert from 'node:assert/strict'
import * as vscode from 'vscode'
import { VIEW_TYPE, type TestApi } from '../src/extension.ts'

const tests: { name: string; fn: () => Promise<void> }[] = []
const test = (name: string, fn: () => Promise<void>) => tests.push({ name, fn })

/** Waits for `get` to give a value that `accept` accepts, and returns it. */
async function waitFor<T>(what: string, get: () => T | undefined, accept: (value: T) => boolean = () => true): Promise<T> {
  const deadline = Date.now() + 20_000
  for (;;) {
    const value = get()
    if (value !== undefined && accept(value)) return value
    if (Date.now() > deadline) throw new Error(`Timed out waiting for ${what}. Last value: ${JSON.stringify(value)}`)
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
}

const lf = (text: string) => text.replaceAll('\r\n', '\n')

let api: TestApi
let uri: vscode.Uri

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
  if (api.errors.length > 0) {
    console.log(`  ✗ the page reported errors:\n    ${api.errors.join('\n    ')}`)
    failures.push('page errors')
  }
  if (failures.length > 0) throw new Error(`${failures.length} of ${tests.length} tests failed`)
  console.log(`  All ${tests.length} tests passed`)
}
