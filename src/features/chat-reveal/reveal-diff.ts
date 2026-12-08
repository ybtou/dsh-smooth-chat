import { STREAMING_SELECTOR } from '@dsh-smooth-chat/contracts/dom'
import { extendRevealSnapshot, revealEntryAt, revealTextSlice } from './reveal-text'
import { addedCharacterRanges, matchedCharacters } from './diff/match'
import { commonPrefix, commonSuffix } from './diff/text'
import {
  CHAT_REVEAL_ACTIVE_LIMIT,
  CHAT_REVEAL_BURST_LIMIT,
  CHAT_REVEAL_FIRST_SIGHT_LIMIT,
  CHAT_REVEAL_MS,
  CHAT_REVEAL_NOMINAL_FRAME_MS,
  CHAT_REVEAL_REWRITE_DIFF_BUDGET,
  CHAT_REVEAL_SKIP_SELECTOR,
  CHAT_REVEAL_SNAPSHOT_GRACE_MS,
  CHAT_REVEAL_STEPS,
} from './reveal-params'
import type { RevealRun, RevealState, RevealTextEntry } from './reveal-params'
import { revealStagger } from './reveal-stagger'
import type { RunColourPublisher } from './reveal-colour'

/** What a scan needs from the rest of the engine: the colour it publishes and the repaint it forces. */
interface RevealScanHooks {
  runColour: RunColourPublisher
  paint: (now: number, fromFrame: boolean, fresh?: readonly RevealRun[]) => void
  accepts?: (container: Element) => boolean
}

/**
 * The scan's entry point, with the engine's segments and snapshots in `state`.
 *
 * @param state - the engine's state; this module writes its segments and snapshots.
 * @param hooks - the colour publisher and the paint a scan forces.
 * @returns scan.
 */
