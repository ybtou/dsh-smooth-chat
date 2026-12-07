import type { FeatureManifest } from '../../core/feature'

/**
 * The formal answer's own start takes the reading position.
 *
 * A reader who follows the tail while thinking and tool steps run is carried to
 * the first line of the answer the moment that answer starts, and the follow is
 * handed over there: he reads the answer from its first line instead of chasing
 * its last one. Without this the reader stays pinned to a tail that every batch
 * pushes up, which is what a stream reads as jerky even when nothing stutters.
 */
export default {
  id: 'chatAnchor',
  order: 195,
  contracts: ['chat.answer-row', 'chat.follow-threshold', 'chat.scroller', 'chat.streaming'],
  stylesheets: [],
} satisfies FeatureManifest