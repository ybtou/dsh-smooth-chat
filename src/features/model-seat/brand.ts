import { BRAND_RULES, COMBINE_SVGS, COMBINE_WORDS } from './brand-data.generated'

/**
 * Which vendor a model belongs to, and the lockup its row draws.
 *
 * Ported from the theme package's features/model/brand.ts and the brand half of
 * shared/model-copy.ts: a rule is tried against the model's id and then its
 * display name, both folded to lower case, and the first rule that claims
 * either names the brand. The id outranks the name, and within one candidate
 * the rule list's own order decides — which is why SenseNova's rule has to
 * precede Amazon Nova's.
 *
 * The lockups are art: the row keeps the catalog's name for assistive
 * technology (a hidden span beside the drawing carries it), so the row is still
 * addressed by the name the host holds.
 */

/** The brand a model's row wears, or null when no rule claims it. */
export function modelBrand(modelId: unknown, modelName: unknown): string | null {
  const id = textOf(modelId)
  const name = textOf(modelName)
  const candidates = name === '' || name === id ? [id] : [id, name]
  for (const candidate of candidates) {
    for (const rule of BRAND_RULES) {
      if (new RegExp(rule.match, 'i').test(candidate)) return rule.brand
    }
  }
  return null
}

/** Whether the lockup's word stands in the catalog name, and where. */
export function modelCombine(brand: string | null, name: string) {
  if (brand === null || COMBINE_SVGS[brand] === undefined) return null
  const word = COMBINE_WORDS[brand]
  const at = word === undefined ? -1 : name.toLowerCase().indexOf(word.toLowerCase())
  return { id: brand, word, svg: COMBINE_SVGS[brand], at }
}

function textOf(value: unknown): string {
  return typeof value === 'string' ? value.toLowerCase() : ''
}

/**
 * The name line of a row as the parts it is drawn from: the words before the
 * vendor's, the lockup in the vendor's place, the words after, and the whole
 * display name for assistive technology.
 *
 * @param name - the catalog's display name.
 * @param brand - the brand the row wears, or null.
 * @returns `null` when the brand has no artwork: the row then shows its name as
 *   plain text and nothing else has to be drawn.
 */
export function labelParts(name: string, brand: string | null) {
  const mark = modelCombine(brand, name)
  if (mark === null) return null
  const head = mark.at === -1 ? '' : name.slice(0, mark.at)
  // The word's own separator goes with the word: the lockup's margin stands in
  // for it, so the label does not end up with two gaps.
  const tail = mark.at === -1 ? name : name.slice(mark.at + (mark.word?.length ?? 0)).replace(/^[s-–—]+/, '')
  return { head, svg: mark.svg, tail }
}
