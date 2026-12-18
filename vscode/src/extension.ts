/** Our VS Code extension: a custom editor for `.lean` files, showing the page from `src/` in a webview. */
import { readFileSync } from 'node:fs'
import * as vscode from 'vscode'
import { normalise } from '../../src/editor/lineEndings.ts'
import type { Severity } from '../../src/editor/host.ts'
import { watchLeanProgress, type LeanFileProgress } from './lean.ts'
import type { FromPage, ToPage } from './messages.ts'
import { offsetsIn } from './positions.ts'

export const VIEW_TYPE = 'leanMN.editor'

/** What the extension gives its tests (and nothing else). */
export interface TestApi {
  /** The text the page last reported showing for the file, if any. */
  shown(uri: vscode.Uri): string | undefined
  /** Errors reported by the pages so far. */
  errors: string[]
  /** Passes on a progress report as if it came from Lean, as the tests run without the Lean extension. */
  reportProgress(uri: vscode.Uri, progress: LeanFileProgress[]): void
}

/** Lean's progress reports for each file (by path), and an event for each new one. */
class LeanProgress {
  private readonly latest = new Map<string, LeanFileProgress[]>()
  private readonly emitter = new vscode.EventEmitter<vscode.Uri>()
  readonly onDidChange = this.emitter.event

  report(uri: vscode.Uri, progress: LeanFileProgress[]) {
    this.latest.set(uri.fsPath, progress)
    this.emitter.fire(uri)
  }

  of(uri: vscode.Uri): LeanFileProgress[] {
    return this.latest.get(uri.fsPath) ?? []
  }

  dispose() {
    this.emitter.dispose()
  }
}

export function activate(context: vscode.ExtensionContext): TestApi {
  const log = vscode.window.createOutputChannel('LeanMN')
  const shown = new Map<string, string>()
  const errors: string[] = []
  const progress = new LeanProgress()
  const provider = new LeanMNProvider(context.extensionUri, log, shown, errors, progress)
  // The Lean extension may only start later, when a Lean project is opened, so this doesn't wait for it.
  void watchLeanProgress(log, (uri, report) => progress.report(uri, report)).then((watching) => {
    if (watching) context.subscriptions.push(watching)
  })
  context.subscriptions.push(
    log,
    progress,
    vscode.window.registerCustomEditorProvider(VIEW_TYPE, provider, {
      // Keeps the page, with its undo history and open maths fields, while its tab is in the background.
      webviewOptions: { retainContextWhenHidden: true },
    }),
    vscode.commands.registerCommand('leanMN.reopenWithLeanMN', () => reopenWith(VIEW_TYPE)),
    vscode.commands.registerCommand('leanMN.reopenAsText', () => reopenWith('default')),
  )
  return { shown: (uri) => shown.get(uri.toString()), errors, reportProgress: (uri, report) => progress.report(uri, report) }
}

/** Opens the active tab's file with another editor (`default` is VS Code's text editor), in its place. */
async function reopenWith(viewType: string) {
  const tab = vscode.window.tabGroups.activeTabGroup.activeTab
  const input = tab?.input
  if (!(input instanceof vscode.TabInputText || input instanceof vscode.TabInputCustom)) return
  await vscode.commands.executeCommand('vscode.openWith', input.uri, viewType, tab!.group.viewColumn)
  // The document stays open in the new editor, so closing the old one loses nothing.
  if (tab) await vscode.window.tabGroups.close(tab, true)
}

class LeanMNProvider implements vscode.CustomTextEditorProvider {
  private readonly extensionUri: vscode.Uri
  private readonly log: vscode.OutputChannel
  private readonly shown: Map<string, string>
  private readonly errors: string[]
  private readonly progress: LeanProgress

  constructor(extensionUri: vscode.Uri, log: vscode.OutputChannel, shown: Map<string, string>, errors: string[], progress: LeanProgress) {
    this.extensionUri = extensionUri
    this.log = log
    this.shown = shown
    this.errors = errors
    this.progress = progress
  }

