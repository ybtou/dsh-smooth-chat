import { bindCaretEvents } from './motion/events'
import { requestFrame } from '@dsh-smooth-chat/engine/frame'
import { QUIET_ATTR } from '../../constants'
import { applyCaretPlan } from './motion/apply'
import { noteFacesLoaded } from './motion/faces'
import { releaseCaret, type CaretLayer } from './motion/layer'
import { forgetEmptyLineSpots } from './motion/measure-rich'
import { type CaretPlan, resolveCaretPlan } from './motion/plan'
import { caretSurfaceOf } from './surface'
import { createSurfaceWatch } from './motion/watch'

/**
 * The composer caret's motion: the browser's own caret is pressed down and one
 * is drawn in its place, so moving it can carry a transition.
 *
 * The browser's caret has no animatable property beyond its colour and its
 * blink, so a transition has only one road: make it transparent and draw one.
 * The contenteditable input is measured through the collapsed Range the browser
 * keeps; a textarea in the seat or a field of the skin's own is measured through
 * a hidden mirror (measure-plain.ts).
 *
 * This plugin always takes over (upstream lets a reader turn it off); the
 * fallback — the browser's own caret — is still the road every failed
 * measurement takes, because the one way this effect really hurts a reader is
 * a caret that cannot be seen.
 *
 * Two more rules, both measured in a real Chromium: the first frame the drawn
 * caret appears writes its place with no transition (otherwise it slides in
 * from wherever it last was), and a measurement that fails hands the native
 * caret back rather than leaving the surface with none.
 *
 * This module is the state machine: what was typed, where the caret goes, when a
 * sync is queued, and what the teardown takes back. The read phase's measurements
 * are in `motion/plan.ts`, the write phase's drawing in `motion/apply.ts`, and
 * the watches that ask for another sync in `motion/watch.ts`.
 */

/**
 * Draw the caret in place of the browser's own, for the whole page.
 *
 * @returns { resync, dispose }: resync queues a sync for the next frame, dispose
 *     takes every listener, drawn caret and mark away.
 */
