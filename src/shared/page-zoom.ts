/**
 * CSS `zoom` scales written geometry while DOMRects stay in viewport pixels,
 * so a length read from a rect and written into a style must be divided by the
 * factor the page draws at. This plugin zooms nothing itself: the factor comes
 * from the owner of the page's zoom, and a page nobody zooms reads 1.
 */

/** The body attribute a page-zoom owner stamps with the factor it draws at. */
const PAGE_ZOOM_ATTR = 'data-dsh-claude-page-zoom'

/** The factor the page draws at. */
export function pageZoomFactor() {
  const stored = document.body.getAttribute(PAGE_ZOOM_ATTR)
  if (stored === null) return 1
  const factor = Number.parseFloat(stored)
  return Number.isFinite(factor) && factor > 0 ? factor : 1
}

/** A measured length or coordinate, in the pixels the page's own styles read. */
export function inPagePixels(value: number) {
  return value / pageZoomFactor()
}

/** The window's size, in the pixels the page's own styles read. */
export function pageViewport() {
  const factor = pageZoomFactor()
  return { width: window.innerWidth / factor, height: window.innerHeight / factor }
}

/**
 * A measured box, in the pixels the page's own styles read. A fresh box, so a
 * caller may keep the measured one for a later comparison.
 */
export function inPageBox(rect: DOMRect) {
  const factor = pageZoomFactor()
  if (factor === 1) return rect
  return new DOMRect(rect.left / factor, rect.top / factor, rect.width / factor, rect.height / factor)
}
