/**
 * The sheets the main style element carries, and the order they go in. Each
 * feature names its own files and ranks in its manifest, and the generated
 * registry pairs each manifest with the text of its sheets: neither the set of
 * features nor the text of a sheet is written out here.
 */

import { FEATURE_SOURCES } from './registry.generated'

/** One sheet the main element carries, with the rank that orders it. */
interface DeclaredSheet {
  rank: number
  text: string
}

const declared: DeclaredSheet[] = []

for (const source of FEATURE_SOURCES) {
  for (const sheet of source.manifest.stylesheets) {
    const text = source.sheets[sheet.file]
    // A manifest naming a file no directory holds would mount a sheet without
    // its rules and the build would still pass; refuse that here instead.
    if (text === undefined) throw new Error(`main sheets: no import for ${source.manifest.id}/${sheet.file}`)
    declared.push({ rank: sheet.rank, text })
  }
}

/** The text of each sheet the main style element carries, lowest rank first. */
export const MAIN_SHEETS: readonly string[] = declared
  .sort((left, right) => left.rank - right.rank)
  .map((sheet) => sheet.text)
