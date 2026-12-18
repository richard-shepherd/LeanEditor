/** Lean's hover info, which is Markdown, as HTML for the page. */
import MarkdownIt from 'markdown-it'
import { highlight } from '../core/highlight.ts'

const isLean = (lang: string) => lang === '' || lang === 'lean' || lang === 'lean4'

/**
 * Raw HTML in Lean's Markdown is shown as text (`html: false`), and markdown-it refuses links such as
 * `javascript:`, so nothing Lean sends can run in the page. Lean code is coloured as in the editor.
 */
const markdown = new MarkdownIt({ html: false, linkify: false, highlight: (code, lang) => (isLean(lang) ? colourLean(code) : '') })

const escape = (text: string) => text.replace(/[&<>"]/g, (c) => `&${{ '&': 'amp', '<': 'lt', '>': 'gt', '"': 'quot' }[c]};`)

/** Lean code with our colours, as escaped HTML. */
function colourLean(code: string): string {
  let html = ''
  let done = 0
  for (const span of highlight(code)) {
    if (span.start < done) continue
    html += `${escape(code.slice(done, span.start))}<span class="lean-${span.kind}">${escape(code.slice(span.start, span.end))}</span>`
    done = span.end
  }
  return html + escape(code.slice(done))
}

/** The HTML for Lean's hover contents: a section each, as VS Code shows them. */
export function hoverHtml(contents: string[]): string {
  return contents.map((part) => `<div class="lean-hover-part">${markdown.render(part)}</div>`).join('')
}
