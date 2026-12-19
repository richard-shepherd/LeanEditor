/**
 * Find and Replace, in a box at the top right as in VS Code. It uses `@codemirror/search` for the query,
 * the highlighting of matches in the text, and Replace All, with commands of its own for stepping
 * through matches, so that a match in drawn math selects the whole of that math (see `findMatches.ts`).
 * Ctrl+F and Ctrl+H open it, unless the host binds those keys itself (`hostBindsKeys`).
 */
import {
  SearchQuery,
  closeSearchPanel,
  getSearchQuery,
  openSearchPanel,
  replaceAll,
  search,
  searchPanelOpen,
  setSearchQuery,
} from '@codemirror/search'
import { EditorSelection, Prec, RangeSetBuilder, type EditorState, type Extension, type Text } from '@codemirror/state'
import {
  Decoration,
  EditorView,
  ViewPlugin,
  keymap,
  runScopeHandlers,
  type DecorationSet,
  type Panel,
  type ViewUpdate,
} from '@codemirror/view'
import {
  countText,
  currentMatch,
  isInMath,
  nextMatch,
  previousMatch,
  replacementFor,
  shownRange,
  type Match,
  type Range,
} from './findMatches.ts'
import { closeField, hostBindsKeys, isInView, mathState } from './math.ts'

/** The most matches counted. Past this the count says `10000+`. */
const LIMIT = 10_000

/** The matches of the search in a text, kept for as long as the text and the search stay the same. */
const found = new WeakMap<Text, { query: SearchQuery; matches: Match[]; isMore: boolean }>()

function findAll(state: EditorState): { matches: Match[]; isMore: boolean } {
  const query = getSearchQuery(state)
  if (!query.valid) return { matches: [], isMore: false }
  const known = found.get(state.doc)
  if (known?.query.eq(query)) return known
  const matches: Match[] = []
  const cursor = query.getCursor(state) as Iterator<Match>
  let isMore = false
  for (let next = cursor.next(); !next.done; next = cursor.next()) {
    if (matches.length === LIMIT) {
      isMore = true
      break
    }
    const { from, to, match } = next.value
    matches.push(match ? { from, to, match } : { from, to })
  }
  const result = { query, matches, isMore }
  found.set(state.doc, result)
  return result
}

/** The drawn math, which a match in it selects the whole of. */
const drawnMath = (state: EditorState): Range[] => state.field(mathState).pieces

/** Selects a match, or the whole of the math it's in, and scrolls it into the middle of the window if it's out of view. */
function selectMatch(view: EditorView, match: Match, userEvent = 'select.search') {
  const { from, to } = shownRange(drawnMath(view.state), match)
  const selection = EditorSelection.single(from, to)
  view.dispatch({
    selection,
    effects: isInView(view, from, to) ? [] : [EditorView.scrollIntoView(selection.main, { y: 'center' })],
    userEvent,
  })
}

/** Runs a command that needs a search, or opens the box for one if there isn't one yet. */
const withSearch = (command: (view: EditorView, matches: Match[]) => void) => (view: EditorView) => {
  closeField(view)
  if (!getSearchQuery(view.state).valid) return openFind(view)
  command(view, findAll(view.state).matches)
  return true
}

/** Goes to the next match, as F3 and Enter in the box do. */
export const findNext = withSearch((view, matches) => {
  const next = nextMatch(matches, drawnMath(view.state), view.state.selection.main)
  if (next) selectMatch(view, next)
})

/** Goes to the previous match, as Shift+F3 and Shift+Enter in the box do. */
export const findPrevious = withSearch((view, matches) => {
  const previous = previousMatch(matches, drawnMath(view.state), view.state.selection.main)
  if (previous) selectMatch(view, previous)
})

