/**
 * Write the feature registry: which directories this package ships, each one's
 * manifest, its installer and the text of every sheet it may name.
 *
 * A feature is a directory: `<name>/<name>.manifest.ts`, `<name>/<name>.ts` and
 * the stylesheets beside them. Listing them by hand meant three files to edit
 * and two keys to keep in step; this scan is the only place the set lives, so
 * adding a feature is adding a directory and running the build.
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const featuresDir = join(root, 'src', 'features')
const outFile = join(featuresDir, 'registry.generated.ts')

const camel = (name) => name.replace(/-([a-z0-9])/g, (_, c) => c.toUpperCase())

const dirs = readdirSync(featuresDir)
  .filter((name) => statSync(join(featuresDir, name)).isDirectory())
  .sort()

const features = []
for (const dir of dirs) {
  const manifestFile = `${dir}.manifest.ts`
  const installFile = `${dir}.ts`
  if (!statExists(join(featuresDir, dir, manifestFile))) continue
  if (!statExists(join(featuresDir, dir, installFile))) {
    throw new Error(`features/${dir} holds no ${installFile}: a feature needs manifest and installer`)
  }
  const sheets = readdirSync(join(featuresDir, dir))
    .filter((name) => name.endsWith('.css'))
    .sort()
  // A manifest that names a sheet the directory does not hold would ship a
  // feature whose stylesheet is missing, and the sheet record would answer
  // undefined at mount: refuse the name here, where the directory is known.
  const manifestText = readFileSync(join(featuresDir, dir, manifestFile), 'utf8')
  for (const [, named] of manifestText.matchAll(/\bfile:\s*'([^']+)'/g)) {
    if (sheets.includes(named)) continue
    throw new Error(`features/${dir}/${manifestFile} names stylesheet "${named}", which ${dir}/ does not hold`)
  }
  features.push({ dir, manifestFile, installFile, sheets })
}

function statExists(path) {
  try {
    return statSync(path).isFile()
  } catch {
    return false
  }
}

const lines = []
lines.push('/**')
lines.push(' * Written by scripts/generate.mjs — do not edit.')
lines.push(' *')
lines.push(' * Every feature is a directory holding its manifest, its installer and the')
lines.push(' * sheets those name. This module is the only list of them: the feature array')
lines.push(' * and the sheet text are read from here, so adding a feature adds a directory.')
lines.push(' */')
lines.push('')
lines.push("import type { Feature, FeatureManifest } from '../core/feature'")
lines.push('')
for (const feature of features) {
  const base = camel(feature.dir)
  lines.push(`import ${base}Manifest from './${feature.dir}/${feature.manifestFile.replace(/\.ts$/, '')}'`)
  lines.push(`import { install as install${base[0].toUpperCase()}${base.slice(1)} } from './${feature.dir}/${feature.installFile.replace(/\.ts$/, '')}'`)
  feature.sheets.forEach((sheet, index) => {
    lines.push(`import ${base}Sheet${index} from './${feature.dir}/${sheet.replace(/\.css$/, '')}.css'`)
  })
}
lines.push('')
lines.push('/** Every feature this plugin ships, in directory order; `order` decides the rest. */')
lines.push('export const FEATURES: readonly Feature[] = [')
for (const feature of features) {
  const base = camel(feature.dir)
  lines.push(`  { ...${base}Manifest, install: install${base[0].toUpperCase()}${base.slice(1)} },`)
}
lines.push(']')
lines.push('')
lines.push('/** A manifest beside the text of each sheet file it may name. */')
lines.push('export interface FeatureSource {')
lines.push('  manifest: FeatureManifest')
lines.push('  sheets: Readonly<Record<string, string>>')
lines.push('}')
lines.push('')
lines.push('/** The same features, paired with the sheet text their manifests point at. */')
lines.push('export const FEATURE_SOURCES: readonly FeatureSource[] = [')
for (const feature of features) {
  const base = camel(feature.dir)
  const entries = feature.sheets.map((sheet, index) => `'${sheet}': ${base}Sheet${index}`)
  lines.push(`  { manifest: ${base}Manifest, sheets: ${entries.length === 0 ? '{}' : `{ ${entries.join(', ')} }`} },`)
}
lines.push(']')
lines.push('')

const next = lines.join('\n')
const previous = statExists(outFile) ? readFileSync(outFile, 'utf8') : ''
if (next !== previous) writeFileSync(outFile, next)
console.log(`features: ${features.length} (${outFile.replace(root + '\\', '')} ${next === previous ? 'unchanged' : 'updated'})`)
