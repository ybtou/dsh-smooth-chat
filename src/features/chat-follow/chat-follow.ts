import { CHAT_FOLLOW_ATTR } from '../../constants'
import type { HostContext } from '@dsh-smooth-chat/engine/host'
import { submissionHolds } from '@dsh-smooth-chat/engine/scroll-owner'
import { createChatFollowGuard } from './follow-guard'
import { createChatProcessFollow } from './process-follow'
import type { Ui } from '../../core/feature'

/*
 * The stream slide and the capped process group's follow, ported from
 * dsh-claude-style's chat-follow (itself from dsh-chat-ux).
 *
 * The watch that drives the stream slide is in follow-guard.ts; the slide
 * itself is in stream-slide.ts; every position write is the scroll owner's
 * (engine/scroll-owner.ts, D40); the catch-up inside a capped body is in
 * process-follow.ts.
 */
/**
 * Install both halves of the follow behaviour and mark the page for its
 * stylesheet (the capped body's vertical-only scroll). The install keeps this
 * uninstalled while dsh-chat-ux, which drives the same moments and writes the
 * same scroll positions, is on the page; this teardown hands the chat area
 * back whole.
 */
export function install(_ctx: HostContext, ui: Ui) {
  const stopGuard = createChatFollowGuard({
    // Only an opening roll needs the follow to stand down (glide/busy.ts).
    foldOpening: () => ui.chatFold !== undefined && ui.chatFold !== null && ui.chatFold.isOpening(),
    // The send flight owns the reader's entrance while it is installed: the
    // slide stands down exactly while the flight reads the row's own box. The
    // engine's submission window is the answer on a page without it.
    submissionHeld: () => (ui.chatSend === undefined || ui.chatSend === null ? submissionHolds() : ui.chatSend.isEntering()),
  })
  const stopProcess = createChatProcessFollow()
  document.body.setAttribute(CHAT_FOLLOW_ATTR, '')
  return () => {
    document.body.removeAttribute(CHAT_FOLLOW_ATTR)
    stopGuard()
    stopProcess()
  }
}
