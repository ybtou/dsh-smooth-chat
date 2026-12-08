import { CHAT_RUNNING_SELECTOR, CONVERSATION_SCROLL_SELECTOR, EXPANDED_ATTRIBUTE, FOLLOWING_TAIL_SELECTOR, THINK_ROW_SELECTOR } from '@dsh-smooth-chat/contracts/dom'
import { observeMarker, observeMatches, observeSize } from '@dsh-smooth-chat/engine/bus'
import { conversationColumn } from '@dsh-smooth-chat/engine/chat-dom'
import { readerScrollPosition, readerScrollRevision, writeScroll } from '@dsh-smooth-chat/engine/scroll-owner'
import { CHAT_SETTLING_ATTR } from '../../constants'
import { motionReduced } from '../../core/motion'
import { createSlideAnimation } from './slide/animation'
import { createHoldMark } from './slide/hold'
import {
  FOLLOW_RUNNING_SELECTOR,
  GLIDE_MAX_CARRY_PX,
  GLIDE_GAP_SHARE,
  GLIDE_MAX_WRITE_PX,
  GLIDE_SETTLE_CARRY_PX,
  GLIDE_SETTLE_MS,
  GLIDE_SETTLE_SLIDE_MS,
  GLIDE_WIDE_CARRY_PX,
  GLIDE_WIDE_SLIDE_MS,
} from './slide/params'
import { stuckThinkHeaders } from './slide/stuck'
import { slideDuration } from './slide/timing'

// ---------- the stream slide (D95) ----------
//
// While work is streaming and the reader is at the end, the host follows by
// writing the end outright the moment content grows, so the text above the
// last line would be pushed up in one frame on every burst. The host's write
// stands; in the same frame, before it paints, the column is put back down by
// the growth and slid to rest on the compositor. No position is written and
// no layout is asked for: the host's follow stays on through the stream.

/** The slide as the guard asks for it; the running slide and the hold mark are the two handles it keeps. */
export interface StreamSlide {
  /** Bring the size subscription onto the current column. */
  sync(): void
  /** End the running slide where it is, before its offset outlives the state it was measured in. */
  stop(): void
  /**
   * Take the counter-slides off and let the column finish its own slide.
   *
   * A structural moment — a thinking row ending, the live row leaving — removes the
   * element a counter was holding still, not the growth the column is still paying
   * back. Ending the column there drops the rest of its distance in one frame.
   */
  dropCounters(): void
  /** Keep or drop the door's hold mark for the height change now in flight. */
  holdCheck(): void
  release(): void
}

/**
 * Build the stream slide: the size subscription it reads growth from, the
 * animations it starts and ends, and the hold mark a door keeps on the column
 * while it rolls.
 *
 * @param options.foldBusy - whether a fold glide is animating a height right now.
 * @param options.submissionHeld - whether the reader's own message is still
 *     taking its place (see the composer's slide stand-down).
 * @param options.readerAway - whether the reader is holding the conversation
 *     right now; the guard asks the same question, so the answer is handed in.
 */
