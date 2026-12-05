import type { FeatureManifest } from '../../core/feature'

/**
 * Blocks arrive at a pace the reader watches, so the fade follows the same
 * switch as the rest of this plugin — always on. It draws with the Web
 * Animations API, so it mounts no stylesheet.
 */
export default {
  id: 'chatRise',
  order: 215,
  contracts: ['chat.flow-kind', 'process.content', 'process.group'],
  stylesheets: [],
} satisfies FeatureManifest