/** Replaces the selected match, and goes to the next one. If no match is selected, it only goes to the next one. */
export const replaceNext = withSearch((view, matches) => {
  if (view.state.readOnly) return
  const index = currentMatch(matches, drawnMath(view.state), view.state.selection.main)
  const match = matches[index]
  if (!match) {
    findNext(view)
    return
  }
  const insert = replacementFor(getSearchQuery(view.state), match)
  view.dispatch({ changes: { from: match.from, to: match.to, insert }, userEvent: 'input.replace', scrollIntoView: true })
  // Carries on after what was put in, which may be inside the same math.
  const after = match.from + insert.length
  const isEmpty = match.from === match.to && insert === ''
  const rest = findAll(view.state).matches
  const next = rest.find((m) => m.from >= after && !(isEmpty && m.from === after)) ?? rest[0]
  if (next) selectMatch(view, next)
  else view.dispatch({ selection: { anchor: after } })
})

/** Replaces every match. */
export const replaceEvery = (view: EditorView) => {
  closeField(view)
  return replaceAll(view)
}

/** Opens Find, or puts the focus in it, with the selected text to look for. */
export function openFind(view: EditorView): boolean {
  closeField(view)
  openSearchPanel(view)
  panelOf(view)?.show(false)
  return true
}

/** Opens Find with Replace showing. */
export function openReplace(view: EditorView): boolean {
  if (view.state.readOnly) return openFind(view)
  closeField(view)
  openSearchPanel(view)
  panelOf(view)?.show(true)
  return true
}

/** Turns one of the search's options on or off: matching case, whole words, or a regular expression. */
const toggle = (option: 'caseSensitive' | 'wholeWord' | 'regexp') => (view: EditorView) => {
  if (!searchPanelOpen(view.state)) return false
  const query = getSearchQuery(view.state)
  view.dispatch({ effects: setSearchQuery.of(withQuery(query, { [option]: !query[option] })) })
  return true
}

/** The query with some of it changed. Searches that aren't regular expressions are literal, as in VS Code. */
function withQuery(query: SearchQuery, change: Partial<Pick<SearchQuery, 'search' | 'replace' | 'caseSensitive' | 'wholeWord' | 'regexp'>>) {
  const { search, replace, caseSensitive, wholeWord, regexp } = { ...query, ...change }
  return new SearchQuery({ search, replace, caseSensitive, wholeWord, regexp, literal: !regexp })
}

/** Whether the host binds a key, so the page leaves it. */
const isHostKey = (view: EditorView) => view.state.facet(hostBindsKeys)

const findKeys = keymap.of([
  { key: 'Mod-f', run: (view) => !isHostKey(view) && openFind(view), scope: 'editor search-panel', preventDefault: true },
  { key: 'Mod-h', run: (view) => !isHostKey(view) && openReplace(view), scope: 'editor search-panel', preventDefault: true },
  { key: 'F3', run: findNext, shift: findPrevious, scope: 'editor search-panel', preventDefault: true },
  { key: 'Escape', run: closeSearchPanel, scope: 'editor search-panel' },
  { key: 'Alt-c', run: toggle('caseSensitive'), scope: 'editor search-panel' },
  { key: 'Alt-w', run: toggle('wholeWord'), scope: 'editor search-panel' },
  { key: 'Alt-r', run: toggle('regexp'), scope: 'editor search-panel' },
  { key: 'Mod-Alt-Enter', run: (view) => searchPanelOpen(view.state) && replaceEvery(view), scope: 'editor search-panel' },
])

const panels = new WeakMap<EditorView, FindPanel>()
const panelOf = (view: EditorView) => (searchPanelOpen(view.state) ? panels.get(view) : undefined)

function createPanel(view: EditorView): Panel {
  const panel = new FindPanel(view)
  panels.set(view, panel)
  return panel
}

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, attributes: Record<string, string> = {}) {
  const el = document.createElement(tag)
  el.className = className
  for (const [name, value] of Object.entries(attributes)) el.setAttribute(name, value)
  return el
}

function button(className: string, label: string, title: string, run: () => void) {
  const el = element('button', `find-button ${className}`, { title, 'aria-label': title, type: 'button' })
  el.textContent = label
  // Keeps the focus where it is, in the box or the text.
  el.addEventListener('mousedown', (event) => event.preventDefault())
  el.addEventListener('click', run)
  return el
}

