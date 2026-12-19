/**
 * The page for the browser tests (`test/browser.test.ts`): the editor with a stand-in host whose
 * document is kept in memory. It's synced as in VS Code, with `DocumentSync`, so it gets the text
 * tidied, and only when there are edits. The tests reach it through `window.testHost`.
 */
import type { EditorHost, Page, PageFile } from '../../src/editor/host.ts'
import { startPage } from '../../src/editor/page.ts'
import { DocumentSync } from '../../vscode/webview/documentSync.ts'

export interface TestHost {
  /** Shows a new file with this text. */
  open(text: string): void
  /** The document's text, as VS Code would have it. */
  document(): string
  /** How many edits the page has made to the document. */
  edits(): number
  /** A change to the document made elsewhere. */
  change(text: string): void
}

declare global {
  interface Window {
    testHost: TestHost
  }
}

let page: Page
let opened: { file: PageFile; sync: DocumentSync; document: { version: number; text: string } } | undefined
let edits = 0

const host: EditorHost = {
  editable: true,
  start(started) {
    page = started
  },
  edited(file) {
    if (file === opened?.file) opened.sync.edited()
  },
}

window.testHost = {
  open(text) {
    const file = { name: 'Test.lean', text }
    const document = { version: 1, text }
    const sync = new DocumentSync(document.version, text, {
      getText: () => page.textOf(file),
      setText(newText) {
        page.beforeReload(file, newText)
        page.setText(file, newText)
      },
      // Made a moment later, as VS Code's answer would be.
      send(edit) {
        setTimeout(() => {
          if (edit.base !== document.version) return sync.rejected()
          document.text = document.text.slice(0, edit.from) + edit.insert + document.text.slice(edit.to)
          document.version++
          edits++
          sync.applied(document.version)
        })
      },
    })
    opened = { file, sync, document }
    page.show(file)
  },
  document: () => opened?.document.text ?? '',
  edits: () => edits,
  change(text) {
    if (!opened) return
    opened.document.text = text
    opened.document.version++
    opened.sync.received(opened.document.version, text)
  },
}

startPage(host)
