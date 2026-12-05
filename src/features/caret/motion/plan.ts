import { CARET_ATTR } from '../../../constants'
import { caretSurfaceOf } from '../surface'
import { noteMeasuredFamily } from './faces'
import { type CaretHostEdge, type CaretHostShape, nativeCaretColour, readHostEdge, readHostShape } from './host'
import { caretMeasurePlain } from './measure-plain'
import { caretMeasureRich } from './measure-rich'
import type { CaretReading } from './params'

/** What the read phase resolved, for the write phase of the same frame. */
export interface CaretPlan {
  target: HTMLElement | null
  host: HTMLElement | null
  hostRect: DOMRect | null
  reading: CaretReading | null
  /** The native caret's colour, read before the mark is written. */
  colour: string | null
  /** The host's padding-box border and scroll, read with the box. */
  hostEdge: CaretHostEdge | null
  /** The host's display and position, read when no layer stands on it yet. */
  hostShape: CaretHostShape | null
}

export interface PlanDeps {
  /** Whether the last move was the End key, which decides the side a soft wrap's offset means. */
  endKeyed(): boolean
  /** Where the measuring probes are built. */
  probeHome: Element
  /** The host a layer already stands on for this surface, if any. */
  layerHost(target: HTMLElement): HTMLElement | null
  /** Watch a rich surface for the changes no selection event reports. */
  observeComposer(input: HTMLElement): void
}

/**
 * The pass's read phase: whose caret this frame draws, and where it sits. Every
 * box and style it reads belongs to the layout the frame started with, so the
 * write phase can place the caret without forcing one of its own.
 */
export function resolveCaretPlan(deps: PlanDeps): CaretPlan {
  // An input-method composition keeps the same drawn caret width as ordinary
  // typing. Its collapsed range is measured where the IME puts it, and the
  // settle after compositionend measures the committed selection once more.
  const selection = document.getSelection()
  const active = document.activeElement
  const kind = active instanceof HTMLElement ? caretSurfaceOf(active) : null
  // A rich surface holding the focus is watched even before it is editable:
  // contenteditable goes false for a moment on a session switch, and watching
  // the attribute is the only way to catch its return.
  if (kind === 'rich' && active instanceof HTMLElement) deps.observeComposer(active)
  // A caret only exists on the editable surface holding the focus: the hero
  // input has none, and with several sessions only one holds it. A selection
  // (a candidate word during composition included) has no caret.
  let target: HTMLElement | null = null
  let range: Range | null = null
  if (kind === 'rich' && active instanceof HTMLElement && active.isContentEditable
    && selection !== null && selection.isCollapsed && selection.rangeCount > 0) {
    const candidate = selection.getRangeAt(0)
    if (active.contains(candidate.startContainer)) {
      target = active
      range = candidate
    }
  }
  if (kind === 'plain' && (active instanceof HTMLTextAreaElement || active instanceof HTMLInputElement)
    && active.selectionStart === active.selectionEnd) {
    target = active
  }
  if (target === null) {
    return { target: null, host: null, hostRect: null, reading: null, colour: null, hostEdge: null, hostShape: null }
  }
  const reading = target instanceof HTMLTextAreaElement || target instanceof HTMLInputElement
    ? caretMeasurePlain(target, deps.endKeyed(), deps.probeHome)
    : range === null ? null : caretMeasureRich(target, range, deps.probeHome)
  // The faces this surface is drawn in are the ones whose arrival moves it.
  noteMeasuredFamily(target)
  // The layer's host is the surface's parent, and the drawn caret is placed
  // against its box: read here for the same reason the caret is.
  const host = target.parentElement instanceof HTMLElement ? target.parentElement : null
  // The native caret's colour is readable only while the mark is not written
  // yet, and reading it here keeps it in the frame's read phase.
  const colour = target.hasAttribute(CARET_ATTR) ? null : nativeCaretColour(target)
  return {
    target,
    host,
    hostRect: host === null ? null : host.getBoundingClientRect(),
    reading,
    colour,
    hostEdge: host === null ? null : readHostEdge(host),
    // A session switch brings a new input area, whose parent has no layer yet:
    // its style is read here, beside the box, where the write phase would
    // compute the styles of the transcript the switch just mounted.
    hostShape: host === null || deps.layerHost(target) === host ? null : readHostShape(host),
  }
}