export function createStreamSlide(options: { foldBusy: () => boolean, submissionHeld: () => boolean, readerAway: () => boolean }): StreamSlide {
  const { foldBusy, submissionHeld, readerAway } = options
  /** The flow column the slide reads growth from. */
  let column: HTMLElement | null = null
  /** Stops the size subscription on `column`. */
  let stopSize: (() => void) | null = null
  /** The scroller position after the previous resize batch; null until the first report. */
  let lastScrollTop: number | null = null
  /** The held position's revision at that batch: new travel alone may use the owner's absolute position. */
  let lastReaderRevision = 0
  /** The column's slide and its counter-slides. */
  const slide = createSlideAnimation()
  /** The door's hold mark on the column, while one rolls. */
  const hold = createHoldMark()
  /** When the streaming mark last went, -Infinity while it stands: the settle window's clock. */
  let streamEndedAt = Number.NEGATIVE_INFINITY
  /**
   * Whether this column's position has not been taken yet: a column that
   * replaced another one lays its whole transcript out at once, and the write
   * that follows is the host's own baseline for it rather than a growth.
   */
  let resyncPending = false
  /** When the last growth arrived, and the smoothed gap before it: the pace a slide is timed to. */
  let grewAt = 0
  let grewEvery = 0

  /**
   * The live turn's own row and thinking rows, kept current by the bus (D40):
   * the stream slide counter-slides both the bottom waiting row and any top-stuck
   * expanded thinking header so neither jumps while the column glides (D95).
   */
  const runningRows = observeMatches<HTMLElement>(CHAT_RUNNING_SELECTOR)
  /**
   * The thinking rows that stand open, and only those. A row opens and closes by
   * an attribute the match registry does not follow, and the registry's every
   * read filters and sorts the whole list — on a long session that is every
   * thinking row the transcript still holds, read once per piece of the answer
   * (D95). A marker watches the attribute the rows actually turn on.
   */
  const openThinkRows = observeMarker<HTMLElement>(`${THINK_ROW_SELECTOR}[${EXPANDED_ATTRIBUTE}]`)
  /**
   * Whether content is arriving right now: the mark the host writes while it
   * streams. It rides the newest block — the answer the flow is writing — so
   * the query starts from the end of the column; a mark standing anywhere else
   * is read off the bus's registry, which hears the attribute arrive, so the
   * transcript is never walked for it.
   */
  const runningMarks = observeMarker<HTMLElement>(FOLLOW_RUNNING_SELECTOR, onMarksChange)
  const streaming = () => {
    const flow = conversationColumn()
    if (flow === null) return false
    // The registry answers first (upstream 573b1f7): a mark it holds is a `contains`
    // per mark, where the block walk below is a subtree query per block. The walk is
    // the fallback for a batch whose mark has not reached the registry yet.
    const marks = runningMarks.all()
    for (let i = 0; i < marks.length; i += 1) {
      if (flow.contains(marks[i])) return true
    }
    let block = flow.lastElementChild
    for (let at = 0; at < 3 && block !== null; at += 1, block = block.previousElementSibling) {
      if (block.querySelector(FOLLOW_RUNNING_SELECTOR) !== null) return true
    }
    return false
  }

  /**
   * The mark going is the answer's own layout settling: open the window in
   * which a write is still slid instead of dropped on the frame it lands.
   */
  /** The scroller carrying the closing window's mark, and the timer that takes it off. */
  let settleMark: Element | null = null
  let settleTimer = 0

  /**
   * Open or close the window a finished answer collapses in.
   *
   * The stylesheet turns scroll anchoring on for it (chat-follow.css): the rule that
   * waits for every streaming mark to go cannot cover this moment, because a row
   * inside the group can still carry one while the block above the reader shrinks.
   * Written here, in the mutation batch that drops the stream mark, so the layout
   * that collapse causes already sees it.
   *
   * @param on - whether the answer has just stopped streaming.
   */
  function markSettling(on: boolean) {
    if (settleTimer !== 0) { window.clearTimeout(settleTimer); settleTimer = 0 }
    const scroller = on ? conversationColumn()?.closest(CONVERSATION_SCROLL_SELECTOR) ?? null : null
    if (settleMark !== null && settleMark !== scroller) settleMark.removeAttribute(CHAT_SETTLING_ATTR)
    settleMark = scroller
    if (scroller === null) return
    scroller.setAttribute(CHAT_SETTLING_ATTR, '')
    settleTimer = window.setTimeout(() => {
      settleTimer = 0
      settleMark?.removeAttribute(CHAT_SETTLING_ATTR)
      settleMark = null
    }, GLIDE_SETTLE_MS)
  }

  function onMarksChange() {
    streamEndedAt = streaming() ? Number.NEGATIVE_INFINITY : performance.now()
    markSettling(!streaming())
  }

  /**
   * Whether the answer has finished and the host is still settling it: the one
   * window in which a wide write belongs to the answer rather than to a mount.
   */
  const settling = () => !streaming() && performance.now() - streamEndedAt <= GLIDE_SETTLE_MS

  /**
   * What this follow saw, for a reader chasing a jump. Every refusal is counted
   * at the guard that made it: a column that moved without a slide looks exactly
   * like a column that was slid and landed in one frame.
   */
  const tally = {
    reports: 0,
    /** The largest single position write, in px: past GLIDE_MAX_WRITE_PX nothing is slid. */
    movedMax: 0,
    movedSum: 0,
    slides: 0,
    refused: { wide: 0, reader: 0, folding: 0, reduced: 0, submitting: 0, idle: 0, noTail: 0, zero: 0 },
  }
  ;(globalThis as { __dshSmoothChatFollow?: typeof tally }).__dshSmoothChatFollow = tally

  /** Whether this write is slid: the streaming mark is the gate. */
  const slideWanted = (flow: HTMLElement, moved: number) => {
    // The reader's animation choice means "no animation": nothing to slide.
    if (motionReduced()) { tally.refused.reduced += 1; return false }
    // The reader's own message is taking its place: the host's jump to it
    // stands, and an entrance measured against the row's own box — the flight's
    // landing — would be moved by a slide's offset.
    if (submissionHeld()) { tally.refused.submitting += 1; return false }
    // A write arriving while the slide still runs belongs to the same follow,
    // even when the mark has just gone: the host's last write of a stream is
    // the one that shrinks the column, and standing down there drops the offset
    // it still carries in a single frame.
    // A write arriving just after the mark goes is still the answer's own: the
    // host settles the finished table with one shrink, and standing down there
    // lands that shrink in a single frame.
    if (!streaming() && !slide.running() && !settling()) { tally.refused.idle += 1; return false }
    if (readerAway()) { tally.refused.reader += 1; return false }
    // Both directions of a roll, not just the opening one. A roll animates the
    // target's HEIGHT, so it rewrites the host's pin on every frame of it, and a
    // slide restarted every frame never gets to run: `from` is the carried
    // distance plus that frame's write, and a carried distance that has not had a
    // frame to shrink is the whole of the last one. Measured on a closing roll:
    // 0.998 of the previous offset survives each frame, so twenty frames of
    // twenty-pixel writes reach the carry ceiling — the column is drawn 320px off
    // its place for the length of the roll and snaps back when it ends. The roll's
    // own animation already moves that height smoothly; there is nothing here to
    // smooth.
    if (foldBusy()) { tally.refused.folding += 1; return false }
    // A shrink is the answer's own even when the mark has gone: the frame that
    // ends the stream still carries it, and the follow mark is dropped first.
    if (moved < 0) return true
    // The host's own mark that it follows the end, an attribute read: without
    // it this frame's growth was not pinned, and sliding would move content
    // that never went up.
    if (flow.closest(FOLLOWING_TAIL_SELECTOR) === null) { tally.refused.noTail += 1; return false }
    return true
  }

  /**
   * Put the column back down by this write and slide it to rest.
   *
   * The offset is the host's own position write, whichever way it went: a
   * growth pushed the text up, a shrink let it down, and either is taken out
   * before the rest is slid, so the content under the reader never moves faster
   * than the slide and never in a step. One replace-mode animation at a time: an
   * additive one stays off the compositor (D95). Its distance is what is still
   * carried plus this write, so a piece arriving mid-flight continues from where
   * the column stands, up to the longest stretch a slide carries; a write that
   * empties that distance lands where the host put it. The live turn's row is
   * pinned to the scroller's bottom (chat-wait.css) and would ride the column's
   * offset, so it gets the same slide reversed, started in the same frame: the
   * two cancel and it stands.
   */
  const startSlide = (flow: HTMLElement, scroller: Element | null, wrote: number, carry = GLIDE_MAX_CARRY_PX, duration = 0) => {
    // The carried distance is the blank band above the column's first row (params.ts).
    const from = Math.max(-carry, Math.min(carry, slide.carried() + wrote))
    // Nothing left to pay back: the write stands as the host made it.
    if (Math.abs(from) <= 0.5) {
      slide.stop()
      return
    }
    const counters: HTMLElement[] = []
    const pinned = runningRows.all().find((row) => flow.contains(row)) ?? null
    if (pinned !== null) counters.push(pinned)
    for (const header of stuckThinkHeaders(flow, scroller, openThinkRows.all())) counters.push(header)
    slide.start(flow, counters, from, duration > 0 ? duration : slideDuration(from, grewEvery))
  }

  /**
   * Watch the flow column the slide reads growth from; a session switch
   * replaces it.
   *
   * The size subscription is made anew for every column, after the host's.
   * Resize observer callbacks run in the order the observers were made, and
   * the host makes the one it pins the end from when it mounts the column
   * (ChatViewport.attach). Subscribed `afterHost` once the column is there
   * (D40), this one runs after the pin in the same frame and puts the column
   * back down before it paints; one made at install would run first, and every
   * pin would paint.
   *
   * The column's height is not read here: this runs in the batch's own
   * callback, when the host has just mounted the whole tree, and an
   * `offsetHeight` read forces that dirty tree to lay out again. The
   * subscription's first report takes the position this column starts from.
   */
  const sync = () => {
    // The column is kept by packages/engine/src/chat-dom.ts: asking the document
    // for it on every frame of a stream forced a style pass over the whole page
    // (D9).
    const flow = conversationColumn()
    if (flow === column) return
    if (stopSize !== null) stopSize()
    stopSize = null
    slide.stop()
    resyncPending = column !== null && flow !== null
    column = flow
    lastScrollTop = null
    lastReaderRevision = 0
    if (flow === null) return
    stopSize = observeSize(flow, onResize, { afterHost: true })
  }

  /**
   * Keep the door's hold mark on the column while a door rolls: the door takes
   * the host's follow away until the fold hands it back (chat-fold/glide/wait.ts),
   * and the tail is still followed, so the pin's mark stands through the door.
   */
  const holdCheck = () => {
    if (foldBusy() && !readerAway()) {
      // A door owns the height while it moves. A slide still carrying a distance
      // draws the column below its place, and the body the door is opening then
      // reaches past the bottom of that offset: the opened row overlaps what
      // follows it. The slide lands here instead, and the host's own write stands
      // as the door's height change already masks the step.
      slide.stop()
      sync()
      if (column !== null) hold.mark(column)
      return
    }
    hold.release()
  }

  /**
   * Put this frame's growth back under a reader who holds the conversation.
   *
   * The host's own follow pins the end on every growth while its mark stands,
   * and a finger pressed on the screen sends no scroll of its own: nothing puts
   * the host into its sampling window, so nothing stands its pin down, and the
   * position the reader held moves one growth per burst. The slide is refused
   * while the reader holds, so this is the one writer left for it. A position
   * away from the end is the reader's own and stays where the reader put it.
   */
  const holdGrowth = (flow: HTMLElement, previousScrollTop: number | null, readerMoved: boolean) => {
    const scroller = flow.closest(CONVERSATION_SCROLL_SELECTOR)
    if (scroller === null || flow.closest(FOLLOWING_TAIL_SELECTOR) === null) return
    if (scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop > 0.5) return
    if (foldBusy()) return
    // New travel since the previous growth belongs to the reader and is kept.
    // Otherwise restore the position the previous growth actually ended at:
    // an older absolute record could belong to another layout epoch.
    const position = readerMoved ? readerScrollPosition(scroller) : previousScrollTop
    if (position === null) return
    writeScroll(scroller, position, 'reader')
  }

  /**
   * A resize is the moment the host has just written the position that follows
   * its growth: take that write and slide it, or give it back to a reader
   * holding the conversation.
   *
   * The write is what the slide answers, not the column's own height: a sibling
   * row changing above or below moves the host's pin by an amount the column's
   * box never shows, and a table settling its rows changes the box while the pin
   * stands still. Both signs of a write are slid, so a shrink shortens what the
   * slide still carries instead of dropping it to nothing in one frame.
   */
  const onResize = () => {
    const flow = column
    const scroller = flow?.closest(CONVERSATION_SCROLL_SELECTOR) ?? null
    const scrollTop = scroller?.scrollTop ?? null
    const previousScrollTop = lastScrollTop
    const revision = scroller === null ? 0 : readerScrollRevision(scroller)
    const readerMoved = revision !== lastReaderRevision
    // Sibling rows can change the pin by less or more than the column grew.
    // Compensate the host's actual position write, not only the column's delta.
    const moved = lastScrollTop === null || scrollTop === null ? 0 : scrollTop - lastScrollTop
    tally.reports += 1
    tally.movedSum += Math.abs(moved)
    if (Math.abs(moved) > tally.movedMax) tally.movedMax = Math.abs(moved)
    lastScrollTop = scrollTop
    lastReaderRevision = revision
    holdCheck()
    if (flow === null || scroller === null) return
    // A column that has just taken another's place writes its position in the
    // same burst that mounts it: that write answers no growth of an answer, so
    // it is taken as this column's baseline and stands.
    const baseline = resyncPending
    if (baseline && moved !== 0) resyncPending = false
    if (readerAway()) {
      holdGrowth(flow, previousScrollTop, readerMoved)
      lastScrollTop = scroller.scrollTop
      lastReaderRevision = readerScrollRevision(scroller)
      return
    }
    // The reader's own travel is the reader's: a slide would answer it as if the
    // host had pinned this growth, and land the content away from the finger.
    if (readerMoved) return
    if (moved === 0) { tally.refused.zero += 1; return }
    if (baseline) return
    // A write wider than an ordinary slide carries is a reposition or an
    // expansion, not a piece of the answer: it stands, and the slide it
    // interrupts is dropped with it. Sliding it would draw the column hundreds
    // of pixels below its place, and the gap that opens above the first row is
    // exactly that.
    //
    // Two wide writes are the answer's own and are slid on a longer stretch: an
    // answer filling its first screens is laid down in bursts the host mounts
    // whole, and the block that collapses as the stream ends lands hundreds of
    // pixels at once. A table laid out in one piece is the first shape, and
    // standing it is the column jumping up by a whole table.
    if (Math.abs(moved) > GLIDE_MAX_WRITE_PX) {
      if (!slideWanted(flow, moved)) {
        tally.refused.wide += 1
        slide.stop()
        return
      }
      if (moved > 0 && streaming()) {
        tally.slides += 1
        startSlide(flow, scroller, moved, GLIDE_WIDE_CARRY_PX, GLIDE_WIDE_SLIDE_MS)
        return
      }
      if (!settling()) {
        tally.refused.wide += 1
        slide.stop()
        return
      }
      tally.slides += 1
      startSlide(flow, scroller, moved, GLIDE_SETTLE_CARRY_PX, GLIDE_SETTLE_SLIDE_MS)
      return
    }
    // The gap between arrivals is the pace a slide is timed to, so the column
    // moves at the speed the answer arrives at instead of a pace of its own: a
    // faster arrival bounds the slide at once, a slower one eases toward its
    // own. A slide that outlives the gap is still moving when the next piece
    // lands, and restarts from a distance it had not paid back.
    if (moved > 0) {
      const at = performance.now()
      if (grewAt > 0) {
        const gap = at - grewAt
        grewEvery = grewEvery === 0 ? gap : Math.min(gap, grewEvery * (1 - GLIDE_GAP_SHARE) + gap * GLIDE_GAP_SHARE)
      }
      grewAt = at
    }
    if (!slideWanted(flow, moved)) return
    tally.slides += 1
    startSlide(flow, scroller, moved)
  }

  return {
    sync,
    stop: () => slide.stop(),
    dropCounters: () => slide.dropCounters(),
    holdCheck,
    release() {
      // The subscription and the hold mark go; a slide still running is
      // cancelled in this same pass, so no frame writes after the feature is off.
      if (stopSize !== null) stopSize()
      stopSize = null
      hold.release()
      slide.stop()
      markSettling(false)
      streamEndedAt = Number.NEGATIVE_INFINITY
      resyncPending = false
      grewAt = 0
      grewEvery = 0
      runningRows.release()
      openThinkRows.release()
      runningMarks.release()
      column = null
    },
  }
}