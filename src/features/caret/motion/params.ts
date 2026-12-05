/**
 * The caret's own numbers, its mark names, and the shapes the two measuring
 * roads hand back. Every value here is read by the script alone; the stylesheet
 * names the same blink by hand (caret.css).
 */

/** The blink animation, by name: every move restarts the animation this name finds. */
export const CARET_BLINK_NAME = 'dsh-claude-caret-blink'
/** The drawn caret's colour, set on the element itself: read off the native caret when taking over. */
export const CARET_COLOR_PROPERTY = '--dsh-claude-caret-color'
/** How long after a focus change to look again: a session switch leaves frames between the focus and a ready selection. */
export const CARET_FOCUS_SETTLE_MS = 120

/** A caret's viewport box: its left edge, its top and its height. */
export interface CaretBox {
  left: number
  top: number
  height: number
}

/** A caret box plus the input box used for clipping and repeated reads. */
export interface CaretReading {
  box: CaretBox
  field: DOMRect | null
}

/**
 * Where a probe's own measurement put the caret, relative to the input's box:
 * how far the text box sits from the padding box's start, and how tall the line
 * is. Both are decided by the words and the styles the probe copies, never by
 * where the input stands on the page, so they survive a re-measure.
 */
export interface CaretSpot {
  dx: number
  dy: number
  height: number
}

/** Styles that decide the empty line's text box and height. */
export const CARET_PROBE_PROPERTIES = ['padding', 'font-family', 'font-size', 'font-weight', 'font-style', 'line-height']

/** Every style that moves a glyph or a wrap: omitting one misplaces the caret. */
export const CARET_MIRRORED_PROPERTIES = [
  'direction', 'font-family', 'font-size', 'font-size-adjust', 'font-stretch', 'font-style',
  'font-variant', 'font-weight', 'font-feature-settings', 'font-variation-settings', 'font-kerning',
  'letter-spacing', 'word-spacing', 'line-height', 'text-align', 'text-indent', 'text-transform',
  'tab-size', 'white-space', 'word-break', 'overflow-wrap', 'hyphens',
  'padding-top', 'padding-right', 'padding-bottom', 'padding-left',
]
