import { requestFrame } from '@dsh-smooth-chat/engine/frame'
import { revealEntryAt } from './reveal-text'
import {

  CHAT_REVEAL_HIDDEN_GAP_MS,
  CHAT_REVEAL_MS,
  CHAT_REVEAL_NOMINAL_FRAME_MS,
  CHAT_REVEAL_SLOW_FRAME_MS,
  CHAT_REVEAL_SLOW_FRAME_RUN,
  CHAT_REVEAL_STEPS,
  CHAT_REVEAL_YIELD_MS,
} from './reveal-params'
import { profileSink, profiling } from '@dsh-smooth-chat/engine/profiler'
import type { RevealRun, RevealState } from './reveal-params'
import type { RunColourPublisher } from './reveal-colour'

/** What the paint loop needs from the rest of the engine: the step table and the colour publisher. */
interface RevealPaintHooks {
  clearHighlights: () => void
  showStep: (step: number, ranges: StaticRange[]) => void
  /** Add to a step's segments without dropping the ones already drawn there. */
  addStep: (step: number, ranges: StaticRange[]) => void
  runColour: RunColourPublisher
}

/**
 * The frame loop, with the engine's timestamps in `state`.
 *
 * @param state - the engine's state; this module owns the frame timestamps in it.
 * @param hooks - the step table and the colour publisher.
 * @returns paint.
 */
