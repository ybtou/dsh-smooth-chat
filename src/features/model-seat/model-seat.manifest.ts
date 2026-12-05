import type { FeatureManifest } from '../../core/feature'

/**
 * The composer's model seat, drawn by this plugin, with this plugin's motion
 * switches behind the same panel.
 *
 * The host's settings page exposes no extension point — no tab registry and no
 * contribution table — so a third-party tab cannot stand in it. The switches
 * live where the model does instead: the seat the reader already opens to pick
 * a model, whose panel carries a second page.
 */
export default {
  id: 'modelSeat',
  order: 245,
  contracts: ['composer.model', 'composer.overlay'],
  stylesheets: [
    { file: 'model-seat.css', rank: 240 },
    // The model list as the theme package draws it (sections, rules, rows,
    // lockups, the check). Extracted from its two sheets by
    // .debug/extract-rows-css.mjs.
    { file: 'model-rows.css', rank: 242 },
    // A line of words swapping in place: the theme package's swapping-text.css
    // and the masked highlight its copies can carry.
    { file: 'swapping-text.css', rank: 243 },
    { file: 'sweep-band.css', rank: 244 },
    // The effort card and slider rules, ported from the theme package
    // effort/effort-picker.css with this plugin body stamp.
    { file: 'effort-slider.css', rank: 241 },
  ],
} satisfies FeatureManifest
