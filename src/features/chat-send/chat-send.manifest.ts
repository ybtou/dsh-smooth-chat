import type { FeatureManifest } from '../../core/feature'

/**
 * The reader's own message flies from the composer card to the row it lands
 * on. Upstream offers a second entrance (the message growing where it lands);
 * this plugin has one — the flight — so the feature carries no switch.
 */
export default {
  id: 'chatSend',
  order: 230,
  contracts: ['chat.flow', 'chat.user-kind', 'chat.user-row', 'chat.message-bubble', 'composer.card', 'composer.echo', 'composer.input', 'composer.scroll'],
  stylesheets: [{ file: 'send-flight.css', rank: 200 }],
} satisfies FeatureManifest
