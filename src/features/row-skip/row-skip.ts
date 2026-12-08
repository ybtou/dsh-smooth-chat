import { FLOW_KIND_ATTRIBUTE, STREAMING_ATTRIBUTE, STREAMING_SELECTOR } from '@dsh-smooth-chat/contracts/dom'
import { batchAdditions, observeMatches, observeSize, subscribeMutations } from '@dsh-smooth-chat/engine/bus'
import { conversationScroller } from '@dsh-smooth-chat/engine/chat-dom'
import { requestFrame } from '@dsh-smooth-chat/engine/frame'
import { createRowHeightCache, rowHeightKey } from './row-heights'

/**
 * Which of the conversation's rows the stylesheet may skip (row-skip.css).
 *
 * A row arriving is laid out at its real size by the frame that follows, and
 * `contain-intrinsic-size: auto` remembers that height; the mark goes on the
 * frame after, and only then may the row be skipped, standing at the height it
 * really has. A change of the column's width rewraps every row, so every mark
 * comes off, every row is laid out once at the new width, and the marks go back.
 * A width that is still moving — a sidebar opening or closing, a divider dragged,
 * a window resized — is not the layout the rows will be laid out at: the relay
 * waits for the width to stand still, so the moving column costs the transcript
 * one relay instead of one per report.
 *
 * A row the engine has seen before — the same messages mounted again on a
 * session switch — carries the height it had last time before its first layout
 * of this mount: row-heights.ts holds it, the batch that mounts the row marks
 * it before the page lays anything out, and the stylesheet skips it from the
 * first frame. Without that, a switch lays every row of a long transcript out
 * only to skip it afterwards, which is the expensive half of the switch. A
 * height holds only for the layout it was taken at, so a change of the column's
 * width or of the interface text's size drops every one of them.
 *
 * A row under a `hidden` element (a folded process group's body, a folded
 * turn's members) has no layout to remember, so it carries no mark: one marked
 * there would open at the fallback height, and the fold glide would measure
 * that height and roll the door to it. Every `hidden` flip takes the marks
 * off the rows under it, and a row is marked only while it is rendered.
 */

/** The mark a row carries once it has been laid out at its real size. */
const LAID_OUT_ATTR = 'data-dsh-claude-laid-out'

/** The mark a row carries when the height it was last mounted at is written on it: the stylesheet may skip it from its first layout. */
const ROW_HEIGHT_ATTR = 'data-dsh-claude-row-height'

/** Every flow row the host draws, whatever its kind. */
const ROW_SELECTOR = `[${FLOW_KIND_ATTRIBUTE}]`

/** How long the column's width stands still before every row is relayed: a width still moving is not the layout the rows will be laid out at. */
const WIDTH_SETTLE_MS = 140

/** How long the root text size read stands: reading it is a forced style resolution, and a streamed chunk asks every batch. */
const ROOT_TEXT_TTL_MS = 500

