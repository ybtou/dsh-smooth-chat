/**
 * The two sheets this half mounts: the main one, carrying the token block and
 * the feature sheets in the order their manifests declare, and the reveal's
 * step rules, which stand only while the reveal runs (D108).
 * Both go through the engine's mount, so each carries the package's tag and
 * only its own generation may remove it.
 */

import { mountStylesheet, parkForeignSheets as park } from '@dsh-smooth-chat/engine/stylesheet'
import { FOREIGN_SHEET_TAG, PACKAGE_NAME, REVEAL_PLUGIN_CSS, REVEAL_STYLE_ID, STYLE_ID, STYLE_PLUGIN_CSS } from '../constants'
import { TOKEN_CSS } from '../theme/tokens'

/** The selector an untagged stylesheet wears before this package claims the head's sheets. */
const UNTAGGED_SHEET_SELECTOR = 'head > style:not([data-plugin])'

/** Tag the sheets other packages put on the page, so this package's bookkeeping leaves them alone. */
export function parkForeignSheets() {
  park(UNTAGGED_SHEET_SELECTOR, STYLE_ID, FOREIGN_SHEET_TAG)
}

/**
 * Mount the token block and the sheets the install hands in.
 *
 * @param sheets - the feature sheets in rank order; the token block goes first.
 * @returns the stop for this generation.
 */
export function mountMainStylesheet(sheets: readonly string[]) {
  return mountStylesheet({
    id: STYLE_ID,
    text: [TOKEN_CSS, ...sheets].join('\n'),
    packageName: PACKAGE_NAME,
    pluginCss: STYLE_PLUGIN_CSS,
  })
}

/** Mount the reveal's step rules; @returns the stop for this generation. */
export function mountRevealStylesheet(text: string) {
  return mountStylesheet({ id: REVEAL_STYLE_ID, text, packageName: PACKAGE_NAME, pluginCss: REVEAL_PLUGIN_CSS })
}
