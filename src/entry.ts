/**
 * The client half's entry: hand the engine this package's vocabulary, then
 * install the chat-area motion and let the host's effect own the teardown.
 */

import { adoptSkin } from '@dsh-smooth-chat/engine/skin'
import type { HostContext } from '@dsh-smooth-chat/engine/host'
import { PACKAGE_NAME, QUIET_ATTR, READER_HOLD_ATTR, SKIN_CLASS_PREFIX, STYLE_STAMP_ATTR } from './constants'
import { installChatMotion } from './core/install'
import { installMotionAttribute, motionReduced } from './core/motion'

// Before the skin and the features: the stylesheet reads it on the first frame.
installMotionAttribute()

adoptSkin({
  packageName: PACKAGE_NAME,
  classPrefix: SKIN_CLASS_PREFIX,
  stamp: STYLE_STAMP_ATTR,
  quiet: QUIET_ATTR,
  readerHold: READER_HOLD_ATTR,
  motionReduced,
})

/** Install the chat-area motion; the host calls this once per page. */
export function apply(ctx: HostContext) {
  const teardown = installChatMotion(ctx)
  if (typeof ctx.effect === 'function') ctx.effect(() => teardown, `${PACKAGE_NAME}: chat motion`)
  return teardown
}
