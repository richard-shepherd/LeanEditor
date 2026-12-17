import { expect, test } from 'vitest'
import { findLongLines } from '../src/editor/longLines.ts'

const x = (n: number) => 'x'.repeat(n)

test('finds what is past 100 characters', () => {
  expect(findLongLines(`${x(100)}\n${x(103)}\n${x(5)}`, [])).toEqual([{ start: 101, from: 201, to: 204, length: 103 }])
})

test('includes the whole of any maths that crosses the limit', () => {
  expect(findLongLines(x(110), [{ from: 5, to: 10 }, { from: 90, to: 105 }])).toEqual([{ start: 0, from: 90, to: 110, length: 110 }])
  expect(findLongLines(x(110), [{ from: 90, to: 100 }])).toEqual([{ start: 0, from: 100, to: 110, length: 110 }])
})

test('counts characters as Lean does', () => {
  expect(findLongLines('𝓝'.repeat(100), [])).toEqual([])
  expect(findLongLines('𝓝'.repeat(101), [])).toEqual([{ start: 0, from: 200, to: 202, length: 101 }])
})

test('imports and links are allowed to be long', () => {
  expect(findLongLines(`import ${x(100)}\n-- https://${x(100)}`, [])).toEqual([])
})
