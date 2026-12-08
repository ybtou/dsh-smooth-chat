import { buildElement } from '../engine/dom'

/**
 * The sweep band: a window laid over an owner's box, with one tinted copy of its
 * words crossing back under a moving mask (chat-fold/fold.css).
 *
 * Ported from dsh-claude-style's shared/sweep-band.ts. The band's own copy is
 * decorative: it is hidden from assistive tech and inert, so a reader never meets
 * the words twice.
 */

/** The window: the band's mask, laid over its owner's box. */
export const SWEEP_BAND_CLASS = 'dsh-claude-sweep-band'
/** The tinted copy inside the window, crossing back. */
export const SWEEP_GLYPHS_CLASS = 'dsh-claude-sweep-glyphs'

/** Null lets the owner provide glyph markup; otherwise `data-text` generates it. */
export function buildSweepBand(text: string | null) {
  const band = buildElement('span', SWEEP_BAND_CLASS)
  band.setAttribute('aria-hidden', 'true')
  band.inert = true
  const glyphs = buildElement('span', SWEEP_GLYPHS_CLASS)
  if (text !== null) glyphs.setAttribute('data-text', text)
  band.appendChild(glyphs)
  return { band, glyphs }
}
