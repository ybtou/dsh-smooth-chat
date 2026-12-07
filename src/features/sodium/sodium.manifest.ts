import type { FeatureManifest } from '../../core/feature'

/**
 * The host's costly style rules, rewritten in place to read attributes this
 * plugin keeps.
 *
 * Nothing on the page looks different: the rewrite is the same gaps, the same
 * spacing, computed from a cheap selector. It is the one feature here that
 * touches the host's own stylesheets, so it fails closed — a rule it does not
 * recognize is left exactly as the host wrote it, and the teardown restores
 * every rule it did rewrite.
 */
export default {
  id: 'sodium',
  order: 5,
  contracts: [
    'chat.flow-slot',
    'chat.node',
    'chat.flow-block',
    'chat.running',
    'chat.group-part',
    'chat.group-part-response',
    'chat.user-row',
    'chat.pending-steering',
    'chat.steering-batch',
    'composer.echo',
    'head.plugin-sheets',
    'head.plugin-sheet-path',
    'head.plugin-style-path',
  ],
  stylesheets: [],
} satisfies FeatureManifest
