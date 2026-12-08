import { CHAT_FOLD_ATTR } from '../../constants'
import type { HostContext } from '@dsh-smooth-chat/engine/host'
import type { Ui } from '../../core/feature'
import { isChatFoldBusy } from './glide/busy'
import { installChatFoldGlide } from './fold-glide'
import { createMessageFold } from './message-fold'
import { createProcessFold } from './process-fold'
import { createProcessSummary } from './process-summary'
import { createReasoningFold } from './reasoning-fold'
import { createReasoningStream } from './reasoning-stream'
import { installTurnReveal } from './turn-reveal'

/*
 * Every fold behaviour, ported from dsh-claude-style's chat-fold: the glide a
 * reader's press rolls, the process groups that close behind a finished turn,
 * the thinking row that opens while the model works, and the streamed window
 * its reasoning steps through. The install owns no switch — the animation is
 * always on — and ui.chatFold lets the follow guard exclude an active glide.
 */
export function install(_ctx: HostContext, ui: Ui) {
  document.body.setAttribute(CHAT_FOLD_ATTR, '')
  const stream = createReasoningStream()
  const stopReasoning = createReasoningFold(rows => {
    for (const row of rows) stream.queueRow(row)
  })
  const stopProcess = createProcessFold()
  // The header's own sentence, drawn here so a count rolls instead of jumping.
  const summary = createProcessSummary()
  // The reader's own pasted message folds at a cap, with a toggle under it.
  const messageFold = createMessageFold()
  const stopGlide = installChatFoldGlide()
  // A turn's own row opens no body — the host un-hides its member rows instead.
  const stopTurnReveal = installTurnReveal()
  ui.chatFold = { isBusy: isChatFoldBusy }
  return () => {
    delete ui.chatFold
    stream.stop()
    stopReasoning()
    stopProcess()
    summary.stop()
    messageFold.stop()
    stopGlide()
    stopTurnReveal()
    document.body.removeAttribute(CHAT_FOLD_ATTR)
  }
}
