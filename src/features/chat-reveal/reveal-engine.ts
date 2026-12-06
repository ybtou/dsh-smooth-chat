import { subscribeMutations } from '@dsh-smooth-chat/engine/bus'
import { requestFrame } from '@dsh-smooth-chat/engine/frame'
import { inCurrentConversation, observeSession } from '@dsh-smooth-chat/engine/host'
import { isChatFoldToggle } from '../../shared/fold-toggle'
import { STREAMING_ATTRIBUTE, STREAMING_SELECTOR } from '@dsh-smooth-chat/contracts/dom'
import { createRunColourPublisher } from './reveal-colour'
import { createRevealScanner } from './reveal-diff'
import { createRevealPainter } from './reveal-paint'
import { CHAT_REVEAL_FOLD_QUIET_MS, CHAT_REVEAL_HIGHLIGHT_PREFIX, CHAT_REVEAL_OVERLOAD_RECORDS, CHAT_REVEAL_STEPS, createRevealState } from './reveal-params'
import type { RevealState } from './reveal-params'

/**
 * The token reveal's engine, ported from dsh-chat-ux: new characters arrive
 * faint and settle to their own colour.
 *
 * The reveal is a change of the text's own alpha, not a swap of colours:
 * characters arrive faint and come to rest, with nothing repainted in some
 * highlight colour. ::highlight() accepts no opacity — its property set is
 * small and does not include it — so alpha rides on `color`, one rule per
 * step, which this feature's installer mounts from its own step sheet.
 *
 * The engine keeps its scope inside the streaming containers: the step rules
 * are scoped under [data-streaming], so elements outside one are filtered out
 * by their ancestor during style matching and pay nothing, and the observer
 * only looks at what changes inside a streaming container. The step count is
 * bounded by what those rules cost: eight steps across the fade already read as
 * continuous, and every step is another rule the page re-matches.
 *
 * A character is drawn the moment it arrives, at the faintest step, by a
 * synchronous paint right after the scan — a scheduled frame would leave one
 * frame of full-strength text, which the eye reads as a flash.
 */

/**
 * The engine's Custom Highlight table: one highlight per step, its segments
 * swapped every frame.
 *
 * @param registry - `CSS.highlights`, checked for existence by the factory.
 * @param HighlightConstructor - the page's `Highlight`, checked to be a function.
 */
function createRevealHighlights(registry: HighlightRegistry, HighlightConstructor: typeof Highlight) {
  /** One highlight per step: registered once, its segments swapped every frame. */
  const highlights: (Highlight | null)[] = new Array(CHAT_REVEAL_STEPS).fill(null)

  /** Unregister every step's highlight. */
  const clearHighlights = () => {
    for (let step = 0; step < CHAT_REVEAL_STEPS; step += 1) {
      if (highlights[step] === null) continue
      registry.delete(CHAT_REVEAL_HIGHLIGHT_PREFIX + step)
      highlights[step] = null
    }
  }

  /**
   * Swap this step's segments for this batch.
   *
   * The registry is written once per step, the first time it is used; after
   * that only the highlight's own segments change. Unregistering and
   * registering every step's name on each frame would make the browser
   * rebuild its highlight markers each time. A step that is empty this frame
   * is cleared rather than unregistered — the next frame very likely needs it.
   */
  const showStep = (step: number, ranges: StaticRange[]) => {
    let highlight = highlights[step] ?? null
    if (ranges.length === 0) {
      if (highlight !== null && highlight.size > 0) highlight.clear()
      return
    }
    if (highlight === null) {
      highlight = new HighlightConstructor()
      highlights[step] = highlight
      registry.set(CHAT_REVEAL_HIGHLIGHT_PREFIX + step, highlight)
    } else {
      highlight.clear()
    }
    for (const range of ranges) highlight.add(range)
  }

  /**
   * Add to this step's segments without dropping the ones already drawn.
   *
   * The synchronous paint a scan does only draws the characters that scan
   * created: the segments older than them were drawn by the last paint at the
   * step their age had then, and the frame the scan scheduled redraws the whole
   * table at their new steps. Clearing here would take that older fade off the
   * screen for the one frame in between.
   */
  const addStep = (step: number, ranges: StaticRange[]) => {
    if (ranges.length === 0) return
    let highlight = highlights[step] ?? null
    if (highlight === null) {
      highlight = new HighlightConstructor()
      highlights[step] = highlight
      registry.set(CHAT_REVEAL_HIGHLIGHT_PREFIX + step, highlight)
    }
    for (const range of ranges) highlight.add(range)
  }

  return { addStep, clearHighlights, showStep }
}


