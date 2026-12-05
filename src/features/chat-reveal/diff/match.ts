import { CHAT_REVEAL_LOCAL_REWRITE_LIMIT, CHAT_REVEAL_REWRITE_DIFF_BUDGET } from '../reveal-params'

/** A stretch of the batch's text, in offsets of the whole answer. */
export interface RevealRange {
  readonly start: number
  readonly end: number
}

/**
 * Which characters of a rewritten stretch are new, by a bottom-up
 * common-subsequence table walked back from its corner.
 *
 * @returns one flag per character of `next` (1 matches the old text, 0 is
 *     new), or null when the batch rewrote the stretch rather than closing a
 *     marker: nothing matched, or more than the local limit did not.
 */
export function matchedCharacters(previous: string, next: string): Uint8Array | null {
  // The table is (previous + 1) x (next + 1) Uint16 entries, so its size is the
  // product of the two lengths. On a long answer a rewrite of a few thousand
  // characters is millions of entries, allocated and walked in one task: that is
  // the pause a reader hears as the stream stopping. The callers already refuse
  // a middle past CHAT_REVEAL_REWRITE_DIFF_BUDGET, but that product only bounds
  // the middles, not this allocation; the same budget is checked here, before a
  // cell is allocated.
  if ((previous.length + 1) * (next.length + 1) > CHAT_REVEAL_REWRITE_DIFF_BUDGET * CHAT_REVEAL_REWRITE_DIFF_BUDGET) return null
  const matched = new Uint8Array(next.length)
  // A bottom-up common-subsequence length table, walked back to decide which
  // new characters match the old text.
  const columns = next.length + 1
  const lengths = new Uint16Array((previous.length + 1) * columns)
  for (let row = previous.length - 1; row >= 0; row -= 1) {
    for (let column = next.length - 1; column >= 0; column -= 1) {
      const sameCharacter = previous.charCodeAt(row) === next.charCodeAt(column)
      lengths[row * columns + column] = sameCharacter
        ? (lengths[(row + 1) * columns + column + 1] ?? 0) + 1
        : Math.max(lengths[(row + 1) * columns + column] ?? 0, lengths[row * columns + column + 1] ?? 0)
    }
  }
  let matchedCount = 0
  let row = 0
  let column = 0
  while (row < previous.length && column < next.length) {
    if (previous.charCodeAt(row) === next.charCodeAt(column)) {
      matched[column] = 1
      matchedCount += 1
      row += 1
      column += 1
      continue
    }
    // Walk towards the larger table value.
    const skipOldRow = lengths[(row + 1) * columns + column] ?? 0
    const skipNewColumn = lengths[row * columns + column + 1] ?? 0
    const advanceOldRow = skipOldRow >= skipNewColumn
    if (advanceOldRow) row += 1
    if (!advanceOldRow) column += 1
  }
  if (matchedCount === 0 || next.length - matchedCount > CHAT_REVEAL_LOCAL_REWRITE_LIMIT) return null
  return matched
}

/**
 * The new characters as stretches: consecutive unmatched characters merge
 * into one, and each stretch is shifted into the answer's own offsets.
 */
export function addedCharacterRanges(matched: Uint8Array, prefix: number): RevealRange[] {
  const ranges: RevealRange[] = []
  let rangeStart = -1
  for (let index = 0; index < matched.length; index += 1) {
    if (matched[index] === 1) {
      if (rangeStart >= 0) ranges.push({ start: rangeStart + prefix, end: index + prefix })
      rangeStart = -1
      continue
    }
    if (rangeStart < 0) rangeStart = index
  }
  if (rangeStart >= 0) ranges.push({ start: rangeStart + prefix, end: matched.length + prefix })
  return ranges
}
