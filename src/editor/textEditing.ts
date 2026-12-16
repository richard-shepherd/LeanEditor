/** Typing in the text around the maths: ordinary editing keys, and Lean's abbreviations. */
import { defaultKeymap, indentLess, indentMore, insertNewlineKeepIndent } from '@codemirror/commands'
import { EditorState, type Extension } from '@codemirror/state'
import { EditorView, keymap } from '@codemirror/view'
import { replaceAbbreviation } from './abbreviations.ts'

/** Replaces an abbreviation just before the cursor, if `next` ends it. Then types `next`. */
function finishAbbreviation(view: EditorView, next = ''): boolean {
  const { main } = view.state.selection
  if (!main.empty) return false
  const before = view.state.sliceDoc(view.state.doc.lineAt(main.head).from, main.head)
  const found = replaceAbbreviation(before, next)
  if (!found) return false
  const from = main.head - found.length
  const { insert, cursor } = found
  view.dispatch({
    changes: { from, to: main.head, insert: insert.slice(0, cursor) + next + insert.slice(cursor) },
    selection: { anchor: from + cursor + next.length },
    scrollIntoView: true,
    userEvent: 'input.type',
  })
  return true
}

const INDENT = 2

/** Inserts spaces up to the next tab stop, or indents the selected lines. */
function tab(view: EditorView): boolean {
  if (finishAbbreviation(view)) return true
  const { main } = view.state.selection
  if (!main.empty) return indentMore(view)
  const column = main.head - view.state.doc.lineAt(main.head).from
  view.dispatch(view.state.replaceSelection(' '.repeat(INDENT - (column % INDENT))), { userEvent: 'input' })
  return true
}

export const textEditing: Extension = [
  EditorView.inputHandler.of((view, from, to, text) => {
    const { main } = view.state.selection
    return from === to && from === main.head && text.length === 1 && finishAbbreviation(view, text)
  }),
  EditorState.languageData.of(() => [{ commentTokens: { line: '--', block: { open: '/-', close: '-/' } } }]),
  keymap.of([
    {
      key: 'Enter',
      run: (view) => {
        finishAbbreviation(view)
        return insertNewlineKeepIndent(view)
      },
    },
    { key: 'Tab', run: tab, shift: indentLess },
    ...defaultKeymap,
  ]),
]