/**
 * Install the reveal engine: the step rules' mark, the scan observer, the
 * paint frames and the reader-fold guard.
 *
 * @returns the disposer, or null when this browser cannot draw the fade at all.
 *     The reader's animation choice is the installer's business
 *     (chat-reveal.ts), which has to take a running engine down with it.
 */
export function createChatRevealEngine() {
  const registry = globalThis.CSS?.highlights
  const HighlightConstructor = globalThis.Highlight
  if (registry === undefined || registry === null || typeof HighlightConstructor !== 'function') return null

  const state: RevealState = createRevealState()
  for (const container of document.querySelectorAll(STREAMING_SELECTOR)) state.historyContainers.add(container)

  const { addStep, clearHighlights, showStep } = createRevealHighlights(registry, HighlightConstructor)
  const runColour = createRunColourPublisher()
  const paint = createRevealPainter(state, { addStep, clearHighlights, showStep, runColour })
  const scan = createRevealScanner(state, { runColour, paint, accepts: inCurrentConversation })
  let cancelBaseline: (() => void) | null = null
  // Per session: snapshots, text nodes, ranges and pending frames end on the broadcast (D91).
  const releaseSession = () => {
    cancelBaseline?.()
    cancelBaseline = null
    state.cancelPaintFrame?.()
    Object.assign(state, createRevealState())
    // Queued colours belong to the tree that is leaving.
    runColour.forget()
    clearHighlights()
  }
  const stopSession = observeSession(() => {
    releaseSession()
    state.baselinePending = true
    // The broadcast only releases state before paint; scanning rides the next frame (D40).
    cancelBaseline = requestFrame({ write() { cancelBaseline = null; scan(null) } })
  })

  /**
   * Note the containers a fold is about to reflow.
   *
   * Pressing a thinking row is not the model emitting characters, but the row
   * it toggles lives inside a container that still carries data-streaming, and
   * when the folded summary happens to be a prefix of the expanded content the
   * mutation looks exactly like an append. The click is the only signal that
   * tells them apart, so it is caught before React's handler runs and the
   * containers it can reach are taken out of the reveal.
   */
  const rememberReaderFold = (event: Event) => {
    // This feature's own automatic folding is not the reader's intent: it
    // lands exactly where the reasoning stops and the answer begins.
    if (isChatFoldToggle()) return
    const target = event.target
    if (!(target instanceof Element)) return
    const until = performance.now() + CHAT_REVEAL_FOLD_QUIET_MS
    const ownContainer = target.closest(STREAMING_SELECTOR)
    if (ownContainer !== null) state.foldQuietUntil.set(ownContainer, until)
    // The control that triggers a fold can live outside the container it
    // reflows, so the subtree is swept too — on clicks only: a key event's
    // target is often the whole body, and sweeping its subtree would quiet
    // every streaming container on the page for one PageUp.
    if (event.type !== 'click') return
    for (const container of target.querySelectorAll(STREAMING_SELECTOR)) state.foldQuietUntil.set(container, until)
  }

  // Only changes inside a streaming container are looked at: a DOM change
  // anywhere else on the page (another plugin, the sidebar, a timer, the
  // composer) triggers no scan, and a change inside a container rescans only
  // that one. A full look is left to a container appearing, disappearing, or
  // gaining or losing data-streaming.
  /** When the last batch was read: the gap to the next one says how busy the main thread was. */
  /** What this engine saw, for the debug panel and for a reader chasing a missing fade. */
  const tally = { batches: 0, overloaded: 0, skips: state.skips, stats: state.stats }
  ;(globalThis as { __dshSmoothChatReveal?: typeof tally }).__dshSmoothChatReveal = tally
  /** When the previous batch arrived, for the gap the stats keep. */
  let lastBatchAt = 0
  /** Silence past this is a new answer, not a pause inside one. */
  const NEW_ANSWER_GAP_MS = 5000
  const onRecords = (records: MutationRecord[]) => {
    tally.batches += 1
    const arrivedAt = performance.now()
    if (lastBatchAt !== 0) {
      const gap = arrivedAt - lastBatchAt
      if (gap > NEW_ANSWER_GAP_MS) {
        // Silence that long is not a pause inside an answer, it is the answer
        // after it: the reading restarts, or the number would describe the whole
        // page's lifetime and a reader would chase a gap from ten minutes ago.
        state.stats.maxGapMs = 0
        state.stats.gapsOver50 = 0
      } else {
        if (gap > state.stats.maxGapMs) state.stats.maxGapMs = gap
        if (gap > 50) state.stats.gapsOver50 += 1
      }
    }
    lastBatchAt = arrivedAt
    // The host's own heavy work rather than a stream of characters: a code
    // fence closing, a table laid out, a block replaced. A streaming append is
    // one or two records, so a batch of a hundred and twenty is a commit that
    // already missed its frame, and the fade's work would be stacked on it.
    //
    // The gap to the previous batch used to count as well, and that was wrong:
    // a gap measures the task BEFORE this batch, not this one. On a host that
    // shows a tool call at a time, a gap is routine — every batch that followed
    // a tool call was called overloaded and lost its fade, which is the whole of
    // an answer written between tool calls. A busy main thread is measured where
    // it can be: the painter's own slow-frame run, which yields for a while.
    const overloaded = records.length >= CHAT_REVEAL_OVERLOAD_RECORDS
    if (overloaded) tally.overloaded += 1
    let everything = false
    const touched = new Set<Element>()
    const changes = new Map<Element, MutationRecord[]>()
    for (const record of records) {
      // data-streaming is watched too: a streaming container is not always "a
      // newly inserted node" — when React adds the attribute to a div already
      // on the page it is one attribute change, and missing it would miss the
      // whole start of that answer.
      if (record.type === 'attributes') {
        everything = true
        continue
      }
      const target = record.target
      const element = target instanceof Element ? target : target.parentElement
      const container = element?.closest(STREAMING_SELECTOR) ?? null
      if (container !== null) {
        touched.add(container)
        const batch = changes.get(container) ?? []
        batch.push(record)
        changes.set(container, batch)
      }
      if (record.type !== 'childList' || everything) continue
      for (const added of record.addedNodes) {
        if (!(added instanceof Element)) continue
        if (added.matches(STREAMING_SELECTOR) || added.querySelector(STREAMING_SELECTOR) !== null) everything = true
      }
      for (const removed of record.removedNodes) {
        if (state.liveContainers.some(live => live === removed || removed.contains(live))) everything = true
      }
    }
    if (everything) scan(null, undefined, overloaded)
    else if (touched.size > 0) scan(touched, changes, overloaded)
  }
  const stopMutations = subscribeMutations(document.body, {
    subtree: true,
    childList: true,
    characterData: true,
    attributeFilter: [STREAMING_ATTRIBUTE],
  }, onRecords)
  document.addEventListener('click', rememberReaderFold, true)
  document.addEventListener('keydown', rememberReaderFold, true)
  scan(null)

  return () => {
    stopSession()
    stopMutations()
    document.removeEventListener('click', rememberReaderFold, true)
    document.removeEventListener('keydown', rememberReaderFold, true)
    releaseSession()
  }
}
