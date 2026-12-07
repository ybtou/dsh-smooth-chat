import assert from 'node:assert/strict'
import test from 'node:test'
import { addedCharacterRanges, matchedCharacters } from '../src/features/chat-reveal/diff/match.ts'
import { commonPrefix, commonSuffix } from '../src/features/chat-reveal/diff/text.ts'
import type { RevealSnapshot, RevealTextEntry } from '../src/features/chat-reveal/reveal-params.ts'

/** One text node's slice of the answer; the node is only ever compared by identity. */
const entry = (node: object, start: number, data: string) => ({ node, start, data }) as unknown as RevealTextEntry
const snapshot = (length: number, entries: RevealTextEntry[]) => ({ length, entries }) as RevealSnapshot

const NODE_A = {}
const NODE_B = {}

/**
 * The alignment table is (old + 1) x (new + 1) Uint16 cells, so its size is the
 * product of two lengths. On a long answer a mid-text rewrite of a few thousand
 * characters would allocate millions of cells and walk them in one task, which
 * is the pause a reader hears as the stream stopping. The budget is checked
 * before a cell exists, and the answer is 'no alignment' rather than a guess.
 */
test('a rewrite too large to align is refused before the table is allocated', () => {
  const oldText = 'a'.repeat(3000)
  const newText = 'b'.repeat(3000)
  // 3001 x 3001 cells: past the budget, so null without allocating 9 megacells.
  assert.equal(matchedCharacters(oldText, newText), null)
  // A small rewrite still aligns: the bound must not disable the feature.
  assert.notEqual(matchedCharacters('abc', 'abd'), null)
})

test('an append leaves the whole old text as the prefix', () => {
  const previous = snapshot(3, [entry(NODE_A, 0, 'abc')])
  const entries = [entry(NODE_A, 0, 'abc'), entry(NODE_B, 3, 'de')]
  assert.equal(commonPrefix(previous, entries), 3)
})

test('a replaced node still carries its shared characters into the prefix', () => {
  // The host rewrites the block it is still writing: one node out, one in, with
  // the text carried over. Stopping at the new node identity made the whole tail
  // look rewritten, the diff budget dropped it, and that answer never faded —
  // the summary output the reader reported as jumping.
  const previous = snapshot(3, [entry(NODE_A, 0, 'abc')])
  const entries = [entry(NODE_B, 0, 'abcde')]
  assert.equal(commonPrefix(previous, entries), 3)
})

test('a rewritten middle gives a prefix that stops where the text diverges', () => {
  const previous = snapshot(6, [entry(NODE_A, 0, 'abcdef')])
  const entries = [entry(NODE_A, 0, 'abXYef')]
  assert.equal(commonPrefix(previous, entries), 2)
})

test('no previous snapshot means no prefix', () => {
  assert.equal(commonPrefix(undefined, [entry(NODE_A, 0, 'abc')]), 0)
})

test('the suffix is the untouched tail of a middle change', () => {
  // A marker closed inside the block: the front and the back are the same text.
  const previous = snapshot(6, [entry(NODE_A, 0, 'abcdef')])
  const entries = [entry(NODE_A, 0, 'abcXYZdef')]
  assert.equal(commonPrefix(previous, entries), 3)
  assert.equal(commonSuffix(previous, entries, 3), 3)
})

test('a suffix never reaches into the prefix', () => {
  // A pure append: the prefix already covers the whole old text, so there is
  // nothing left of it to be a suffix.
  const previous = snapshot(6, [entry(NODE_A, 0, 'abcdef')])
  const entries = [entry(NODE_A, 0, 'abcdefgh')]
  assert.equal(commonSuffix(previous, entries, 6), 0)
})

test('a small close marks exactly the characters that were added', () => {
  const matched = matchedCharacters('hello world', 'hello world!!')
  assert.notEqual(matched, null)
  assert.deepEqual(addedCharacterRanges(matched!, 0), [{ start: 11, end: 13 }])
})

test('a stretch rewritten wholesale is refused rather than aligned', () => {
  // Nothing in common: a block replaced, not a marker closed.
  assert.equal(matchedCharacters('abcdefghij', 'XXXXXXXXXX'), null)
})

test('consecutive added characters merge into one stretch, offset by the prefix', () => {
  const matched = new Uint8Array([1, 0, 0, 1, 0])
  assert.deepEqual(addedCharacterRanges(matched, 10), [
    { start: 11, end: 13 },
    { start: 14, end: 15 },
  ])
})

test('nothing added means no stretches at all', () => {
  assert.deepEqual(addedCharacterRanges(new Uint8Array([1, 1, 1]), 0), [])
})