export function install() {
  const rows = observeMatches<HTMLElement>(ROW_SELECTOR)
  /** Rows that have not yet been through a layout without the mark. */
  let waiting = new Set<HTMLElement>()
  let cancelFrame: (() => void) | null = null
  /** The scroller whose width is heard, its subscription, and the width last reported. */
  let scroller: Element | null = null
  let stopWidth: (() => void) | null = null
  let width = 0
  /** The pending relay of a width that has not stood still yet. */
  let settleTimer: number | null = null
  /** The heights rows were last laid out at, and the layout those heights hold for. */
  const heights = createRowHeightCache()
  /** The rows each batch brought, shared by the two arrival subscriptions that ask. */
  const rowsByBatch = new WeakMap<ReturnType<typeof batchAdditions>, HTMLElement[]>()
  let layoutSignature = ''
  /** The root text size last read, and when it was read: see rootTextSize. */
  let rootText = 0
  let rootTextAt = 0

  /**
   * The page's root text size: a change of it rewraps every row.
   *
   * Read at most once per ROOT_TEXT_TTL_MS. The batch that carries a streamed
   * character asks for the signature on every chunk, and getComputedStyle on
   * the document's root is a forced style resolution: it runs the page's stale
   * style through inside that chunk, on top of whatever the host's own render
   * already costs. The interface's text size moves when the reader changes it,
   * which half a second notices soon enough.
   */
  const rootTextSize = () => {
    const at = performance.now()
    if (rootText !== 0 && at - rootTextAt < ROOT_TEXT_TTL_MS) return rootText
    const size = Number.parseFloat(window.getComputedStyle(document.documentElement).fontSize)
    rootText = Number.isFinite(size) ? size : 0
    rootTextAt = at
    return rootText
  }

  /** The things a kept height stands for: the column's width and the root text's size. */
  const currentSignature = () => `${Math.round(width)}|${rootTextSize()}`

  /** A kept height holds only for the layout it was taken at. */
  const syncSignature = () => {
    const next = currentSignature()
    if (next === layoutSignature) return
    layoutSignature = next
    heights.clear()
  }

  /** Take the mark and the kept height off a row whose layout is about to change. */
  /**
   * A row nested inside another flow row — a process group's member — relies on its
   * outer row for skipping. Skipping it independently changes the height it takes on
   * reveal, because the inner box stops collapsing margins with the outer one.
   *
   * Ported from dsh-claude-style #571, which fixed exactly this.
   */
  const isNested = (row: Element) => (row.parentElement?.closest(ROW_SELECTOR) ?? null) !== null

  const unmark = (row: Element) => {
    row.removeAttribute(LAID_OUT_ATTR)
    row.removeAttribute(ROW_HEIGHT_ATTR)
    if (row instanceof HTMLElement) row.style.removeProperty('contain-intrinsic-size')
  }

  /**
   * Mark a row the cache already holds the height of, before its first layout.
   * @returns whether the row was marked.
   */
  const applyCached = (row: HTMLElement) => {
    if (isNested(row)) return false
    if (row.hasAttribute(LAID_OUT_ATTR)) return false
    const key = rowHeightKey(row)
    if (key === null) return false
    const height = heights.get(key)
    if (height === undefined) return false
    row.style.setProperty('contain-intrinsic-size', `auto ${height}px`)
    row.setAttribute(ROW_HEIGHT_ATTR, '')
    row.setAttribute(LAID_OUT_ATTR, '')
    return true
  }

  /**
   * Mark the rows waiting now, two frames on: the first frame's layout is the one
   * that lays them out unmarked, and the mark lands before the second frame's.
   * A row arriving in between waits for the next round.
   */
  const schedule = () => {
    if (cancelFrame !== null || waiting.size === 0) return
    cancelFrame = requestFrame({
      write() {
        const queued = waiting
        waiting = new Set()
        /** The queued rows that were rendered, read before any mark is written. */
        let laidOut: HTMLElement[] = []
        /** The height each was laid out at, read in the same read phase. */
        const laidOutHeights = new Map<HTMLElement, number>()
        cancelFrame = requestFrame({
          read() {
            // A row under a hidden element waits for the flip that shows it. A
            // row the stylesheet is skipping waits too: its box is the placeholder
            // it was given, and taking that for the row's height would stand every
            // later mount at the placeholder's size.
            laidOut = [...queued].filter(row => row.isConnected && row.checkVisibility({ contentVisibilityAuto: true }))
            for (const row of laidOut) laidOutHeights.set(row, row.getBoundingClientRect().height)
          },
          write() {
            cancelFrame = null
            for (const row of laidOut) {
              // A row that is still receiving characters is not marked at all:
              // the stylesheet would skip a subtree that changes on every batch,
              // which buys nothing (the row is on screen, it is being written)
              // and costs the browser a relevance check per batch. The mark
              // arrives when data-streaming goes (onStreamingFlip).
              if (row.querySelector(STREAMING_SELECTOR) !== null) continue
              row.setAttribute(LAID_OUT_ATTR, '')
            }
            for (const [row, height] of laidOutHeights) {
              if (row.querySelector(STREAMING_SELECTOR) !== null) continue
              if (!Number.isFinite(height) || height <= 0) continue
              const key = rowHeightKey(row)
              if (key !== null) heights.set(key, height)
              // Pin the measured height on the row itself, so row-skip.css:26
              // may skip rows that :20 excludes — above all a closed turn's
              // final answer row (assistant-step without data-turn-process-member),
              // whose whole markdown subtree would otherwise join every batch's
              // reflow. The value is the height just read, so writing it shifts
              // nothing.
              row.style.setProperty('contain-intrinsic-size', `auto ${height}px`)
              row.setAttribute(ROW_HEIGHT_ATTR, '')
            }
            schedule()
          },
        })
      },
    })
  }

  /** A `hidden` flip: the rows at and under the element lose their marks and wait for a layout. */
  const onHiddenFlip = (records: MutationRecord[]) => {
    for (const record of records) {
      const target = record.target
      if (!(target instanceof HTMLElement)) continue
      const under = target.matches(ROW_SELECTOR) ? [target, ...target.querySelectorAll<HTMLElement>(ROW_SELECTOR)] : target.querySelectorAll<HTMLElement>(ROW_SELECTOR)
      for (const row of under) {
        unmark(row)
        waiting.add(row)
      }
    }
    schedule()
  }

  /** Every row's mark comes off and every row waits for a layout of its own again. */
  const relayAll = () => {
    for (const row of rows.all()) {
      unmark(row)
      waiting.add(row)
    }
    heights.clear()
    schedule()
  }

  /**
   * Relay once the column's width stands still. A sidebar opening or closing
   * reports a new width on every frame of its animation; relaying each report
   * lays the whole transcript out again per frame, so a conversation pays its
   * size for a column that has not arrived at its width yet.
   */
  const relayWhenSettled = () => {
    if (settleTimer !== null) window.clearTimeout(settleTimer)
    settleTimer = window.setTimeout(() => {
      settleTimer = null
      relayAll()
    }, WIDTH_SETTLE_MS)
  }

  /**
   * Hear the conversation scroller's width; a session switch replaces it. Its
   * first report is the width as it stands, which changes nothing.
   */
  const followWidth = () => {
    const next = conversationScroller()
    if (next === scroller) return
    if (stopWidth !== null) stopWidth()
    stopWidth = null
    // A pending relay heard the tree that left; the width signature decides
    // whether this mount's kept heights still hold.
    if (settleTimer !== null) {
      window.clearTimeout(settleTimer)
      settleTimer = null
    }
    scroller = next
    // The width a replaced scroller reports is the one the page had: a session
    // switch does not change it, so the kept heights still hold.
    if (next === null) return
    stopWidth = observeSize(next, (entries) => {
      const size = entries[entries.length - 1].borderBoxSize
      const inline = size !== undefined && size.length > 0 ? size[0].inlineSize : entries[entries.length - 1].contentRect.width
      const previous = width
      width = inline
      if (previous === 0) {
        // Heights recorded before the first report are real layouts at this width.
        layoutSignature = currentSignature()
        return
      }
      if (Math.abs(inline - previous) >= 0.5) relayWhenSettled()
    })
  }

  /** The rows that arrived without the mark wait for their first layout. */
  const collect = () => {
    followWidth()
    syncSignature()
    for (const row of rows.all()) {
      if (isNested(row)) {
        unmark(row)
        continue
      }
      if (applyCached(row)) continue
      if (!row.hasAttribute(LAID_OUT_ATTR)) waiting.add(row)
    }
    schedule()
  }

  /**
   * The rows one batch brought, gathered once. Two subscriptions hear the same
   * batch — the one that marks what the cache already holds before paint, and
   * the one that queues the rest — and each used to walk every added subtree
   * for `[data-chat-flow-kind]` on its own. The batch's additions are already
   * one shared object (bus/additions), so the rows found in them are shared
   * with the same scope.
   */
  const rowsOf = (records: MutationRecord[]) => {
    const additions = batchAdditions(records)
    const known = rowsByBatch.get(additions)
    if (known !== undefined) return known
    const found: HTMLElement[] = []
    for (const node of additions.added) {
      if (!(node instanceof HTMLElement)) continue
      if (node.matches(ROW_SELECTOR)) found.push(node)
      for (const row of node.querySelectorAll<HTMLElement>(ROW_SELECTOR)) found.push(row)
    }
    const rows = [...new Set(found)]
    rowsByBatch.set(additions, rows)
    return rows
  }

  /**
   * A batch's additions are the rows to wait for. The registry's own change
   * callback fires on removals too, and a conversation that streams replaces
   * nodes constantly: re-reading every row for one that left is the page's
   * size paid on every batch.
   */
  const onArrivals = (records: MutationRecord[]) => {
    // A row that already carries the mark was laid out once at this width; the
    // stylesheet skips it from its first frame, so a second wait would only
    // schedule a frame to learn what the attribute already says (upstream 573b1f7).
    let added = false
    for (const row of rowsOf(records)) {
      if (isNested(row)) {
        unmark(row)
        continue
      }
      if (row.hasAttribute(LAID_OUT_ATTR)) continue
      waiting.add(row)
      added = true
    }
    followWidth()
    if (added) schedule()
  }

  /**
   * The rows a batch mounts that the engine has already laid out once carry
   * their height from that mount. This runs before paint, so the batch's first
   * layout reads the mark; a row the cache does not hold waits for its own
   * layout through `onArrivals` as before.
   */
  const onCachedArrivals = (records: MutationRecord[]) => {
    if (heights.size === 0) return
    syncSignature()
    for (const row of rowsOf(records)) {
      if (isNested(row)) {
        unmark(row)
        continue
      }
      applyCached(row)
    }
  }

  /**
   * A row that finished streaming needs a fresh measurement. The one it got
   * while characters were still arriving skipped its height (`schedule`'s
   * write), so it never got the mark that lets the stylesheet skip it — and a
   * closed turn's final answer row then joins every later batch's reflow with
   * its whole markdown subtree. So the mark comes off when the stream starts
   * (a row that was laid out as an empty shell must not be skipped while it is
   * being written into) and the row is queued again when it ends.
   */
  const onStreamingFlip = (records: MutationRecord[]) => {
    for (const record of records) {
      if (record.type !== 'attributes') continue
      const target = record.target
      if (!(target instanceof Element)) continue
      const row = target.closest<HTMLElement>(ROW_SELECTOR)
      if (row === null) continue
      unmark(row)
      if (target.hasAttribute(STREAMING_ATTRIBUTE)) continue
      waiting.add(row)
    }
    schedule()
  }

  const stopHidden = subscribeMutations(document.body, { subtree: true, attributes: true, attributeFilter: ['hidden'] }, onHiddenFlip)
  const stopArrivals = subscribeMutations(document.body, { subtree: true, childList: true }, onArrivals)
  const stopCachedArrivals = subscribeMutations(document.body, { subtree: true, childList: true, beforePaint: true }, onCachedArrivals)
  const stopStreaming = subscribeMutations(document.body, { subtree: true, attributes: true, attributeFilter: [STREAMING_ATTRIBUTE] }, onStreamingFlip)
  collect()

  return () => {
    stopHidden()
    stopArrivals()
    stopCachedArrivals()
    stopStreaming()
    if (stopWidth !== null) stopWidth()
    if (settleTimer !== null) window.clearTimeout(settleTimer)
    if (cancelFrame !== null) cancelFrame()
    for (const row of rows.all()) unmark(row)
    rows.release()
  }
}
