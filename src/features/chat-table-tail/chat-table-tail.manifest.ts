import type { FeatureManifest } from '../../core/feature'

export default {
  id: 'chatTableTail',
  order: 261,
  contracts: ['chat.node-slot', 'chat.slot-changed'],
  stylesheets: [],
} satisfies FeatureManifest
