/**
 * Go to Definition from our editor. A definition in the same file is given back to the page; one in another
 * file (Mathlib, Lean itself, another file of the project) is shown in another of our editors, as a preview
 * tab. Go Back from there returns to the editor jumped from, and Go Forward goes there again. VS Code's own
 * history can't do this: going back, it reopens a file in a text editor when it was ever in one, as it is
 * while Lean starts.
 */
import * as vscode from 'vscode'
import type { LinePosition } from './positions.ts'

/** What this needs of our editors. */
export interface Editors {
  /**
   * Shows `uri` in our editor, with the cursor at `at`. If it's open already, the cursor only moves if
   * `isMoved`, and otherwise stays where it was left.
   */
  showAt(uri: vscode.Uri, at: LinePosition, isMoved: boolean): Promise<void>
  /** Brings `panel` to the front, with its page focused. */
  reveal(panel: vscode.WebviewPanel): void
}

/** A jump from our editor (its panel) to a definition in another file. */
interface Jump {
  from: vscode.WebviewPanel
  to: vscode.Uri
  at: LinePosition
}

/** At most this many jumps are kept, as in VS Code's history. */
const MAX_JUMPS = 50

export class Definitions {
  private back: Jump[] = []
  private forward: Jump[] = []
  private readonly editors: Editors

  constructor(editors: Editors) {
    this.editors = editors
  }

  /**
   * Goes to the definition at `position` in `uri`, shown in `from`, as VS Code's text editor would, from
   * every definition provider (Lean's, through the Lean extension), taking the first if there are several.
   * One in the same file is given back, for the page to move to. One elsewhere is shown, giving `null`.
   */
  async goTo(from: vscode.WebviewPanel, uri: vscode.Uri, position: LinePosition): Promise<LinePosition | null> {
    const found =
      (await vscode.commands.executeCommand<(vscode.Location | vscode.LocationLink)[]>(
        'vscode.executeDefinitionProvider',
        uri,
        new vscode.Position(position.line, position.character),
      )) ?? []
    const first = found[0]
    if (!first) return null
    const [to, range] = 'targetUri' in first ? [first.targetUri, first.targetSelectionRange ?? first.targetRange] : [first.uri, first.range]
    const at = { line: range.start.line, character: range.start.character }
    if (to.toString() === uri.toString()) return at
    if (!to.path.endsWith('.lean')) {
      await vscode.window.showTextDocument(to, { selection: new vscode.Selection(range.start, range.start), preview: true })
      return null
    }
    this.back = [...this.back, { from, to, at }].slice(-MAX_JUMPS)
    this.forward = []
    await this.editors.showAt(to, at, true)
    return null
  }

  /**
   * Go Back or Go Forward from our editor (its `panel`, showing `uri`), once the page's own jumps are used
   * up: through the jumps between our editors, then VS Code's history.
   */
  navigate(panel: vscode.WebviewPanel, uri: vscode.Uri, direction: 'back' | 'forward') {
    if (direction === 'back') {
      const jump = this.back.at(-1)
      if (jump && jump.to.toString() === uri.toString()) {
        this.back.pop()
        this.forward.push(jump)
        return this.editors.reveal(jump.from)
      }
    } else {
      const jump = this.forward.at(-1)
      if (jump && jump.from === panel) {
        this.forward.pop()
        this.back.push(jump)
        return void this.editors.showAt(jump.to, jump.at, false)
      }
    }
    void vscode.commands.executeCommand(direction === 'back' ? 'workbench.action.navigateBack' : 'workbench.action.navigateForward')
  }

  /** Our editor `panel` has closed, so nothing can go back to it. */
  closed(panel: vscode.WebviewPanel) {
    this.back = this.back.filter((jump) => jump.from !== panel)
    this.forward = this.forward.filter((jump) => jump.from !== panel)
  }
}

/**
 * Whether the page shouldn't edit `uri`: a library's file (under `.lake`, as Mathlib's are) or Lean's own
 * (in its toolchain, under `.elan`).
 */
export function isReadOnly(uri: vscode.Uri): boolean {
  const folders = uri.path.split('/')
  return folders.includes('.lake') || folders.includes('.elan')
}
