/**
 * The step rules the token reveal paints with: one `::highlight` per step,
 * each carrying the share of the run colour the characters of that step take.
 * The name the engine registers and the name here are cut from one constant, so
 * a rule never outlives the highlight it paints.
 */

import { STREAMING_ATTRIBUTE } from '@dsh-smooth-chat/contracts/dom'
import {
  CHAT_REVEAL_ATTR,
  CHAT_REVEAL_COLOR_VAR,
  CHAT_REVEAL_HIGHLIGHT_PREFIX,
  CHAT_REVEAL_RUN_ATTR,
  CHAT_REVEAL_STEPS,
  STYLE_STAMP_ATTR,
} from '../../constants'
import { fadeOpacityAt } from '../../shared/fade'

/** The elements the rules re-match over: a streaming answer's run under this package's stamp. */
const SCOPE = `body[${STYLE_STAMP_ATTR}][${CHAT_REVEAL_ATTR}] [${STREAMING_ATTRIBUTE}] [${CHAT_REVEAL_RUN_ATTR}]`

/** The stylesheet text: one rule per step, brightest at the end of the run. */
export function revealStepsSheet() {
  const rules: string[] = []
  for (let step = 0; step < CHAT_REVEAL_STEPS; step += 1) {
    const alpha = (fadeOpacityAt(step) * 100).toFixed(2)
    rules.push([
      `${SCOPE}::highlight(${CHAT_REVEAL_HIGHLIGHT_PREFIX}${step}) {`,
      `  color: color-mix(in srgb, var(${CHAT_REVEAL_COLOR_VAR}, currentColor) ${alpha}%, transparent);`,
      '}',
    ].join('\n'))
  }
  return rules.join('\n')
}
