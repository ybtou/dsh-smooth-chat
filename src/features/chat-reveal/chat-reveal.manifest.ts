import type { FeatureManifest } from '../../core/feature'

export default {
  id: 'chatReveal',
  order: 210,
  contracts: ['api.highlight', 'api.highlight-constructor', 'chat.streaming', 'chat.streaming-attribute', 'conversation.session', 'conversation.session-attribute', 'shell.phase'],
  stylesheets: [],
} satisfies FeatureManifest
