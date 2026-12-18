/**
 * What we use of the Lean extension (`leanprover.lean4`) that isn't in VS Code's own API: its clients
 * (one Lean server per project), for the infoview, and their progress reports, the orange bar in its
 * gutter. These are the extension's internals, not a documented API, so check them when it updates
 * (written for v0.0.246). Lean's errors don't need it: they're VS Code's diagnostics.
 */
import * as vscode from 'vscode'

/** Part of a file that Lean is still checking, as in Lean's `$/lean/fileProgress` notifications. */
export interface LeanFileProgress {
  range: { start: { line: number; character: number }; end: { line: number; character: number } }
  /** 1 while it's being checked, 2 if Lean stopped there. Left out by older versions of Lean. */
  kind?: number
}

/** A file or folder as the Lean extension gives it (its `ExtUri`): `fsPath` for files, `path` for untitled ones. */
interface ExtUri {
  scheme: string
  fsPath?: string
  asUri(): vscode.Uri
  toString(): string
}

/** One Lean server, for the project in `getClientFolder()`. */
export interface LeanClient {
  getClientFolder(): ExtUri
  isRunning(): boolean
  /** Rejects if Lean isn't running. */
  sendRequest(method: string, params: unknown, token?: vscode.CancellationToken): Promise<unknown>
  /** Does nothing if Lean isn't running. */
  sendNotification(method: string, params: unknown): Promise<void> | undefined
  /** Lean's answer when it started, or `undefined` while it isn't running. */
  readonly initializeResult: unknown
  /** What's still being checked in each file. */
  readonly progress: Map<ExtUri, LeanFileProgress['range'][]>
  getDiagnostics(): vscode.DiagnosticCollection | undefined
  restart(): Promise<void>
  /** Notifications sent to Lean: `textDocument/didChange` and `textDocument/didClose` (their params). */
  didChange: vscode.Event<unknown>
  didClose: vscode.Event<unknown>
  /** Lean's `textDocument/publishDiagnostics` notifications (their params). */
  diagnostics: vscode.Event<unknown>
  /** Lean's notifications whose method starts with `$`. */
  customNotification: vscode.Event<{ method: string; params: unknown }>
  restarted: vscode.Event<void>
  /** Lean stopped, with the reason if it failed. */
  stopped: vscode.Event<{ message: string; reason: string } | undefined>
}

/** The Lean extension's clients, and its events about them. */
export interface LeanClients {
  getClients(): LeanClient[]
  clientAdded: vscode.Event<LeanClient>
  /** A client stopped: whether it was for the active Lean text editor, and why if it failed. */
  clientStopped: vscode.Event<[LeanClient, boolean, { message: string; reason: string } | undefined]>
  /** The file (a URI as a string) and what's still being checked in it. */
  progressChanged: vscode.Event<[string, LeanFileProgress[]]>
}

/** The Lean extension's exports, as far as we use them. */
interface LeanExports {
  /**
   * Waits until the Lean extension has started its Lean features, which it only does once a Lean file
   * is visible in a text editor. So it may never finish.
   */
  allFeatures(): Promise<{ clientProvider: LeanClients }>
}

/** The Lean extension, if it's installed. */
export const leanExtension = () => vscode.extensions.getExtension<LeanExports>('leanprover.lean4')

let clients: Promise<LeanClients | undefined> | undefined
let started: LeanClients | undefined

/**
 * The Lean extension's clients, once it has started its Lean features (see `allFeatures`).
 * `undefined` if the Lean extension isn't installed or has changed, which is said in `log`.
 */
export function leanClients(log: vscode.OutputChannel): Promise<LeanClients | undefined> {
  clients ??= (async () => {
    const extension = leanExtension()
    if (!extension) {
      log.appendLine("The Lean extension isn't installed, so Lean's feedback can't be shown.")
      return undefined
    }
    try {
      const provider = (await (await extension.activate()).allFeatures()).clientProvider
      for (const name of ['getClients', 'clientAdded', 'clientStopped', 'progressChanged'] as const) {
        if (typeof provider[name] !== 'function') throw new Error(`it has no ${name}`)
      }
      started = provider
      return provider
    } catch (e) {
      log.appendLine(`Lean's feedback can't be shown, as the Lean extension has changed: ${(e as Error).message ?? e}`)
      return undefined
    }
  })()
  return clients
}

/** The Lean extension's clients if it has started its Lean features, without waiting. */
export const startedLeanClients = (): LeanClients | undefined => started

/** The client for `uri`'s project: the one with the innermost folder holding it, as the Lean extension does. */
export function clientFor(provider: LeanClients, uri: vscode.Uri): LeanClient | undefined {
  let found: LeanClient | undefined
  let foundLength = -1
  for (const client of provider.getClients()) {
    const folder = client.getClientFolder()
    if (uri.scheme === 'untitled' && folder.scheme === 'untitled' && foundLength < 0) {
      found = client
      foundLength = 0
    }
    if (uri.scheme !== 'file' || folder.scheme !== 'file' || folder.fsPath === undefined) continue
    if (isInFolder(uri.fsPath, folder.fsPath) && folder.fsPath.length > foundLength) {
      found = client
      foundLength = folder.fsPath.length
    }
  }
  return found
}

function isInFolder(file: string, folder: string): boolean {
  // Windows paths aren't case-sensitive, and the drive letter's case varies.
  const norm = (path: string) => (process.platform === 'win32' ? path.toLowerCase() : path).replace(/[\\/]+$/, '')
  const f = norm(file)
  const d = norm(folder)
  return f.startsWith(d) && (f.length === d.length || f[d.length] === '/' || f[d.length] === '\\')
}

/**
 * Calls `listener` with each of Lean's progress reports, once the Lean extension has started.
 * Says in `log` if that can't be done, as when the Lean extension isn't installed or has changed.
 */
export async function watchLeanProgress(
  log: vscode.OutputChannel,
  listener: (file: vscode.Uri, progress: LeanFileProgress[]) => void,
): Promise<vscode.Disposable | undefined> {
  const provider = await leanClients(log)
  return provider?.progressChanged(([uri, progress]) => listener(vscode.Uri.parse(uri), progress))
}