export function createRevealPainter(state: RevealState, hooks: RevealPaintHooks) {
  const { addStep, clearHighlights, runColour, showStep } = hooks

  /** The segment each step has already drawn this frame; a following segment that touches it is merged in. */
  const drawn: ({ node: Text, start: number, end: number } | null)[] = new Array(CHAT_REVEAL_STEPS).fill(null)
  /** This frame's segments, by step. */
  const buckets: { node: Text, start: number, end: number }[][] = []
  for (let step = 0; step < CHAT_REVEAL_STEPS; step += 1) buckets.push([])

  /** The stretch each step drew last, so a step that did not move is not drawn again. */
  const drawnSpans: ({ node: Text, start: number, end: number }[] | null)[] = new Array(CHAT_REVEAL_STEPS).fill(null)

  /** Forget what the table holds: it was just cleared, so every step must be drawn again. */
  const forgetDrawn = () => {
    for (let step = 0; step < CHAT_REVEAL_STEPS; step += 1) drawnSpans[step] = null
  }

  /**
   * Whether two segment lists cover the same stretch of the same nodes.
   *
   * A segment is rebuilt every frame, so identity says nothing; what the highlight
   * holds is the text between two offsets in one node, and that is what is compared.
   */
  const sameSpans = (previous: readonly { node: Text, start: number, end: number }[] | null, next: readonly { node: Text, start: number, end: number }[]) => {
    if (previous === null || previous.length !== next.length) return false
    for (let index = 0; index < next.length; index += 1) {
      const was = previous[index]
      const now = next[index]
      if (was === undefined || now === undefined) return false
      if (was.node !== now.node || was.start !== now.start || was.end !== now.end) return false
    }
    return true
  }

  /**
   * The main thread is full: the segments in hand are settled, and new
   * characters arrive at full strength for a while.
   *
   * The fade would not paint smoothly anyway — every step would sit for tens
   * of milliseconds — and its per-frame work is stacked on top of whatever is
   * already slow. Giving way is better: the text still arrives, it just skips
   * the fade.
   */
  const revealYield = () => {
    state.yieldUntil = performance.now() + CHAT_REVEAL_YIELD_MS
    state.slowFrames = 0
    state.lastFrameAt = 0
    state.liveRuns.length = 0
    clearHighlights()
    forgetDrawn()
  }

  /** Queue the next paint frame. */
  const scheduleFrame = () => {
    state.cancelPaintFrame = requestFrame({
      write(now) {
        paint(now, true)
      },
    })
  }

  /**
   * Repaint every live segment at its age's step, then queue the next frame.
   * @param now - this frame's timestamp.
   * @param fromFrame - called by a paint frame rather than by the synchronous
   *     repaint a scan does: only these gaps say whether the main thread is busy.
   * @param fresh - the segments this scan just created. Given, only those are
   *     drawn and the rest of the table is left as the last paint left it: a
   *     segment's step only moves with time, and the frame this scan scheduled
   *     draws the whole table again. The scan runs inside the host's own
   *     commit task, so the work it does there is the work that lengthens that
   *     task — a batch of two characters should not rebuild a table of sixty.
   */
  const paint = (now: number, fromFrame: boolean, fresh?: readonly RevealRun[]) => {
    if (!profiling()) return paintInner(now, fromFrame, fresh)
    const startedAt = performance.now()
    try { return paintInner(now, fromFrame, fresh) } finally { profileSink.paint(performance.now() - startedAt) }
  }

  const paintInner = (now: number, fromFrame: boolean, fresh?: readonly RevealRun[]) => {
    state.cancelPaintFrame = null
    if (state.liveRuns.length === 0) {
      clearHighlights()
      forgetDrawn()
      return
    }
    /** The segments to draw now; null means the whole table. */
    const only = fresh === undefined ? null : new Set(fresh)
    // A scan paints synchronously the moment it queues its characters, and the
    // frame it then scheduled lands in that same rendering step: the segments'
    // ages have moved by less than one step, so the second pass draws the same
    // picture while rebuilding every Range and the whole highlight set. On a
    // long answer that is thousands of Ranges twice per frame, and it is work
    // this plugin adds on top of the host's own. Skipped here — the loop stays
    // alive by scheduling the next frame.
    const lastPaintAt = state.lastFrameAt
    if (fromFrame && lastPaintAt !== 0 && Math.abs(now - lastPaintAt) < CHAT_REVEAL_NOMINAL_FRAME_MS / 2) {
      scheduleFrame()
      return
    }
    // No frame was drawn in a long gap — a hidden page stops rAF, and a busy
    // main thread skips frames while performance.now() keeps running. The
    // undrawn stretch is subtracted from every segment's age so they continue
    // their own fade after the page comes back, rather than all expiring in
    // one frame.
    const previousFrameAt = lastPaintAt
    state.lastFrameAt = now
    const gap = previousFrameAt === 0 ? 0 : now - previousFrameAt
    // Several slow frames in a row are a full main thread, not one long task:
    // give way. A multi-second blank is a hidden page — nobody is watching,
    // which is not being busy.
    if (fromFrame && gap > CHAT_REVEAL_SLOW_FRAME_MS && gap < CHAT_REVEAL_HIDDEN_GAP_MS) state.slowFrames += 1
    else if (fromFrame && gap > 0) state.slowFrames = 0
    if (state.slowFrames >= CHAT_REVEAL_SLOW_FRAME_RUN) {
      revealYield()
      return
    }
    // Only a page that was not being painted owes its segments that blank back:
    // rAF stops while the tab is hidden, and a fade that ran unseen would be
    // over by the time it came back. A busy main thread is not that. The reader
    // is watching, and an unresolved table or a re-parsed markdown gives a gap
    // of hundreds of milliseconds: pushing every live segment's birth forward by
    // it draws the text they just read back at nought opacity, for as long as
    // the stall lasted, and lands the whole tail at once when it clears — the
    // pause a reader reports as nothing moving and then everything jumping.
    if (gap >= CHAT_REVEAL_HIDDEN_GAP_MS) {
      const unspent = gap - CHAT_REVEAL_NOMINAL_FRAME_MS
      for (const run of state.liveRuns) {
        // Segments born in the blank count as born now, or they would wait
        // that same blank out before starting to fade. One the arrival clock
        // queued ahead of now keeps its place: pulling it back to now would
        // flatten the order the clock set and let a later character outrun an
        // earlier one, so it only rises to now at the soonest.
        const startedAt = run.bornAt
        run.bornAt = startedAt <= previousFrameAt ? startedAt + unspent : Math.max(startedAt, now)
      }
    }
    // The scratch tables are emptied, not reallocated: this runs once a frame for
    // as long as anything is fading, and seventeen arrays a frame is seventeen
    // allocations the collector has to take back while the host is writing.
    drawn.fill(null)
    for (let step = 0; step < CHAT_REVEAL_STEPS; step += 1) buckets[step]!.length = 0
    /** Live segments are compacted in place: splice would move every later element, and a batch of thousands is quadratic. */
    let kept = 0
    for (let index = 0; index < state.liveRuns.length; index += 1) {
      const run = state.liveRuns[index]
      if (run === undefined) continue
      const age = now - run.bornAt
      // Done: it is as solid as the text around it and needs no highlight.
      if (age >= CHAT_REVEAL_MS) continue
      state.liveRuns[kept] = run
      kept += 1
      // Not one of the segments this scan just created: the last paint drew it
      // at the step its age had then, and the frame this paint schedules draws
      // it again at the step its age has by now. Redrawing it here would be
      // the whole table rebuilt inside the host's own task, for a batch that
      // usually brought two characters.
      if (only !== null && !only.has(run)) continue
      // The scans that queued these segments built the snapshots on their
      // way, and every mutation after that goes through a fresh scan before
      // this frame, so the cache holds what is on screen. Walking the
      // container again here would put an O(whole message) TreeWalker into
      // every frame.
      const snapshot = state.textSnapshots.get(run.container)
      if (snapshot === undefined) continue

      // The first text node that can hold this segment, found by binary
      // search over the snapshot: character-by-character segments mean many
      // lookups a frame, and scanning from the message's start is too slow.
      const end = run.start + run.length
      const firstIndex = revealEntryAt(snapshot.entries, run.start)
      // The segment is no longer in the DOM.
      const firstEntry = snapshot.entries[firstIndex]
      if (firstEntry === undefined) continue
      if (firstEntry.start >= end) continue
      const start = Math.max(0, run.start - firstEntry.start)
      let lastNode = firstEntry.node
      let lastEnd = Math.min(firstEntry.node.data.length, end - firstEntry.start)
      for (let next = firstIndex + 1; next < snapshot.entries.length; next += 1) {
        const entry = snapshot.entries[next]
        if (entry === undefined) break
        if (entry.start >= end) break
        lastNode = entry.node
        lastEnd = Math.min(entry.node.data.length, end - entry.start)
      }
      // The element comes from the text node the segment is in, not from the
      // one the scan saw. The markdown layer rebuilds nodes while a message
      // streams (re-parsing **bold, folding a row); once the element a segment
      // lived in is replaced, the colour written on the old one paints nothing
      // and the new one falls back to the page's default — a flash of body
      // colour instead of a fade.
      //
      // But the colour is read only when the element really changed:
      // publishRunColor's first step is getComputedStyle, a forced style
      // resolution, and a few hundred segments a frame each reading it would
      // drag the page's whole style recalc into rAF. The frames where nothing
      // changed (nearly all of them) need one comparison.
      const element = firstEntry.node.parentElement
      if (element !== run.colorElement) {
        runColour.queue(element)
        run.colorElement = element
      }

      // The step: 0 is faintest, the last is the element's own colour; the
      // mapping is linear in time, so the colour settles at a constant rate.
      const step = age <= 0 ? 0 : Math.floor((age / CHAT_REVEAL_MS) * CHAT_REVEAL_STEPS)
      const bucket = buckets[step]
      if (bucket === undefined) continue
      // Adjacent characters in one text node at one step are the same stretch
      // of text this frame, so one segment holds them: the segment count drops
      // from characters to stretches.
      const previous = drawn[step] ?? null
      if (previous !== null && lastNode === firstEntry.node && previous.node === firstEntry.node && previous.end === start) {
        previous.end = lastEnd
        continue
      }
      const segment = { node: firstEntry.node, start, end: lastEnd }
      drawn[step] = segment
      bucket.push(segment)
    }
    state.liveRuns.length = kept
    // Every colour this frame needs is read now, before the marks and the
    // inline variables below make the styles stale: a read after a write
    // resolves the page's styles again, once per element.
    runColour.flush()
    // A partial paint adds to each step and leaves what is already drawn there:
    // clearing the step would take the older segments' fade off the screen
    // until the next frame put it back.
    const drawStep = only === null ? showStep : addStep
    for (let step = 0; step < CHAT_REVEAL_STEPS; step += 1) {
      const list = buckets[step] ?? []
      // A full paint redraws the same stretch when nothing in this step moved, and
      // a long answer carries hundreds of segments: one StaticRange per segment per
      // step per frame is the allocation this loop used to make. Comparing the spans
      // costs one walk and allocates nothing, and the highlight keeps what it holds.
      if (only === null && sameSpans(drawnSpans[step], list)) continue
      // A StaticRange does not track DOM changes, and every frame builds them
      // from the fresh snapshot, so tracking is not needed; a live Range would
      // have the page fix its boundaries on every DOM change until collected.
      const ranges = list.map(segment => new StaticRange({
        startContainer: segment.node,
        startOffset: segment.start,
        endContainer: segment.node,
        endOffset: segment.end,
      }))
      drawStep(step, ranges)
      if (only === null) drawnSpans[step] = list.map(segment => ({ node: segment.node, start: segment.start, end: segment.end }))
    }
    if (state.liveRuns.length > 0) scheduleFrame()
    else {
      clearHighlights()
      forgetDrawn()
    }
  }

  return paint
}
