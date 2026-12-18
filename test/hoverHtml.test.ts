import { expect, test } from 'vitest'
import { hoverHtml } from '../src/editor/hoverHtml.ts'

test("Lean's signature is coloured, and its documentation is Markdown", () => {
  const html = hoverHtml(['```lean\nNat.add_comm (n m : ℕ) : n + m = m + n\n```', 'Addition is *commutative*.'])
  expect(html).toContain('<span class="lean-keyword">ℕ</span>')
  expect(html).toContain('<em>commutative</em>')
  expect(html.match(/class="lean-hover-part"/g)).toHaveLength(2)
})

test("HTML in Lean's Markdown is shown as text, and scripts can't be linked", () => {
  const html = hoverHtml(['<img src=x onerror=alert(1)> [a](javascript:alert(1)) [b](https://lean-lang.org)'])
  expect(html).not.toContain('<img')
  expect(html).toContain('&lt;img')
  expect(html).not.toContain('href="javascript')
  expect(html).toContain('href="https://lean-lang.org"')
})

test('code in Lean is escaped', () => {
  expect(hoverHtml(['```lean\na < b && c\n```'])).toContain('a &lt; b &amp;&amp; c')
})
