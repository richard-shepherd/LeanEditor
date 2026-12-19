/**
 * Go to Definition from our editor. A definition in the same file is given back to the page; one in another
 * file (Mathlib, Lean itself, another file of the project) is shown in VS Code's text editor. Go Back there
 * returns to our editor, and Go Forward in our editor goes to it again. VS Code's own history can't do this:
 * going back, it reopens the file in a text editor when it was ever in one, as it is while Lean starts.
 */
import * as vscode from 'vscode'
import type { LinePosition } from './positions.ts'

/** The context key for when Go Back should return to our editor, which the `leanMN.goBack` key binding needs. */
const CAN_GO_BACK = 'leanMN.canGoBackToEditor'

/** A jump from our editor (its panel) to a definition in another file, and the place there, as it was last. */
interface Jump {
  panel: vscode.WebviewPanel
  /** Gives the page in `panel` the focus. */
  focus(): void
  target: vscode.Uri
  selection: vscode.Selection
}

export class Definitions implements vscode.Disposable {
  /** The last jump to another file, while Go Back can return from it. */
  private jump: Jump | undefined
  /** The last jump returned from, while Go Forward can go to it again. */
  private returned: Jump | undefined
  private readonly subscriptions: vscode.Disposable[]

  constructor() {
    this.subscriptions = [
      vscode.window.onDidChangeActiveTextEditor(() => this.updateContext()),
      vscode.window.onDidChangeTextEditorSelection(({ textEditor, selections }) => {
        if (this.jump && this.isTarget(textEditor, this.jump)) this.jump.selection = selections[0] ?? this.jump.selection
      }),
    ]
  }

  /**
   * Goes to the definition at `position` in our editor's document, as VS Code's text editor would, from
   * every definition provider (Lean's, through the Lean extension), taking the first if there are several.
   * One in the same file is given back, for the page to move to. One elsewhere is shown, giving `null`.
   */
  async goTo(from: Pick<Jump, 'panel' | 'focus'>, uri: vscode.Uri, position: LinePosition): Promise<LinePosition | null> {
    const found =
      (await vscode.commands.executeCommand<(vscode.Location | vscode.LocationLink)[]>(
        'vscode.executeDefinitionProvider',
        uri,
        new vscode.Position(position.line, position.character),
      )) ?? []
    const first = found[0]
    if (!first) return null
    const [target, range] = 'targetUri' in first ? [first.targetUri, first.targetSelectionRange ?? first.targetRange] : [first.uri, first.range]
    if (target.toString() === uri.toString()) return { line: range.start.line, character: range.start.character }
    await this.show({ ...from, target, selection: new vscode.Selection(range.start, range.start) })
    return null
  }

  /** Go Back from the file a definition was shown in: back to our editor. Otherwise VS Code's own Go Back. */
  goBack() {
    const jump = this.jump
    if (!jump || !this.isTarget(vscode.window.activeTextEditor, jump)) {
      return void vscode.commands.executeCommand('workbench.action.navigateBack')
    }
    this.jump = undefined
    this.returned = jump
    this.updateContext()
    jump.panel.reveal(jump.panel.viewColumn)
    // The webview takes the focus, but not the page in it.
    jump.focus()
  }

  /** Go Back or Go Forward from our editor (its `panel`), once the page's own jumps are used up. */
  navigate(panel: vscode.WebviewPanel, direction: 'back' | 'forward') {
    if (direction === 'forward' && this.returned?.panel === panel) return void this.show(this.returned)
    void vscode.commands.executeCommand(direction === 'back' ? 'workbench.action.navigateBack' : 'workbench.action.navigateForward')
  }

  /** Our editor `panel` has closed, so nothing can go back to it. */
  closed(panel: vscode.WebviewPanel) {
    if (this.jump?.panel === panel) this.jump = undefined
    if (this.returned?.panel === panel) this.returned = undefined
    this.updateContext()
  }

  private async show(jump: Jump) {
    this.returned = undefined
    // Set first: showing the file changes the active editor, which updates the context key.
    this.jump = jump
    await vscode.window.showTextDocument(jump.target, { selection: jump.selection, preview: true })
  }

  private isTarget(editor: vscode.TextEditor | undefined, jump: Jump) {
    return editor?.document.uri.toString() === jump.target.toString()
  }

  private updateContext() {
    const canGoBack = this.jump !== undefined && this.isTarget(vscode.window.activeTextEditor, this.jump)
    void vscode.commands.executeCommand('setContext', CAN_GO_BACK, canGoBack)
  }

  dispose() {
    for (const subscription of this.subscriptions) subscription.dispose()
    void vscode.commands.executeCommand('setContext', CAN_GO_BACK, false)
  }
}
