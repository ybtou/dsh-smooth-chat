import type { HostContext } from '@dsh-smooth-chat/engine/host'
import type { Ui } from '../../core/feature'
import { createCaretMotion } from './caret-motion'

/**
 * Install the caret motion, ported from dsh-claude-style's caret (itself from
 * dsh-chat-ux): the drawn caret glides to every new place.
 *
 * Upstream lets a reader turn the takeover off; this plugin's answer is always
 * "typing", so the mode the engine reads is a constant. The surface the reader
 * is in may already hold the focus, and no selection event follows to draw its
 * caret, so the first sync is asked for here.
 */
export function install(_ctx: HostContext, _ui: Ui) {
  const motion = createCaretMotion()
  motion.resync()
  return () => {
    motion.dispose()
  }
}
