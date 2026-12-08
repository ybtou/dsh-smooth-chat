/**
 * The stream's own clock: how much of what has arrived may be on the screen.
 *
 * A host renders the tail of an answer from the text it was handed, and the model
 * delivers that text in bursts: nothing for a second, then four hundred
 * characters. Drawn on arrival, the reader sees a freeze and then a wall — the
 * pause they report is the gap, and the jump is the burst catching up in one
 * frame.
 *
 * Handing over a prefix instead decouples the two: the screen advances on its own
 * frames, and a gap in delivery is covered by the reserve already in hand. The
 * step is an even pace, so a burst arrives as a sweep rather than as a wall; the
 * pace rises with the reserve once that reserve is larger than the sweep covers,
 * which is what keeps a long burst from falling behind for good.
 *
 * Ported from dsh-stream-focus (MIT): src/client/pacing.ts, `nextRevealLength`.
 */

/** The longest frame the step counts as: a stalled frame must not dump the reserve. */
const MAX_FRAME_MS = 32
/** One nominal frame at 60 Hz. */
const FRAME_MS = 1000 / 60
/**
 * The reserve's decay time: past a hundred characters the step becomes this share
 * of what is left per millisecond, so the reserve shrinks by about 63% every
 * 400ms instead of growing without bound. Measured: a wall of 10000 characters
 * drains in 2.1s, one of 400 in 850ms.
 */
const RESERVE_BUDGET_MS = 400
/**
 * The pace a reserve is handed over at: one character every 4 ms, about five a
 * frame.
 *
 * A step proportional to what is left (the shape this replaced) hands over half of
 * a 120-character answer in three frames, and the reveal can only stagger one
 * character per step, so a batch that size lands as one block. Measured on that
 * answer: 21, 17, 14, 12, 10 characters in the first five frames, and 17
 * characters sharing a single step. An even pace gives the reveal batches it can
 * stagger, and a short answer reads as a sweep: five a frame, half of it on
 * screen after 183ms.
 */
const SWEEP_MS_PER_CHAR = 4

/**
 * How much of the text may be shown after one frame.
 *
 * @param current - UTF-16 length already on the screen.
 * @param target - UTF-16 length that has arrived.
 * @param elapsedMs - the frame's own duration, clamped so a stall does not become
 *     a burst: the whole point of the reserve is that the screen cannot jump.
 * @returns the next length to show; never past `target`, never behind `current`.
 */
export function nextRevealLength(current: number, target: number, elapsedMs = FRAME_MS): number {
  if (current >= target) return target
  const back = target - current
  const elapsed = Math.min(elapsedMs, MAX_FRAME_MS)
  const step = Math.max(1, Math.ceil(elapsed / SWEEP_MS_PER_CHAR), Math.ceil((back * elapsed) / RESERVE_BUDGET_MS))
  return Math.min(target, current + step)
}

/**
 * Cut a length so it never lands inside a surrogate pair.
 *
 * Half a pair is a replacement glyph for one frame, which is a flash in exactly
 * the place this feature is trying to make calm.
 *
 * @param text - the text the length indexes into.
 * @param length - the length to cut to.
 * @returns `length`, or one less when it splits a pair.
 */
export function safeCut(text: string, length: number): number {
  if (length <= 0) return 0
  if (length >= text.length) return text.length
  const high = text.charCodeAt(length - 1)
  const low = text.charCodeAt(length)
  const splitsPair = high >= 0xd800 && high <= 0xdbff && low >= 0xdc00 && low <= 0xdfff
  return splitsPair ? length - 1 : length
}

/** How many text characters a step of blocks carries. */
export function textLength<T extends { kind: string }>(blocks: readonly T[]): number {
  let total = 0
  for (const block of blocks) {
    const text = (block as T & { text?: unknown }).text
    if (typeof text === 'string') total += text.length
  }
  return total
}

/**
 * The blocks to draw when only `revealed` characters may be on the screen.
 *
 * Always a prefix of what the host was handed, so the host's incremental
 * markdown parser keeps its append-only assumption: a block is shortened or
 * dropped, never rewritten.
 *
 * @param blocks - the step's blocks as the host published them.
 * @param revealed - how many text characters may be shown.
 * @returns the same array when every character fits, else the cuts.
 */
export function revealPrefix<T extends { kind: string }>(blocks: readonly T[], revealed: number): readonly T[] {
  if (textLength(blocks) <= revealed) return blocks
  let left = revealed
  const kept: T[] = []
  for (const block of blocks) {
    const text = (block as T & { text?: unknown }).text
    if (typeof text !== 'string') {
      kept.push(block)
      continue
    }
    if (left <= 0) continue
    if (text.length <= left) {
      kept.push(block)
      left -= text.length
      continue
    }
    kept.push({ ...block, text: text.slice(0, safeCut(text, left)) })
    left = 0
  }
  return kept
}
