/**
 * The fold a turn's own row opens, drawn on the rows it brings back.
 *
 * That row opens no body: the host keeps every member row in the document, takes
 * their layout away with `data-turn-process-hidden`, and drops the attribute from
 * all of them in one commit (the chat bundle's `processHidden`). There is no box to
 * grow, which is why the glide skips this control — a height roll would have to be
 * invented across dozens of unrelated flow items.
 *
 * It can be drawn anyway because the rows are contiguous siblings in one column:
 * clipping each to nought and growing every one of them over the same stretch makes
 * the block they form grow as one, which is the fold. The clip is applied in the
 * commit that shows them, before anything is painted, so the reader never sees them
 * at full height first.
 */

import { subscribeMutations } from '@dsh-smooth-chat/engine/bus'
import { TURN_PROCESS_HIDDEN_ATTRIBUTE } from '@dsh-smooth-chat/contracts/dom'
import { inPagePixels } from '../../shared/page-zoom'
import { foldBeginHeightClip } from './glide/clip'
import { foldRollDuration } from './glide/geometry'

/**
 * The most rows one opening rolls. A long turn brings back dozens, and a roll per
 * row is a layout per row per frame; past this the rows stand as the host drew
 * them, which is what the reader had before the roll existed.
 */
const ROLL_ROWS_LIMIT = 24

/** Watch for a turn's fold opening and roll the rows it brings back. */
export function installTurnRoll() {
  const stopMutations = subscribeMutations(document.body, {
    subtree: true,
    attributes: true,
    attributeFilter: [TURN_PROCESS_HIDDEN_ATTRIBUTE],
    attributeOldValue: true,
    // The clip has to be in place before this commit paints, or the rows are seen
    // at full height for one frame and the roll reads as a flash. A batch big
    // enough to be sliced would otherwise be delivered after the paint.
    beforePaint: true,
  }, (records) => {
    const rows: HTMLElement[] = []
    for (const record of records) {
      // A row that lost the mark is one the fold just showed; one that gained it is
      // the fold closing, and the host takes its layout away in the same commit.
      if (record.oldValue === null) continue
      const row = record.target
      if (!(row instanceof HTMLElement)) continue
      if (row.hasAttribute(TURN_PROCESS_HIDDEN_ATTRIBUTE)) continue
      rows.push(row)
    }
    if (rows.length === 0 || rows.length > ROLL_ROWS_LIMIT) return
    // Read every height before writing any: one layout for the batch, not one per row.
    const heights = rows.map(row => inPagePixels(row.getBoundingClientRect().height))
    let total = 0
    for (const height of heights) total += height
    // One duration for the block, from the block's own height: its rows then grow
    // together and the column below them slides down at a single pace.
    const duration = foldRollDuration(total)
    rows.forEach((row, index) => {
      const height = heights[index]
      if (height === undefined || height < 1) return
      // The clip and the marker the stylesheet reads to keep children at their
      // natural height while the row is shrunk.
      const restore = foldBeginHeightClip(row)
      row.style.height = '0px'
      const roll = row.animate(
        [{ height: '0px' }, { height: `${height}px` }],
        { duration, easing: 'linear', fill: 'none' },
      )
      const settle = () => {
        row.style.height = ''
        restore()
      }
      roll.onfinish = settle
      roll.oncancel = settle
    })
  })
  return () => stopMutations()
}
