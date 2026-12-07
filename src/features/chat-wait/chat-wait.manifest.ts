import type { FeatureManifest } from '../../core/feature'

/**
 * The host's running line, drawn by this plugin so it can say how long the turn
 * has waited and whether that wait is longer than this session's usual first
 * word.
 *
 * The host draws `深度求索中，用时 N 秒` itself (RunningStatus.tsx), with its own
 * clock, whale tail and shimmer. What it cannot say is whether the wait has
 * passed the session's own first-word time, because that figure lives in the
 * session's statistics rather than in the DOM. So the line is drawn here, in
 * the host's own row, and the host's copy of the sentence is hidden under it.
 */
export default {
  id: 'chatWait',
  order: 208,
  contracts: ['chat.running', 'chat.flow', 'chat.scroller', 'session.stats'],
  stylesheets: [{ file: 'chat-wait.css', rank: 215 }],
} satisfies FeatureManifest
