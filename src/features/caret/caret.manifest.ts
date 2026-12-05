import type { FeatureManifest } from '../../core/feature'

export default {
  id: 'caret',
  order: 240,
  contracts: ['composer.input', 'composer.textarea'],
  stylesheets: [{ file: 'caret.css', rank: 220 }],
} satisfies FeatureManifest
