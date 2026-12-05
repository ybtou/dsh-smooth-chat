import { CARET_ATTR } from '../../../constants'
import { drawCaret } from './draw'
import { adoptCaretColour } from './host'
import { type CaretLayer, hideCaret, layerFor, releaseCaret } from './layer'
import { caretClipToField } from './measure-plain'
import type { CaretPlan } from './plan'

export interface ApplyDeps {
  /** One drawn state per editable surface. */
  layers: Map<HTMLElement, CaretLayer>
  /** The rich surface's content watch goes too when its surface leaves the page. */
  dropWatch(input: HTMLElement): void
  observeComposer(input: HTMLElement): void
  /** Give the transition back on the frame after an instant landing. */
  queueTransitionFrame(write: () => void): void
  isDisposed(): boolean
}

/**
 * The pass's write phase: the caret the read phase resolved is drawn. Every
 * failed step here hands the native caret back rather than leaving the surface
 * with none — a transparent native caret beside no drawn one is the one failure
 * that really hurts a reader.
 */
export function applyCaretPlan(pending: CaretPlan, deps: ApplyDeps) {
  const { layers } = deps
  const target = pending.target
  for (const [input, layer] of layers) {
    // A session switch replaces the whole input area, and answering a question
    // card or saving a queued row unmounts one whole; the caret that came
    // along goes with it.
    if (!input.isConnected) {
      releaseCaret(input, layer)
      layers.delete(input)
      // Its content watch goes too: a subscription left behind would keep the
      // removed surface and its subtree in the bus's registry.
      deps.dropWatch(input)
      continue
    }
    if (input === target) continue
    // The caret is not this surface's, or there is none: hide the drawn one and
    // give the native caret back. The mark only stands while a drawn caret
    // really exists, so taking it away is safe at any other time.
    hideCaret(layer)
    input.removeAttribute(CARET_ATTR)
  }
  if (target === null) return
  const layer = layerFor(target, pending.hostShape, { layers, observeComposer: deps.observeComposer })
  if (layer === null) return
  // The mark is written only after a caret was really drawn: every failed
  // measurement returns to the start rather than holding on.
  const reading = pending.reading
  if (reading === null) {
    target.removeAttribute(CARET_ATTR)
    hideCaret(layer)
    return
  }
  if (!target.hasAttribute(CARET_ATTR) && pending.colour !== null) adoptCaretColour(pending.colour, layer.caret)
  // A plain surface's own scrolled-away part is not drawn. That is not a
  // failed measurement — the native caret is invisible there too — so the mark
  // still stands. The clip goes by the box the measurement read.
  const box = reading.field === null ? reading.box : caretClipToField(target, reading.field, reading.box)
  // The layer may have been rebuilt onto another host since the read, in which
  // case its box was not read and is read here.
  if (box === null || !(box.height > 0)) {
    target.removeAttribute(CARET_ATTR)
    hideCaret(layer)
    return
  }
  const sameHost = layer.host === pending.host
  drawCaret(layer, box, sameHost ? pending.hostRect : null, sameHost ? pending.hostEdge : null, {
    isDisposed: deps.isDisposed,
    queueTransitionFrame: deps.queueTransitionFrame,
  })
  target.setAttribute(CARET_ATTR, '')
}