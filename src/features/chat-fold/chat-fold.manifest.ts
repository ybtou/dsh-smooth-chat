import type { FeatureManifest } from '../../core/feature'

export default {
  id: 'chatFold',
  order: 200,
  contracts: ['chat.assistant-step-kind', 'chat.flow', 'chat.follow-threshold', 'chat.motion-scope', 'chat.process-answer', 'chat.process-member', 'chat.reasoning-text', 'chat.scroller', 'chat.shimmer', 'chat.shimmer-attribute', 'chat.streaming-attribute', 'chat.think-row', 'chat.think-running', 'chat.turn-attribute', 'composer.composing', 'fold.disclosure', 'fold.disclosure-header', 'fold.expanded', 'fold.skipped', 'fold.toggle', 'process.activity', 'process.body', 'process.expanded-mode', 'process.group', 'process.turn-hidden'],
  stylesheets: [{ file: 'message-fold.css', rank: 203 }, { file: 'fold.css', rank: 205 }, { file: 'fold-motion.css', rank: 210 }],
} satisfies FeatureManifest
