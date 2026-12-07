import type { FeatureManifest } from '../../core/feature'

export default {
  id: 'chatTempo',
  order: 262,
  contracts: ['chat.node-slot', 'chat.slot-changed', 'chat.streaming'],
  stylesheets: [],
} satisfies FeatureManifest