export function createCaretMotion() {
  /** One drawn state per editable surface; only one surface holds the focus at a time, so this usually holds one. */
  const layers = new Map<HTMLElement, CaretLayer>()
  /** A sync is already queued for the next frame. */
  let queued = false
  /** Cancels the frame queued; null when there is none, so dispose can cancel it. */
  let cancelFrame: (() => void) | null = null
  /**
   * Cancels the one-off frame that gives the transition back after an instant
   * landing; null when there is none, so dispose can cancel it too — an
   * untracked frame here would outlive the teardown and write into a released
   * layer.
   */
  let cancelTransitionFrame: (() => void) | null = null
  /**
   * The settle after an input-method composition: a commit need not fire
   * `selectionchange`, so the caret is measured once the browser has landed the
   * committed selection.
   */
  let cancelCompositionFrame: (() => void) | null = null
  /**
   * After dispose, nothing acts.
   *
   * A frame callback and the settle behind syncAfterFocusChange can still be in
   * flight; letting them run would rebuild the drawn caret and re-attach the
   * observer after the native caret's mark is gone — leaving a reader with
   * neither.
   */
  let disposed = false
  /**
   * The last move was the End key.
   *
   * One offset at a soft wrap has two places: the previous line's end and the
   * next line's start. A textarea does not say which side it means, and Chromium
   * draws at the line's end after End and at its start otherwise — so this is
   * remembered.
   */
  let endKeyed = false
  /**
   * Where the measuring probes are built. It is marked quiet, so the shared
   * scheduler never reads a measurement as a change; the probes are built and
   * removed inside it, in the same call.
   */
  const probeHome = document.createElement('div')
  probeHome.setAttribute(QUIET_ATTR, '')
  document.body.appendChild(probeHome)

  /** Give the transition back on the frame after an instant landing. */
  const queueTransitionFrame = (write: () => void) => {
    if (cancelTransitionFrame !== null) cancelTransitionFrame()
    cancelTransitionFrame = requestFrame({
      write() {
        cancelTransitionFrame = null
        write()
      },
    })
  }

  /** The pass's read phase resolves a plan; the write phase of the same frame draws it. */
  let plan: CaretPlan | null = null

  const queue = () => {
    if (disposed || queued) return
    queued = true
    // The measurement is a read and the drawing is a write: the pass's read
    // phase takes it, before any feature writes this frame. A read taken after
    // them pays for the layout they dirtied.
    cancelFrame = requestFrame({
      read() {
        plan = resolveCaretPlan({
          endKeyed: () => endKeyed,
          probeHome,
          layerHost: (target) => layers.get(target)?.host ?? null,
          observeComposer: (input) => watch.observeComposer(input),
        })
      },
      write() {
        cancelFrame = null
        queued = false
        if (disposed) return
        const pending = plan
        plan = null
        if (pending === null) return
        applyCaretPlan(pending, {
          layers,
          dropWatch: watch.dropWatch,
          observeComposer: watch.observeComposer,
          queueTransitionFrame,
          isDisposed: () => disposed,
        })
      },
    })
  }

  // Built after `queue`, which it calls back into: nothing runs either of them
  // before this function returns.
  const watch = createSurfaceWatch({ queue })

  /** Any input answers the End leaning: what follows stands where the input landed. */
  const markTyped = () => {
    endKeyed = false
  }

  /** Note whether this move was End (with Shift it selects, and there is no caret to draw). */
  const noteKey = (event: KeyboardEvent) => {
    if (event.key === 'Shift' || event.key === 'Control' || event.key === 'Meta' || event.key === 'Alt') return
    endKeyed = event.key === 'End' && !event.shiftKey
  }

  /** Where a pointer lands is the browser's decision, so the last End's leaning no longer stands. */
  const clearEndKey = () => {
    endKeyed = false
  }

  /** A plain surface scrolled on its own: the drawn caret is not inside it and does not come along. */
  const followPlainScroll = (target: EventTarget | null) => {
    if (!(target instanceof HTMLTextAreaElement) && !(target instanceof HTMLInputElement)) return
    if (!layers.has(target)) return
    queue()
  }

  /** A field's words changed: the caret is measured again. */
  const fieldInput = (target: EventTarget | null) => {
    if (target instanceof Element && caretSurfaceOf(target) !== null) queue()
  }

  /**
   * A composition starts: the next frame draws at the composition's selection.
   * A composition ends: the browser may update the committed selection after
   * this event without another `selectionchange`, so measure again once a frame
   * has passed.
   */
  const compositionStart = () => queue()
  const compositionEnd = () => {
    if (cancelCompositionFrame !== null) cancelCompositionFrame()
    cancelCompositionFrame = requestFrame({
      write() {
        cancelCompositionFrame = null
        queue()
      },
    })
  }

  /** The shipped faces arrive after the first frame and wrap differently, so the caret is measured again. */
  const facesLoaded = (event: FontFaceSetLoadEvent) => {
    if (!noteFacesLoaded(event.fontfaces)) return false
    // Every empty-line reading taken before the face is wrong now; the plain
    // readings carry the generation in their key and drop themselves.
    forgetEmptyLineSpots()
    return true
  }

  const unbind = bindCaretEvents({
    sync: queue,
    afterFocusChange: watch.syncAfterFocusChange,
    typed: markTyped,
    key: noteKey,
    clearEndKey,
    plainScroll: followPlainScroll,
    fieldInput,
    compositionStart,
    compositionEnd,
    facesLoaded,
  })

  return {
    resync: queue,
    dispose: () => {
      disposed = true
      if (cancelFrame !== null) cancelFrame()
      cancelFrame = null
      if (cancelTransitionFrame !== null) cancelTransitionFrame()
      cancelTransitionFrame = null
      if (cancelCompositionFrame !== null) cancelCompositionFrame()
      cancelCompositionFrame = null
      unbind()
      watch.stopAll()
      for (const [input, layer] of layers) releaseCaret(input, layer)
      layers.clear()
      probeHome.remove()
    },
  }
}