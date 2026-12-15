import { tokenize } from './lexer.ts'
import { KEYWORDS } from './parser.ts'
import { STATEMENTS } from './scanner.ts'

export type HighlightKind = 'comment' | 'keyword' | 'tactic' | 'constant' | 'variable' | 'string'

export interface Highlight {
  kind: HighlightKind
  start: number
  end: number
}

const TACTICS = new Set(
  `abel aesop apply assumption by_cases by_contra bound cases choose congr constructor contradiction
   contrapose conv decide dsimp exact exact_mod_cast exfalso ext extra field_simp fun_prop gcongr
   grind group induction infer_instance interval_cases intro intros left linarith linear_combination
   mod_cast native_decide nlinarith noncomm_ring norm_cast norm_num norm_num1 obtain omega
   positivity push_cast push_neg rcases refine rel rename_i rfl right ring ring1 ring_nf rintro rw
   rwa set simp simp_all simpa specialize split split_ifs subst symm tauto trans trivial unfold use
   wlog zify`.split(/\s+/),
)

const EXTRA_KEYWORDS = new Set(
  `import open namespace section end variable universe only noncomputable private protected class
   structure inductive axiom set_option attribute ℕ ℤ ℚ ℝ ℂ`.split(/\s+/),
)

/**
 * Finds the parts of a Lean file to colour, in order. This goes by word lists and simple
 * patterns, so it only approximates what Lean itself would say.
 */
export function highlight(text: string): Highlight[] {
  const comments: { start: number; end: number }[] = []
  const tokens = tokenize(text, comments)
  const found: Highlight[] = comments.map((c) => ({ kind: 'comment', ...c }))
  /** Variables and hypotheses declared so far in the current statement. */
  let declared = new Set<string>()

  /** Declares the names in a binder, such as `a b` in `{a b : ℝ}`, whose bracket is at `open`. */
  const declareBinder = (open: number) => {
    let i = open + 1
    while (tokens[i]?.kind === 'ident') i++
    if (tokens[i]?.text !== ':') return
    for (const t of tokens.slice(open + 1, i)) declared.add(t.text)
  }

  tokens.forEach(({ kind, text: word, start, end }, i) => {
    const add = (as: HighlightKind) => found.push({ kind: as, start, end })
    if (kind === 'num') add('constant')
    else if (kind === 'string') add('string')
    else if (kind === 'sym') {
      if (word === '(' || word === '{') declareBinder(i)
    } else {
      if (STATEMENTS.has(word)) declared = new Set()
      if (word === 'have' && tokens[i + 1]?.kind === 'ident') declared.add(tokens[i + 1]!.text)
      if (declared.has(word)) add('variable')
      else if (TACTICS.has(word)) add('tactic')
      else if (KEYWORDS.has(word) || EXTRA_KEYWORDS.has(word)) add('keyword')
    }
  })
  return found.sort((a, b) => a.start - b.start)
}
