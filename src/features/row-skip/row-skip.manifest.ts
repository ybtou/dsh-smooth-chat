import type { FeatureManifest } from '../../core/feature'

export default {
  id: 'rowSkip',
  order: 257,
  contracts: ['chat.user-row', 'chat.user-kind', 'chat.steering-kind', 'chat.process-answer', 'chat.node-key', 'chat.group-part', 'chat.streaming'],
  stylesheets: [{ file: 'row-skip.css', rank: 55 }],
} satisfies FeatureManifest
