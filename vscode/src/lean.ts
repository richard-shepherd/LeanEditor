/**
 * What we use of the Lean extension (`leanprover.lean4`) that isn't in VS Code's own API: its progress
 * reports, the orange bar in its gutter. These are the extension's internals, not a documented API, so
 * check them when it updates (written for v0.0.246). Lean's errors don't need it: they're VS Code's
 * diagnostics.
 */
import * as vscode from 'vscode'

/** Part of a file that Lean is still checking, as in Lean's `$/lean/fileProgress` notifications. */
export interface LeanFileProgress {
  range: { start: { line: number; character: number }; end: { line: number; character: number } }
  /** 1 while it's being checked, 2 if Lean stopped there. Left out by older versions of Lean. */
  kind?: number
}

/** The Lean extension's exports, as far as we use them. */
interface LeanExports {
  /** Waits until a Lean project is open, so it may never finish. */
  allFeatures(): Promise<{
    clientProvider: {
      /** The file (a URI as a string) and what's still being checked in it. */
      progressChanged: vscode.Event<[string, LeanFileProgress[]]>
    }
  }>
}

/**
 * Calls `listener` with each of Lean's progress reports, once the Lean extension has a project open.
 * Says in `log` if that can't be done, as when the Lean extension isn't installed or has changed.
 */
export async function watchLeanProgress(
  log: vscode.OutputChannel,
  listener: (file: vscode.Uri, progress: LeanFileProgress[]) => void,
): Promise<vscode.Disposable | undefined> {
  const extension = vscode.extensions.getExtension<LeanExports>('leanprover.lean4')
  if (!extension) {
    log.appendLine("The Lean extension isn't installed, so Lean's progress can't be shown.")
    return undefined
  }
  try {
    const features = await (await extension.activate()).allFeatures()
    const event = features.clientProvider.progressChanged
    if (typeof event !== 'function') throw new Error('it has no progressChanged event')
    return event(([uri, progress]) => listener(vscode.Uri.parse(uri), progress))
  } catch (e) {
    log.appendLine(`Lean's progress can't be shown, as the Lean extension has changed: ${(e as Error).message ?? e}`)
    return undefined
  }
}