export function createRevealScanner(state: RevealState, hooks: RevealScanHooks) {
  const { paint, runColour } = hooks

  /**
   * Compare the streaming containers against their last snapshots and queue
   * the characters that just appeared.
   * @param only - look at these containers alone (the ones this batch of
   *     mutations touched); null looks at every container on the page and
   *     drops the ones that are gone.
   * @param overloaded - the batch is the host's own heavy work rather than a
   *     stream of characters: the index is carried forward where that is cheap
   *     and no segment is created, so this plugin adds nothing to a task that
   *     has already missed its frame. The owed rebuild happens on the next
   *     ordinary batch, once, instead of on every one of them.
   */
  /**
   * What one scan cost, for the profiling panel: the two clock reads per batch are
   * the price of being able to answer "is the scan or the paint the expensive
   * half" without guessing. The scanner's own body is `scanOnce`.
   */
  const scan = (only: Set<Element> | null, changes?: ReadonlyMap<Element, readonly MutationRecord[]>, overloaded = false) => {
    const startedAt = performance.now()
    try {
      return scanOnce(only, changes, overloaded)
    } finally {
      const spent = performance.now() - startedAt
      state.stats.scanMs += spent
      if (spent > state.stats.maxScanMs) state.stats.maxScanMs = spent
      if (spent > 4) state.stats.over4ms += 1
    }
  }

  const scanOnce = (only: Set<Element> | null, changes?: ReadonlyMap<Element, readonly MutationRecord[]>, overloaded = false) => {
    const now = performance.now()
    let containers: Element[]
    if (only === null) {
      containers = [...document.querySelectorAll(STREAMING_SELECTOR)].filter(container => hooks.accepts?.(container) ?? true)
      // Containers no longer streaming lose their snapshots and their
      // segments: a snapshot holds the message's text nodes (and the text they
      // carried when it was read), so a finished answer would otherwise stay
      // reachable through this engine for the rest of the session.
      //
      // A container that lost its mark a moment ago is not gone. The host drops
      // `data-streaming` between chunks, on a re-render, and while it swaps the
      // box the answer is drawn in; throwing the snapshot away there made the
      // batch after the mark returned look like the first sight of history, and
      // past CHAT_REVEAL_FIRST_SIGHT_LIMIT characters the rest of the answer
      // arrived with no fade at all. The grace keeps a blip from costing that.
      const live = new Set(containers)
      const vanished = new Set<Element>()
      for (const gone of state.liveContainers) {
        if (live.has(gone)) continue
        if (!state.blips.has(gone)) state.blips.set(gone, now)
      }
      for (const [gone, since] of state.blips) {
        if (live.has(gone)) {
          state.blips.delete(gone)
          continue
        }
        if (gone.isConnected && now - since < CHAT_REVEAL_SNAPSHOT_GRACE_MS) continue
        state.blips.delete(gone)
        state.textSnapshots.delete(gone)
        vanished.add(gone)
      }
      if (vanished.size > 0) {
        // Compacted in place, not spliced one removal at a time: a segment
        // count runs into the thousands, and a splice moves every later
        // element (reveal-paint.ts says the same of its own pass).
        let kept = 0
        for (let index = 0; index < state.liveRuns.length; index += 1) {
          const run = state.liveRuns[index]
          if (run === undefined || vanished.has(run.container)) continue
          state.liveRuns[kept] = run
          kept += 1
        }
        state.liveRuns.length = kept
      }
      state.liveContainers = containers
    } else {
      containers = [...only].filter(container => container.isConnected && container.matches(STREAMING_SELECTOR) && (hooks.accepts?.(container) ?? true))
      for (const container of containers) if (!state.liveContainers.includes(container)) state.liveContainers.push(container)
    }
    if (state.baselinePending) {
      for (const container of containers) state.historyContainers.add(container)
      state.baselinePending = false
    }
    if (containers.length === 0) return
    /** The main thread is busy and the engine has given way: snapshots are still updated, the batch just does not fade. */
    const yielding = now < state.yieldUntil
    /** The segments this scan created, grouped so the stagger can be handed out per batch. */
    const createdRuns: RevealRun[] = []
    for (const container of containers) {
      const batchStart = createdRuns.length
      const previous = state.textSnapshots.get(container)
      const beforeLength = previous?.length ?? 0
      const records = changes?.get(container)
      // A batch that only grew the tail or opened blocks past the end of the
      // message extends the index where it stands (reveal-text.ts holds the
      // conditions). Without that, every batch closing a heading, a list item or
      // a table row — the shape of a summary, and the reason those stream worse
      // than a paragraph — re-walks the whole answer, which is the one cost here
      // that grows with how much text is already on screen.
      const reused = extendRevealSnapshot(previous, records)
      // An overloaded batch does not pay for a rebuild: the index stands as it
      // was, the next ordinary batch rebuilds it once, and nothing fades in
      // between. Rebuilding here would put the one O(message) walk of this
      // engine on top of the host's own long task.
      if (overloaded && reused === null) continue
      const entries: RevealTextEntry[] = reused?.entries ?? []
      let length = reused?.length ?? 0
      if (reused === null) {
        // Structural changes rebuild the index; tail-only text mutations keep it.
        const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT)
        let node = walker.nextNode()
        while (node !== null) {
          const textNode = node as Text
          const data = textNode.data
          entries.push({ node: textNode, start: length, data })
          length += data.length
          node = walker.nextNode()
        }
      }
      state.textSnapshots.set(container, { length, entries })

      // The first sight of this container. One that was on the page when the
      // engine installed is history; one that appears already long (a session
      // switch, a page of history mounting) counts as history too. Only one
      // that appeared after install without much text — a new answer — has its
      // opening characters counted as new.
      if (previous === undefined && (state.historyContainers.has(container) || length > CHAT_REVEAL_FIRST_SIGHT_LIMIT)) {
        state.skips.firstSight += 1
        continue
      }

      // This batch's two stable stretches: segments inside the common prefix
      // keep their place, ones inside the common suffix move as a whole, and
      // only the middle was really rewritten. Expanding or folding a thinking
      // row is exactly that shape — text at the front swaps between summary and
      // content while the answer streaming at the back does not move a
      // character, and those characters must not freeze because the reader
      // touched a control. Killing every segment in the container on any
      // reflow would snap half-faded text to solid.
      //
      // The stretches are read off the nodes: a node that kept its place and
      // its text carries unchanged characters, and only the one or two nodes a
      // batch really touched are compared character by character. A streamed
      // append is the batch that matters most, and its check is the native
      // prefix test below rather than a loop over the whole answer.
      const prefix = reused === null ? commonPrefix(previous, entries) : beforeLength
      const suffix = reused === null ? commonSuffix(previous, entries, prefix) : 0
      const stableFrom = beforeLength - suffix
      const shift = length - beforeLength
      if (reused === null) {
        let kept = 0
        for (let index = 0; index < state.liveRuns.length; index += 1) {
          const run = state.liveRuns[index]
          if (run === undefined) continue
          if (run.container !== container || run.start + run.length <= prefix) {
            state.liveRuns[kept] = run
            kept += 1
            continue
          }
          if (run.start >= stableFrom) {
            // Stable suffix segments move together and retain their age.
            state.liveRuns[kept] = { ...run, start: run.start + shift }
            kept += 1
          }
        }
        state.liveRuns.length = kept
      }

      if (yielding) {
        state.skips.yielded += 1
        continue
      }

      // The reader just folded or unfolded something: this change came from
      // that reflow, not from the model emitting characters.
      const quietUntil = state.foldQuietUntil.get(container)
      if (quietUntil !== undefined && now <= quietUntil) continue

      // The characters that just appeared. On a plain append they are the
      // trailing stretch; when markdown closes a marker (** or a backtick or a
      // link) they sit inside the old text, and those characters should fade
      // too.
      //
      // The middle is what the rewrite check looks at: strip the common prefix
      // and suffix from both sides, align what is left with one
      // character-level longest-common-subsequence pass, and the new
      // characters are the ones that do not match. A large middle is given up
      // on — a whole-block rewrite (the final re-layout at the end of a
      // stream, a switch of rendering branch) must not make the reader watch
      // the fade again, and only a small close is worth animating.
      const oldMiddleLength = beforeLength - prefix - suffix
      const newMiddleLength = length - prefix - suffix
      if (newMiddleLength === 0) continue
      const available = Math.max(0, CHAT_REVEAL_ACTIVE_LIMIT - state.liveRuns.length)
      if (oldMiddleLength === 0 && newMiddleLength > Math.min(CHAT_REVEAL_BURST_LIMIT, available)) {
        state.skips.burst += 1
        continue
      }
      if (oldMiddleLength > 0 && oldMiddleLength * newMiddleLength > CHAT_REVEAL_REWRITE_DIFF_BUDGET) {
        state.skips.rewrite += 1
        continue
      }
      // The middles are materialised only now, and only as far as the budget
      // above lets them be: the common batch (an append) leaves the old middle
      // empty and pays for nothing here.
      const oldMiddle = oldMiddleLength === 0 || previous === undefined ? '' : revealTextSlice(previous.entries, prefix, stableFrom)
      const newMiddle = revealTextSlice(entries, prefix, length - suffix)

      // Whether each new character matches one in the old text. With an empty
      // old middle every character is new and no alignment is needed; a
      // stretch the batch rewrote rather than closed is given up on.
      const matched = oldMiddle.length > 0 ? matchedCharacters(oldMiddle, newMiddle) : new Uint8Array(newMiddle.length)
      if (matched === null) {
        state.skips.noAlign += 1
        continue
      }

      // The unmatched new characters are the batch; consecutive ones merge
      // into one stretch.
      const addedRanges = addedCharacterRanges(matched, prefix)
      if (addedRanges.length === 0) {
        state.skips.noRanges += 1
        continue
      }
      // Too many characters at once do not fade: thousands together read as a
      // blur, and the segment count is the character count multiplied into
      // every frame (one Range per segment).
      let addedLength = 0
      for (const range of addedRanges) addedLength += range.end - range.start
      if (addedLength > Math.min(CHAT_REVEAL_BURST_LIMIT, available)) {
        state.skips.tooMany += 1
        continue
      }

      // The walk goes node by node rather than over the joined string: every
      // segment has to carry the element it renders in (that is where the step
      // rules read the colour from), and a node's text always renders in one
      // element. Characters inside one node are born together, and the stagger
      // is handed out by position after the walk — the step-like "the whole
      // line lights up at once" is exactly what the stagger spreads out.
      // Iteration is by code point, so a surrogate pair is one segment;
      // whitespace takes no segment of its own but still advances the offset.
      const touchedElements = new Set<Element>()
      /** Whether an element sits inside a region the fade must not reach, read once per scan. */
      const excluded = new Map<Element, boolean>()
      for (const range of addedRanges) {
        for (let index = revealEntryAt(entries, range.start); index < entries.length; index += 1) {
          const entry = entries[index]!
          if (entry.start >= range.end) break
          const begin = Math.max(range.start, entry.start)
          const end = Math.min(range.end, entry.start + entry.node.data.length)
          const element = entry.node.parentElement
          // Code, links and formulas arrive solid (CHAT_REVEAL_SKIP_SELECTOR).
          if (element !== null) {
            let skip = excluded.get(element)
            if (skip === undefined) {
              skip = element.closest(CHAT_REVEAL_SKIP_SELECTOR) !== null
              excluded.set(element, skip)
            }
            if (skip) continue
          }
          let offset = begin
          for (const character of entry.node.data.slice(begin - entry.start, end - entry.start)) {
            if (character.trim().length === 0) {
              offset += character.length
              continue
            }
            // One style read per element per scan: a batch of text usually
            // lands in one or two nodes, so even a whole paragraph arriving
            // at once costs a few reads.
            if (element !== null && !touchedElements.has(element)) {
              touchedElements.add(element)
              runColour.queue(element)
            }
            const run: RevealRun = {
              container,
              start: offset,
              length: character.length,
              // Placed on the arrival clock once the batch's step is known, below.
              bornAt: now,
              // The element it renders in is remembered as soon as it is
              // queued, so the synchronous paint right after does not read the
              // colour again. One colour read is one forced style resolution,
              // and this read would land exactly on the frame the new character
              // was inserted and the styles just went stale. If the element really
              // is replaced
              // (the markdown layer rebuilding nodes) the paint's comparison
              // still notices and the colour is written again.
              colorElement: element,
            }
            state.liveRuns.push(run)
            createdRuns.push(run)
            offset += character.length
          }
        }
      }
      // The batch is staggered by its characters' order in the stream: the
      // whole batch spreads over no more than one fade, so inserting several
      // hundred characters does not make the tail wait seconds. More
      // characters means a smaller step each, and the sweep stays continuous;
      // smaller shows no sweep, larger makes the last characters late.
      //
      // The stagger is spent on the state's arrival clock rather than on this
      // batch's own start, so the batches that overlap — two containers
      // streaming at once, a second append landing inside the first one's fade
      // — queue behind each other. Every segment's bornAt rises along the
      // order it arrived in, and a character can never read brighter than one
      // before it, which is what a per-batch clock broke: the later batch
      // started at now, ahead of the earlier batch's still-staggered tail.
      const batchCount = createdRuns.length - batchStart
      state.stats.chars += batchCount
      if (batchCount > state.stats.maxBatch) state.stats.maxBatch = batchCount
      const stepMs = CHAT_REVEAL_MS / CHAT_REVEAL_STEPS
      // A character may wait at most one fade before its own fade starts: past
      // that the backlog is dropped rather than queued, since text sitting
      // faint while the stream runs ahead of it reads as a stuck answer.
      //
      // The spacing is the stagger's own, never compressed to fit the room left
      // in this fade. Compressing is what made the fade arrive in blocks: a
      // character is drawn at its step's opacity, so two characters born inside
      // one step are drawn alike — and a stream that outran the fade left the
      // room at zero, which put a whole batch inside one step. Spacing below a
      // step is indistinguishable from no spacing at all.
      //
      // The queue may run at most ONE FRAME ahead of now, not one fade.
      //
      // A segment born in the future is already in the DOM and drawn at its
      // step's opacity, and step 0 is nought: the character is there but the
      // reader cannot see it until its birth arrives. Allowing a fade's worth of
      // queue therefore holds the newest text invisible for up to that fade —
      // measured at 218ms for a batch of thirty characters — and it then lands
      // all at once. That is the pause a reader reports as 'a block, a pause,
      // then the next block': nothing is wrong with the delivery, the text is
      // simply drawing at zero.
      //
      // A frame's worth of queue is invisible for under a frame, which is not
      // observable, and the gradient does not need more: successive batches
      // overlap, so fourteen of them are on screen at once at ages a frame
      // apart, and that spread is the ramp. Spacing inside one batch only
      // decides how a single arrival is banded.
      const latest = now + CHAT_REVEAL_NOMINAL_FRAME_MS
      const step = revealStagger(batchCount, CHAT_REVEAL_MS, stepMs)
      let start = Math.max(now, state.cursor)
      /** The longest a character in this batch waits before its step stops being nought. */
      let widest = 0
      for (let slot = batchStart; slot < createdRuns.length; slot += 1) {
        const run = createdRuns[slot]
        if (run === undefined) continue
        run.bornAt = Math.min(start, latest)
        const wait = run.bornAt - now
        if (wait > widest) widest = wait
        start += step
      }
      if (widest > state.stats.maxBornAheadMs) state.stats.maxBornAheadMs = widest
      state.cursor = Math.min(start, latest)
    }
    if (createdRuns.length === 0) return
    // A new character has to carry the faintest step within the same frame.
    // Scheduling a paint waits for the next rendering step, and this scan can
    // run right after this step's rAF phase — the character would then be
    // painted at full strength for one frame and pressed back to faint on the
    // next, which the eye reads as a flash. So it is painted synchronously:
    // the segment exists and has its alpha immediately.
    if (state.cancelPaintFrame !== null) {
      state.cancelPaintFrame()
      state.cancelPaintFrame = null
    }
    // Read this batch's colours while the styles are still the ones the host
    // left, and before the paint below writes any mark of its own.
    runColour.flush()
    paint(performance.now(), false, createdRuns)
  }

  return scan
}
