import type { FeatureManifest } from '../../core/feature'

export default {
  id: 'chatTable',
  order: 259,
  contracts: ['chat.streaming'],
  stylesheets: [{ file: 'chat-table.css', rank: 58 }],
} satisfies FeatureManifest
