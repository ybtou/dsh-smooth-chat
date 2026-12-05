import { type CaretBox, type CaretReading, type CaretSpot, CARET_MIRRORED_PROPERTIES } from './params'
import { caretFaceGeneration } from './faces'
import { takePlainSpot } from './probe'

/**
 * The plain road: a textarea or a field of the skin's own keeps its text in a
 * value the browser lays out, so the caret is found by laying the same words out
 * in a hidden mirror and reading the marker's box.
 */

/** The surfaces measured through a hidden mirror: a seat textarea, or a field of the skin's own. */
type PlainSurface = HTMLTextAreaElement | HTMLInputElement

/** The key a remembered spot was taken under, and the spot itself. */
interface RememberedSpot {
  key: string
  spot: CaretSpot | null
}

/** What each surface's probe last said, dropped when its key changes. */
const plainSpots = new WeakMap<PlainSurface, RememberedSpot>()

/**
 * Measure a plain surface through a hidden mirror, cached by words, offset, End
 * key, styles and width. End measures the previous character so a soft wrap
 * lands on the line the native caret draws after.
 */
export function caretMeasurePlain(input: PlainSurface, endKeyed: boolean, probeHome: Element | null): CaretReading | null {
  if (probeHome === null) return null
  // Snapshot the field's geometry for clipping and drawing in this frame.
  const field = DOMRect.fromRect(input.getBoundingClientRect())
  const style = getComputedStyle(input)
  const paddingX = Number.parseFloat(style.paddingLeft) + Number.parseFloat(style.paddingRight)
  const width = Math.max(0, input.clientWidth - (Number.isFinite(paddingX) ? paddingX : 0))
  // The caller only comes here for a collapsed selection: start and end are one spot.
  const caretAt = input.selectionEnd
  // A field type the browser keeps no selection for has no caret to place.
  if (caretAt === null) return null
  const copied = CARET_MIRRORED_PROPERTIES.map(name => style.getPropertyValue(name))
  const key = `${caretFaceGeneration()}\u0000${endKeyed ? 'end' : 'plain'}\u0000${caretAt}\u0000${width}\u0000${input.value}\u0000${copied.join('\u0000')}`
  const remembered = plainSpots.get(input)
  let spot: CaretSpot | null = null
  if (remembered === undefined || remembered.key !== key) {
    const paddingY = (Number.parseFloat(style.paddingTop) || 0) + (Number.parseFloat(style.paddingBottom) || 0)
    spot = takePlainSpot({
      value: input.value,
      caretAt,
      endKeyed,
      width,
      copied,
      singleLine: input instanceof HTMLInputElement,
      contentHeight: input.clientHeight - paddingY,
      fallbackLine: Number.parseFloat(style.lineHeight),
      fallbackFont: Number.parseFloat(style.fontSize),
    }, probeHome)
    plainSpots.set(input, { key, spot })
  } else {
    spot = remembered.spot
  }
  if (spot === null) return null
  // The spot is inside the padding box; subtract the surface's scroll.
  return {
    box: {
      left: field.left + input.clientLeft + spot.dx - input.scrollLeft,
      top: field.top + input.clientTop + spot.dy - input.scrollTop,
      height: spot.height,
    },
    field,
  }
}

/** Clip the drawn caret to the textarea's visible box, matching native clipping. */
export function caretClipToField(input: Element, field: DOMRect, box: CaretBox): CaretBox | null {
  const clipTop = field.top + input.clientTop
  const clipBottom = clipTop + input.clientHeight
  const top = Math.max(box.top, clipTop)
  const bottom = Math.min(box.top + box.height, clipBottom)
  if (bottom - top < 1) return null
  return { left: box.left, top, height: bottom - top }
}