/** The Find box, like VS Code's: Find, its options, the count and the buttons, and Replace below when shown. */
class FindPanel implements Panel {
  readonly dom = element('div', 'find-widget')
  readonly top = true
  private readonly findInput = element('input', 'find-input', { 'main-field': 'true', placeholder: 'Find', 'aria-label': 'Find' })
  private readonly replaceInput = element('input', 'find-input', { placeholder: 'Replace', 'aria-label': 'Replace' })
  private readonly count = element('span', 'find-count', { 'aria-live': 'polite' })
  private readonly replaceRow = element('div', 'find-row find-replace-row')
  private readonly expand: HTMLButtonElement
  private readonly options: Record<'caseSensitive' | 'wholeWord' | 'regexp', HTMLButtonElement>
  /** Where typing in Find looks from: where the selection was before the typing started. */
  private start: number
  private query: SearchQuery
  private isReplacing = false
  private readonly view: EditorView

  constructor(view: EditorView) {
    this.view = view
    this.query = getSearchQuery(view.state)
    this.start = view.state.selection.main.from
    this.findInput.value = this.query.search
    this.replaceInput.value = this.query.replace
    for (const input of [this.findInput, this.replaceInput]) {
      input.spellcheck = false
      input.addEventListener('input', () => this.commit(input === this.findInput))
    }
    this.expand = button('find-expand', '›', 'Toggle Replace', () => this.show(!this.isReplacing))
    const option = (name: keyof FindPanel['options'], label: string, title: string) =>
      button(`find-option find-option-${name}`, label, title, () => toggle(name)(view))
    this.options = {
      caseSensitive: option('caseSensitive', 'Aa', 'Match Case (Alt+C)'),
      wholeWord: option('wholeWord', 'ab', 'Match Whole Word (Alt+W)'),
      regexp: option('regexp', '.*', 'Use Regular Expression (Alt+R)'),
    }
    const findBox = element('div', 'find-input-box')
    findBox.append(this.findInput, this.options.caseSensitive, this.options.wholeWord, this.options.regexp)
    const findRow = element('div', 'find-row')
    findRow.append(
      findBox,
      this.count,
      button('find-previous', '↑', 'Previous Match (Shift+Enter)', () => findPrevious(view)),
      button('find-next', '↓', 'Next Match (Enter)', () => findNext(view)),
      button('find-close', '×', 'Close (Escape)', () => closeSearchPanel(view)),
    )
    const replaceBox = element('div', 'find-input-box')
    replaceBox.append(this.replaceInput)
    this.replaceRow.append(
      replaceBox,
      button('find-replace', 'Replace', 'Replace (Enter)', () => replaceNext(view)),
      button('find-replace-all', 'All', 'Replace All (Ctrl+Alt+Enter)', () => replaceEvery(view)),
    )
    this.replaceRow.hidden = true
    const rows = element('div', 'find-rows')
    rows.append(findRow, this.replaceRow)
    this.dom.append(this.expand, rows)
    this.dom.addEventListener('keydown', (event) => this.keydown(event))
    this.showQuery()
  }

  mount() {
    this.findInput.select()
  }

  /** Shows Replace, or hides it, and puts the focus in Replace if there's something to look for, otherwise in Find. */
  show(isReplacing: boolean) {
    const canReplace = !this.view.state.readOnly
    this.isReplacing = isReplacing && canReplace
    this.expand.hidden = !canReplace
    this.replaceRow.hidden = !this.isReplacing
    this.dom.classList.toggle('find-replacing', this.isReplacing)
    this.expand.textContent = this.isReplacing ? '⌄' : '›'
    const input = this.isReplacing && this.findInput.value ? this.replaceInput : this.findInput
    input.focus()
    input.select()
  }

  update(update: ViewUpdate) {
    const query = getSearchQuery(update.state)
    const isNewQuery = !query.eq(this.query)
    if (isNewQuery) {
      this.query = query
      this.showQuery()
    }
    // Typing in Find looks from where the selection was before, unless it was moved since.
    if (update.transactions.some((tr) => tr.selection && !tr.isUserEvent('select.search.typing'))) {
      this.start = update.state.selection.main.from
    }
    if (isNewQuery || update.docChanged || update.selectionSet || update.transactions.some((tr) => tr.reconfigured)) {
      this.showCount()
    }
  }

