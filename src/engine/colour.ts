/** Normalize literal, `rgb()` and relative CSS colours by painting one shared pixel. */
export interface PaintedColour {
  readonly red: number
  readonly green: number
  readonly blue: number
  /** The fill's own alpha, 0–1. */
  readonly alpha: number
}

/** The canvas every read shares: the page's own are busy drawing, and one created per call would be thrown away. */
let scratch: CanvasRenderingContext2D | null = null

/** The colours already painted, by the computed value read: a stylesheet hands the same few values back for as long as its tokens stand, while a theme switch moves the value itself. */
const painted = new Map<string, PaintedColour | null>()
/** How many painted values are kept: a palette is a handful, and a page naming new values must not grow the table. */
const PAINT_LIMIT = 64

function scratchContext() {
  scratch ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  if (scratch === null) throw new Error('colour: the scratch canvas has no 2d context')
  return scratch
}

/** Paint one pixel with the value and read it back; a synchronous pixel read, so cached above. */
function paint(value: string, context: CanvasRenderingContext2D) {
  context.fillStyle = 'rgba(0, 0, 0, 0)'
  context.fillStyle = value
  context.clearRect(0, 0, 1, 1)
  context.fillRect(0, 0, 1, 1)
  const [red, green, blue, alpha] = context.getImageData(0, 0, 1, 1).data
  return alpha === 0 ? null : { red, green, blue, alpha: alpha / 255 }
}

/**
 * Resolve a value the canvas cannot paint on its own.
 *
 * A custom property hands back its declared text, and that text may name
 * `var()` or `color-mix()` — both are resolved by the style engine, not by
 * `fillStyle`, which silently keeps its previous value for them. Painting such
 * a value needs the engine to compute it first, so the value is worn by a
 * throwaway element and read back as the colour that element actually took.
 * A value that is already a colour goes straight through: this is not on the
 * per-frame path, but it is on every palette read.
 *
 * @param value - the declared text, as a custom property returns it.
 * @returns a colour the canvas can paint.
 */
function paintable(value: string): string {
  if (!value.includes('var(') && !value.includes('color-mix(')) return value
  const probe = document.createElement('span')
  probe.style.display = 'none'
  probe.style.color = value
  document.body.appendChild(probe)
  const resolved = getComputedStyle(probe).color
  probe.remove()
  return resolved === '' ? value : resolved
}

/** Clear to transparent first: invalid values leave `fillStyle` unchanged and must return null, not stale colour. */
export function resolveColour(value: string): PaintedColour | null {
  const known = painted.get(value)
  if (known !== undefined) return known
  const result = paint(paintable(value), scratchContext())
  if (painted.size >= PAINT_LIMIT) painted.clear()
  painted.set(value, result)
  return result
}

/** Parse ordinary `rgb()` directly; resolve other CSS colour forms through a painted pixel. */
export function colorParts(color: string) {
  const match = /^rgba?\(([^)]+)\)$/.exec(color.trim())
  if (match !== null) {
    const raw = match[1]
    if (raw === undefined) return null
    const parts = raw.split(',').map(part => Number.parseFloat(part))
    if (parts.length < 3 || parts.some(part => !Number.isFinite(part))) return null
    return parts
  }
  const paintedColour = resolveColour(color)
  return paintedColour === null ? null : [paintedColour.red, paintedColour.green, paintedColour.blue, paintedColour.alpha]
}

/** How opaque a computed colour is. An unreadable one counts as 0: an unknown colour is never taken for a fill. */
export function colorAlpha(color: string) {
  const parts = colorParts(color)
  if (parts === null) return 0
  return parts[3] ?? 1
}
