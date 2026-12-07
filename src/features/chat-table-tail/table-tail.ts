import type { HostChatBlock } from '@dsh-smooth-chat/contracts/services'

/**
 * Complete the delimiter row of a table the answer is still writing.
 *
 * The host freezes a block only after the blank line that ends it, and renders
 * the rest of the tail from the raw text every batch. A table's header row is a
 * paragraph until its delimiter row is complete, so for as long as the answer
 * pauses there the reader watches `| a | b |` instead of a table.
 *
 * The delimiter is written, or rewritten, on every batch until the model's own
 * one is complete. Appending alone would flicker: the batch that carries `|`
 * or `|---` is a paragraph again, so the reader would see table, paragraph,
 * table. Handing over a complete row keeps it a table for all of them, and the
 * rewrite costs one line of the host's tail reparse — the same work every batch
 * already does before the block is frozen.
 *
 * A wrong column count fails closed: GFM then reads the lines as a paragraph,
 * which is exactly what the reader saw before this ran.
 */

/** One table row: a line that opens and closes with a pipe. */
const ROW = /^\s*\|.*\|\s*$/
/** What a delimiter row is made of, complete or not: the markdown one may still be typing. */
const DELIMITER_CHARS = /^\s*\|[\s:|-]*$/

/**
 * Add or complete the delimiter row a header row is waiting for.
 *
 * @param text - one text block's markdown source.
 * @returns the same string when the last block is not a header row, or the
 *     delimiter row under it is already complete.
 */
export function completeTableTail(text: string): string {
  const lines = text.split('\n')
  let start = lines.length - 1
  while (start >= 0 && lines[start].trim() !== '') start -= 1
  const block = lines.slice(start + 1)
  // A third line means the delimiter row is done and a body row is arriving.
  if (block.length < 1 || block.length > 2) return text
  const header = block[0]
  if (!ROW.test(header)) return text
  const columns = header.trim().slice(1, -1).split('|').length
  const delimiter = '|' + '---|'.repeat(columns)
  const existing = block[1]
  // No delimiter yet: append it, so the next batch still only appends.
  if (existing === undefined) return text + '\n' + delimiter
  // The model's own row is incomplete, or already right: either way the reader
  // gets the complete one, and the next batch overwrites it in place.
  if (!DELIMITER_CHARS.test(existing) || existing.trim() === delimiter) return text
  return lines.slice(0, -1).join('\n') + '\n' + delimiter
}

/**
 * Complete every text block of a step that is still being written.
 *
 * @param blocks - the step's blocks, as the host publishes them.
 * @param status - the step's status; anything but `running` is left alone so a
 *     settled answer never turns one literal row into a one-row table.
 * @returns the same array when nothing changed, so a memoised view keeps its identity.
 */
export function completeRunningBlocks<T extends HostChatBlock>(
  blocks: readonly T[],
  status: string,
): readonly T[] {
  if (status !== 'running') return blocks
  let next: T[] | null = null
  for (const [index, block] of blocks.entries()) {
    if (block.kind !== 'text') continue
    const text = (block as T & { text?: unknown }).text
    if (typeof text !== 'string') continue
    const completed = completeTableTail(text)
    if (completed === text) continue
    next ??= [...blocks]
    next[index] = { ...block, text: completed }
  }
  return next ?? blocks
}