  private showQuery() {
    const { query } = this
    if (this.findInput.value !== query.search) this.findInput.value = query.search
    if (this.replaceInput.value !== query.replace) this.replaceInput.value = query.replace
    for (const name of ['caseSensitive', 'wholeWord', 'regexp'] as const) {
      this.options[name].classList.toggle('find-option-on', query[name])
      this.options[name].setAttribute('aria-pressed', String(query[name]))
    }
    this.showCount()
  }

  private showCount() {
    const { state } = this.view
    const query = getSearchQuery(state)
    const { matches, isMore } = findAll(state)
    const isInvalid = query.search !== '' && !query.valid
    this.count.textContent =
      query.search === '' ? 'No results' : isInvalid ? 'Invalid' : countText(matches.length, currentMatch(matches, drawnMath(state), state.selection.main), isMore)
    this.dom.classList.toggle('find-none', query.search !== '' && matches.length === 0)
  }

  /** Puts what's typed in the search. Typing in Find also goes to the first match from where it started. */
  private commit(isFind: boolean) {
    const query = withQuery(this.query, { search: this.findInput.value, replace: this.replaceInput.value })
    if (query.eq(this.query)) return
    this.view.dispatch({ effects: setSearchQuery.of(query) })
    if (!isFind || !query.valid) return
    const { matches } = findAll(this.view.state)
    const first = matches.find((m) => m.from >= this.start) ?? matches[0]
    if (first) selectMatch(this.view, first, 'select.search.typing')
  }

  private keydown(event: KeyboardEvent) {
    if (runScopeHandlers(this.view, event, 'search-panel')) {
      event.preventDefault()
      return
    }
    if (event.key !== 'Enter' || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return
    if (event.target === this.findInput) (event.shiftKey ? findPrevious : findNext)(this.view)
    else if (event.target === this.replaceInput) replaceNext(this.view)
    else return
    event.preventDefault()
  }
}

/**
 * Highlights drawn math that has a match in it, as a whole, since a match can't be shown inside it.
 * Matches in the text are highlighted by `@codemirror/search`.
 */
const mathMatches = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet
    constructor(view: EditorView) {
      this.decorations = this.find(view.state)
    }
    update(update: ViewUpdate) {
      const isChanged =
        update.docChanged ||
        update.selectionSet ||
        getSearchQuery(update.state) !== getSearchQuery(update.startState) ||
        searchPanelOpen(update.state) !== searchPanelOpen(update.startState) ||
        update.state.field(mathState).pieces !== update.startState.field(mathState).pieces
      if (isChanged) this.decorations = this.find(update.state)
    }
    find(state: EditorState): DecorationSet {
      if (!searchPanelOpen(state)) return Decoration.none
      const { matches } = findAll(state)
      const { main } = state.selection
      const builder = new RangeSetBuilder<Decoration>()
      let next = 0
      // Both are in order, and matches don't overlap each other.
      for (const piece of drawnMath(state)) {
        while (next < matches.length && matches[next]!.to <= piece.from) next++
        const match = matches[next]
        if (!match || !isInMath(piece, match)) continue
        const isCurrent = main.from <= piece.from && piece.to <= main.to && !main.empty
        builder.add(piece.from, piece.to, isCurrent ? currentMathMark : mathMark)
      }
      return builder.finish()
    }
  },
  { decorations: (plugin) => plugin.decorations },
)

const mathMark = Decoration.mark({ class: 'find-math-match', inclusive: true })
const currentMathMark = Decoration.mark({ class: 'find-math-match find-math-match-current', inclusive: true })

export const find: Extension = [
  search({ top: true, literal: true, createPanel }),
  // A mark wraps drawn math only if it's below the math's own decorations, and goes to its end.
  Prec.lowest(mathMatches),
  Prec.high(findKeys),
]