  resolveCustomTextEditor(document: vscode.TextDocument, panel: vscode.WebviewPanel) {
    const webview = panel.webview
    const pageRoot = vscode.Uri.joinPath(this.extensionUri, 'dist', 'webview')
    webview.options = { enableScripts: true, localResourceRoots: [pageRoot] }
    webview.html = pageHtml(webview, pageRoot)

    const key = document.uri.toString()
    const name = document.uri.path.split('/').at(-1) ?? ''
    const send = (message: ToPage) => void webview.postMessage(message)
    const textOf = () => normalise(document.getText())
    const sendText = () => send({ type: 'text', name, version: document.version, text: textOf() })

    // Lean's feedback is given with the version it's sent at. It may be for an earlier one, if Lean is
    // behind, as in VS Code's own editor: newer feedback follows once Lean has caught up.
    const sendDiagnostics = () => {
      const offsetOf = offsetsIn(textOf())
      const diagnostics = vscode.languages.getDiagnostics(document.uri).map((d) => ({
        from: offsetOf(d.range.start),
        to: offsetOf(d.range.end),
        severity: SEVERITIES[d.severity] ?? 'error',
        message: d.message,
      }))
      send({ type: 'diagnostics', version: document.version, diagnostics })
    }
    const sendProgress = () => {
      const offsetOf = offsetsIn(textOf())
      const progress = this.progress.of(document.uri).map(({ range, kind }) => ({
        from: offsetOf({ line: range.start.line, character: 0 }),
        to: offsetOf({ line: range.end.line, character: 0 }),
        isFatal: kind === 2,
      }))
      send({ type: 'progress', version: document.version, progress })
    }

    /** The page's edit being made: the text it gives, and the version it gave once it's in. */
    let applying: { text: string; version?: number } | undefined

    const applyEdit = async ({ base, from, to, insert }: { base: number; from: number; to: number; insert: string }) => {
      if (document.version !== base || applying) return send({ type: 'rejected' })
      const text = textOf()
      const current: { text: string; version?: number } = { text: text.slice(0, from) + insert + text.slice(to) }
      applying = current
      const edit = new vscode.WorkspaceEdit()
      edit.replace(document.uri, new vscode.Range(positionIn(text, from), positionIn(text, to)), insert)
      let isMade = false
      try {
        isMade = await vscode.workspace.applyEdit(edit)
      } finally {
        applying = undefined
      }
      if (isMade && current.version !== undefined) send({ type: 'applied', version: current.version })
      else send({ type: 'rejected' })
    }

    const subscriptions = [
      webview.onDidReceiveMessage((message: FromPage) => {
        if (message.type === 'ready') {
          sendText()
          sendDiagnostics()
          sendProgress()
        } else if (message.type === 'edit') void applyEdit(message)
        else if (message.type === 'shown') this.shown.set(key, message.text)
        else if (message.type === 'error') {
          this.log.appendLine(`${name}: ${message.message}`)
          this.errors.push(message.message)
        }
      }),
      vscode.workspace.onDidChangeTextDocument((event) => {
        if (event.document !== document || event.contentChanges.length === 0) return
        // The page's own edit doesn't go back to it.
        if (applying && applying.version === undefined && textOf() === applying.text) applying.version = document.version
        else sendText()
      }),
      vscode.languages.onDidChangeDiagnostics((event) => {
        if (event.uris.some((uri) => uri.toString() === key)) sendDiagnostics()
      }),
      this.progress.onDidChange((uri) => {
        if (uri.fsPath === document.uri.fsPath) sendProgress()
      }),
    ]
    panel.onDidDispose(() => {
      for (const subscription of subscriptions) subscription.dispose()
      this.shown.delete(key)
    })
  }
}

/** In the order of VS Code's `DiagnosticSeverity`. */
const SEVERITIES: Severity[] = ['error', 'warning', 'info', 'hint']

/** The position of `offset` in `text`, which has `\n` line endings. */
function positionIn(text: string, offset: number): vscode.Position {
  const before = text.slice(0, offset)
  const line = before.split('\n').length - 1
  return new vscode.Position(line, offset - (before.lastIndexOf('\n') + 1))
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
