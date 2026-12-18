/**
 * The link between the page (our editor) and whatever hosts it: the playground's server, or VS Code.
 * The host decides which file is shown and where its text comes from, and the page tells it about edits.
 */

/** A file the page can show. The page tells files apart by object, not by name. */
export interface PageFile {
  name: string
  text: string
}

/** What the page offers its host. */
export interface Page {
  /** Shows `file`. Each file keeps its own edits and undo history while another one is shown. */
  show(file: PageFile): void
  /** The file's text as it should be saved, including maths being typed in an open field. */
  textOf(file: PageFile): string
  /** Puts in the file's new text after a change made elsewhere, as one undo step. */
  setText(file: PageFile, text: string): void
  /** Called before `setText`, so that an open maths field can be kept if its text is replaced. */
  beforeReload(file: PageFile, text: string): void
}

/** What the page needs from its host. */
export interface EditorHost {
  /** Whether the text can be edited. */
  readonly editable: boolean
  /** Called once the page is ready. The host then shows a file when it has one. */
  start(page: Page): void
  /** The text to save of `file` has changed in the page. */
  edited(file: PageFile): void
}
