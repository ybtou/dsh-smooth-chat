import type { FeatureManifest } from '../../core/feature'

export default {
  id: 'chatFollow',
  order: 190,
  contracts: ['chat.flow', 'chat.following-tail', 'chat.phase', 'chat.running', 'chat.scroller', 'chat.shimmer', 'chat.streaming', 'chat.think-row', 'chat.think-running', 'fold.disclosure', 'fold.disclosure-header', 'fold.expanded', 'process.body', 'process.content', 'process.expanded-mode'],
  stylesheets: [{ file: 'chat-follow.css', rank: 160 }],
} satisfies FeatureManifest
