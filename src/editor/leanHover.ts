/**
 * Lean's hover info, as in VS Code: resting the mouse on a tactic, lemma or name shows its signature and
 * documentation, asked of Lean through the host. Drawn math has its own tooltip (its Lean source), so
 * nothing is asked there, nor in an open math field.
 */
import { hoverTooltip, type EditorView } from '@codemirror/view'
import { hoverHtml } from './hoverHtml.ts'
import type { HoverInfo } from './host.ts'
import { fromTextWithField, mathState, toTextWithField } from './math.ts'

/** Lean's answer for a position in the text, or `null` if it has none. */
export type AskHover = (pos: number) => Promise<HoverInfo | null>

/** Whether `pos` is in drawn math, which has a tooltip of its own. */
function isInMath(view: EditorView, pos: number): boolean {
  return view.state.field(mathState).pieces.some((p) => p.from <= pos && pos <= p.to)
}

/** The hover tooltip, asking `ask` for Lean's info. It goes after messages at the same place, as in VS Code. */
export const leanHover = (ask: AskHover) =>
  hoverTooltip(
    async (view, pos) => {
      if (isInMath(view, pos)) return null
      const state = view.state
      // The host's positions are in the text to save, which has an open field's math in it.
      const info = await ask(toTextWithField(state, pos)).catch(() => null)
      // The text, or the field's math, may have changed while Lean was answering.
      const editing = (s: typeof state) => s.field(mathState).editing?.lean
      if (!info || info.contents.length === 0 || view.state.doc !== state.doc || editing(view.state) !== editing(state)) return null
      const from = fromTextWithField(state, info.from)
      const to = fromTextWithField(state, info.to)
      return {
        pos: Math.min(from, pos),
        end: Math.max(to, pos),
        create: () => {
          const dom = document.createElement('div')
          dom.className = 'lean-hover'
          dom.innerHTML = hoverHtml(info.contents)
          return { dom }
        },
      }
    },
    { hideOnChange: true },
  )
