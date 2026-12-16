/**
 * What keys do in a maths field, where that differs from MathLive's defaults. The aim is that
 * both WA-style maths and plain Lean, such as `a * b ^ 2 / 3 + 1`, can be typed and come out right.
 */
import type { MathfieldElement } from 'mathlive'
import { endsWithFunction } from '../core/fromLatex.ts'
import type { Names } from '../core/scope.ts'

/**
 * What typing these characters gives. This replaces MathLive's own long list, in which `dx` and
 * `in`, for example, turn into symbols.
 */
const SHORTCUTS = { '<=': '\\le', '>=': '\\ge', '!=': '\\ne', '*': '\\cdot' }

/** Lean's abbreviations that MathLive doesn't have, or uses for something else. */
const ABBREVIATIONS: Record<string, string> = {
  and: '\\land', or: '\\lor',
  a: '\\alpha', b: '\\beta', g: '\\gamma', d: '\\delta', e: '\\varepsilon', m: '\\mu',
}
const ABBREVIATION = new RegExp(`\\\\(${Object.keys(ABBREVIATIONS).join('|')})(?![a-zA-Z])`, 'g')

/** Sets up a field's typing. It has to be on the page already. */
export function setUpTyping(field: MathfieldElement) {
  field.inlineShortcuts = SHORTCUTS
  field.macros = { ...field.macros, ...ABBREVIATIONS }
}

/** The field's contents, with abbreviations replaced by ordinary LaTeX. */
export const readLatex = (field: MathfieldElement): string =>
  field.value.replace(ABBREVIATION, (_, name: string) => ABBREVIATIONS[name]!)

/** The parts of MathLive's internal tree that are used here. Its public API doesn't have these. */
interface Atom {
  type: string
  parent?: Atom
  parentBranch?: string
  leftSibling?: Atom
}

/** What's before the cursor, in the same box or pair of brackets. */
interface Before {
  /** The LaTeX of each item, from left to right. */
  items: string[]
  /** The cursor position just before each item. */
  starts: number[]
  /** Which part of something larger the cursor is in, such as `superscript`, or `body` if it isn't. */
  branch: string
  isNested: boolean
}

function beforeCursor(field: MathfieldElement): Before | null {
  const { model } = (field as unknown as { _mathfield?: { model?: { at(i: number): Atom; offsetOf(a: Atom): number } } })._mathfield ?? {}
  const cursor = model?.at(field.position)
  if (!model || !cursor) return null
  const items: string[] = []
  const starts: number[] = []
  for (let atom: Atom | undefined = cursor; atom && atom.type !== 'first'; atom = atom.leftSibling) {
    items.unshift(field.getElementInfo(model.offsetOf(atom))?.latex ?? '')
    starts.unshift(atom.leftSibling ? model.offsetOf(atom.leftSibling) : 0)
  }
  return { items, starts, branch: cursor.parentBranch ?? 'body', isNested: cursor.parent?.type !== 'root' }
}

const SPACE = '\\,'
const isOperator = (item: string | undefined) =>
  item !== undefined &&
  /^([-+*=<>/≤≥≠∧∨·−(]|\\(cdot|times|le|leq|ge|geq|ne|neq|lt|gt|land|wedge|lor|vee|and|or|lparen))$/.test(item.trim())
const isEmpty = (item: string | undefined) => item === undefined || item.includes('\\placeholder')

/**
 * Deals with a key before MathLive does. Returns true if that's all it should do.
 * `names` is only called if it's needed.
 */
export function handleTyping(field: MathfieldElement, event: KeyboardEvent, names: () => Names): boolean {
  // While a \command is being typed, MathLive deals with everything.
  if (field.mode !== 'math' || event.ctrlKey && !event.altKey || event.metaKey || event.isComposing) return false
  const { key } = event
  if (key === 'Tab' && !event.shiftKey) {
    leaveBox(field)
    return true
  }
  if (key.length !== 1) return false
  // MathLive selects the empty box after `/`, and by default a space would leave it.
  if (!field.selectionIsCollapsed) return key === ' '
  let before = beforeCursor(field)
  if (!before) return false

  if (key === ' ') {
    space(field, before, names)
    return true
  }
  // A space is only for separating names, as in `f x`. Before anything else it isn't wanted.
  if (before.items.at(-1) === SPACE && /[^\p{L}\p{N}(\\]/u.test(key)) {
    field.executeCommand('deleteBackward')
    // In Lean, the `+` in `x / f y + 1` isn't part of what x is divided by.
    if (isInBox(before) && isOperator(key)) field.executeCommand('moveAfterParent')
    before = beforeCursor(field)!
  } else if (key === '^' && leftBySpace.get(field) === field.position) {
    // In `x / y ^ 2` and `x ^ y ^ 2`, the power belongs to y.
    field.executeCommand('moveToPreviousChar')
  }
  const last = before.items.at(-1)
  if (key === '/') selectNumerator(field, before)
  else if (key === '_' && (isEmpty(last) || isOperator(last))) {
    field.insert('\\_')
    return true
  } else if (/\d/.test(key) && last && /^\^(\d|\{\d+\})$/.test(last)) {
    // MathLive leaves an exponent after its first digit, which would make x^10 into x¹ · 0.
    field.executeCommand('moveToPreviousChar')
    field.insert(key)
    field.executeCommand('moveAfterParent')
    return true
  }
  return false
}

const isInBox = ({ branch, isNested }: Before) =>
  isNested && ['superscript', 'subscript', 'below'].includes(branch)

/** Where a space last left a box. */
const leftBySpace = new WeakMap<MathfieldElement, number>()

/**
 * Leaves an exponent, subscript or denominator, as it would end there in Lean. Elsewhere, puts in
 * a space, in case this is a function and its argument.
 */
function space(field: MathfieldElement, before: Before, names: () => Names) {
  const { items } = before
  const last = items.at(-1)
  if (isEmpty(last) || isOperator(last) || last === SPACE) return
  if (isInBox(before) && !endsWithFunction(items.join(' '), names())) {
    field.executeCommand('moveAfterParent')
    if (before.branch !== 'subscript') leftBySpace.set(field, field.position)
  } else field.insert(SPACE)
}

/** Selects everything that `/` divides in Lean, so that `a * b / c` has `a * b` on top. */
function selectNumerator(field: MathfieldElement, { items, starts }: Before) {
  let start = items.length
  for (; start > 0; start--) {
    const item = items[start - 1]!.trim()
    // A line of a longer expression can have a bracket without its partner.
    if (item === ')' || item === '\\rparen') return
    if (!isOperator(item) || /^(\*|·|\\cdot|\\times)$/.test(item)) continue
    const isSign = /^[-−]$/.test(item) && (start === 1 || isOperator(items[start - 2]))
    if (!isSign) break
  }
  if (start === items.length || isOperator(items.at(-1)) || isEmpty(items.at(-1))) return
  field.selection = { ranges: [[starts[start]!, field.position]] }
}

/** Tab leaves a box, unless there's still an empty one to go to. It never leaves the field. */
function leaveBox(field: MathfieldElement) {
  const empty = field.value.split('\\placeholder').length - 1
  // With nowhere else to go, MathLive would leave the field.
  const isInLast = empty === 1 && !field.selectionIsCollapsed
  if (isInLast) return
  if (empty > 0) field.executeCommand('moveToNextPlaceholder')
  else if (beforeCursor(field)?.isNested) field.executeCommand('moveAfterParent')
}
