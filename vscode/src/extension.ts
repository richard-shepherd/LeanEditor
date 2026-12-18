/** Our VS Code extension: a custom editor for `.lean` files, showing the page from `src/` in a webview. */
import { readFileSync } from 'node:fs'
import * as vscode from 'vscode'
import type { FromPage, ToPage } from './messages.ts'

export const VIEW_TYPE = 'leanEditor.editor'

/** What the extension gives its tests (and nothing else). */
export interface TestApi {
  /** The text the page last reported showing for the file, if any. */
  shown(uri: vscode.Uri): string | undefined
  /** Errors reported by the pages so far. */
  errors: string[]
}

export function activate(context: vscode.ExtensionContext): TestApi {
  const log = vscode.window.createOutputChannel('LeanEditor')
  const shown = new Map<string, string>()
  const errors: string[] = []
  const provider = new LeanEditorProvider(context.extensionUri, log, shown, errors)
  context.subscriptions.push(
    log,
    vscode.window.registerCustomEditorProvider(VIEW_TYPE, provider, {
      // Keeps the page, with its undo history and open maths fields, while its tab is in the background.
      webviewOptions: { retainContextWhenHidden: true },
    }),
  )
  return { shown: (uri) => shown.get(uri.toString()), errors }
}

class LeanEditorProvider implements vscode.CustomTextEditorProvider {
  private readonly extensionUri: vscode.Uri
  private readonly log: vscode.OutputChannel
  private readonly shown: Map<string, string>
  private readonly errors: string[]

  constructor(extensionUri: vscode.Uri, log: vscode.OutputChannel, shown: Map<string, string>, errors: string[]) {
    this.extensionUri = extensionUri
    this.log = log
    this.shown = shown
    this.errors = errors
  }

  resolveCustomTextEditor(document: vscode.TextDocument, panel: vscode.WebviewPanel) {
    const webview = panel.webview
    const pageRoot = vscode.Uri.joinPath(this.extensionUri, 'dist', 'webview')
    webview.options = { enableScripts: true, localResourceRoots: [pageRoot] }
    webview.html = pageHtml(webview, pageRoot)

    const key = document.uri.toString()
    const name = document.uri.path.split('/').at(-1) ?? ''
    const send = (message: ToPage) => void webview.postMessage(message)
    const sendText = () => send({ type: 'text', name, text: document.getText() })

    const subscriptions = [
      webview.onDidReceiveMessage((message: FromPage) => {
        if (message.type === 'ready') sendText()
        else if (message.type === 'shown') this.shown.set(key, message.text)
        else if (message.type === 'error') {
          this.log.appendLine(`${name}: ${message.message}`)
          this.errors.push(message.message)
        }
      }),
      vscode.workspace.onDidChangeTextDocument((event) => {
        if (event.document === document && event.contentChanges.length > 0) sendText()
      }),
    ]
    panel.onDidDispose(() => {
      for (const subscription of subscriptions) subscription.dispose()
      this.shown.delete(key)
    })
  }
}

/** The page built by Vite, with its links made to work in the webview, and a security policy. */
function pageHtml(webview: vscode.Webview, pageRoot: vscode.Uri): string {
  const html = readFileSync(vscode.Uri.joinPath(pageRoot, 'index.html').fsPath, 'utf8')
  const source = webview.cspSource
  // MathLive and CodeMirror add styles of their own, and small fonts may be inlined as data.
  const policy = [
    "default-src 'none'",
    `script-src ${source}`,
    `style-src ${source} 'unsafe-inline'`,
    `font-src ${source} data:`,
    `img-src ${source} data:`,
  ].join('; ')
  const head =
    `<meta http-equiv="Content-Security-Policy" content="${policy}">` +
    `<base href="${webview.asWebviewUri(pageRoot).toString()}/">`
  return html.replace('<head>', `<head>${head}`)
}
