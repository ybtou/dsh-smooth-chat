/**
 * The vocabulary this plugin owns. Every attribute a stylesheet or a
 * neighbouring module keys on lives here, so a rename touches one file.
 *
 * Element-level marks keep the `data-dsh-claude-*` spelling the upstream theme
 * uses: the fold, the reveal and the follow negotiate through those marks, and
 * a theme package this one may sit beside writes and reads the same ones. The
 * body stamp is this package's own, so a page carrying both plugins mounts two
 * independent rule sets.
 */

import { PACKAGE_NAME } from '@dsh-smooth-chat/contracts/package'

export { PACKAGE_NAME }

/** The one stylesheet this half mounts. */
export const STYLE_ID = 'dsh-smooth-chat-style'
export const STYLE_PLUGIN_CSS = `${PACKAGE_NAME}/client.css`
/** Tags a stylesheet the page already carries from another package. */
export const FOREIGN_SHEET_TAG = `${PACKAGE_NAME}/foreign-sheet`
/** The class prefix the engine's skin seam answers with. */
export const SKIN_CLASS_PREFIX = 'dsh-smooth-chat'

/** The body stamp that marks this plugin's rules as live. */
export const STYLE_STAMP_ATTR = 'data-dsh-smooth-chat'
/** The bundle's own version, written at install so a reader can tell one build from another. */
export const VERSION_ATTR = 'data-dsh-smooth-chat-version'

/** The marks the engine reads through its skin seam. */
export const QUIET_ATTR = 'data-dsh-claude-quiet'
export const READER_HOLD_ATTR = 'data-dsh-claude-reader-hold'

/** The fold's own marks. */
export const CHAT_FOLD_ATTR = 'data-dsh-claude-chat-fold'
export const CHAT_ROLLING_ATTR = 'data-dsh-claude-rolling'

/**
 * The send flight's marks. The row the stand-in is flying to is hidden by the
 * stylesheet through `send-flight`; the stand-in itself and the links that
 * imitate its ancestors carry the other two.
 */
export const CHAT_FLYING_ATTR = 'data-dsh-claude-send-flight'
export const CHAT_SEND_GHOST_ATTR = 'data-dsh-claude-send-ghost'
export const CHAT_SEND_LINK_ATTR = 'data-dsh-claude-send-link'

/** The follow's marks; `follow-hold` also tells a waiting row it is pinned. */
export const CHAT_FOLLOW_ATTR = 'data-dsh-claude-chat-follow'
/** On the scroller for GLIDE_SETTLE_MS after the answer stops streaming: the window a finished answer's collapse lands in. */
export const CHAT_SETTLING_ATTR = 'data-dsh-claude-settling'
export const FOLLOW_HOLD_ATTR = 'data-dsh-claude-follow-hold'

/** The reveal's marks and the numbers its highlight steps are cut from. */
export const CHAT_REVEAL_ATTR = 'data-dsh-claude-chat-reveal'
export const CHAT_REVEAL_RUN_ATTR = 'data-dsh-claude-reveal-run'
/**
 * How many opacity steps one fade is drawn in.
 *
 * One step per frame at 60 Hz: the fade is 240 ms, so a step is 15 ms. Fewer
 * than that makes the sweep jump — at 8 steps each one is a 12.5% opacity
 * jump held for two frames, which reads as the text stuttering into place
 * rather than fading. More than that draws steps the screen cannot show, and
 * every step is a `::highlight` rebuilt each frame.
 */
/**
 * How many opacities one fade is drawn in. A character is painted at the opacity
 * of the step it was born in, so this is also how many distinct brightnesses the
 * tail of an answer can show: a batch wider than this many characters shares
 * steps, and its tail reads as bands rather than as characters. Sixteen bands
 * put four characters in each of a burst's first batches (chat-tempo hands a
 * burst over tens of characters a frame); thirty-two halve that.
 */
export const CHAT_REVEAL_STEPS = 32
export const CHAT_REVEAL_MIN_OPACITY = 0
export const CHAT_REVEAL_ALPHA_CURVE = 2
export const CHAT_REVEAL_HIGHLIGHT_PREFIX = 'dsh-claude-tok-'
export const CHAT_REVEAL_COLOR_VAR = '--dsh-claude-run-color'
/**
 * The caret's marks. The script writes all five: the stylesheet presses the
 * native caret down only on an element carrying CARET_ATTR, so a script that
 * never ran leaves the browser's own caret in place.
 */
export const CARET_ATTR = 'data-dsh-claude-caret'
export const CARET_LAYER_ATTR = 'data-dsh-claude-caret-layer'
export const CARET_VISIBLE_ATTR = 'data-dsh-claude-caret-visible'
export const CARET_HOST_ATTR = 'data-dsh-claude-caret-host'
/** A plain field the host laid in the composer seat; its caret is measured through a mirror. */
export const CARET_FIELD_ATTR = 'data-dsh-claude-field'

/** The reveal's own sheet: mounted with the feature, gone when it goes (D108). */
export const REVEAL_STYLE_ID = 'dsh-smooth-chat-reveal'
export const REVEAL_PLUGIN_CSS = `${PACKAGE_NAME}/reveal.css`
