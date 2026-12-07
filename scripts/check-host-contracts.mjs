/**
 * Which of the host marks this plugin reads does a given host version still
 * write?
 *
 * The plugin detects host shapes at runtime instead of branching on a version,
 * so a mark the host stopped writing is a feature that silently stops working:
 * the selector simply matches nothing and nothing is reported. This is the check
 * that answers it before a release, in one command.
 *
 * The marks are read off `src/contracts/dom.ts`, so the list cannot drift from
 * what the code actually asks for.
 *
 * Usage: node scripts/check-host-contracts.mjs <version> [version ...]
 *   e.g. node scripts/check-host-contracts.mjs 0.2.2-rc.5 0.2.3-alpha.4
 *
 * The packages are fetched once into `.debug/hosts/` and reused.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

/** The packages whose bundles carry the marks this plugin reads. */
const PACKAGES = [
  'dsh-client-ui-chat',
  'dsh-client-ui-tool',
  'dsh-client-ui-slots',
  'dsh-client-ui-primitives',
  'dsh-client-ui-conversation',
  // The page's dark-theme mark is written by the theme package, not by chat.
  'dsh-client-ui-theme',
]

const versions = process.argv.slice(2)
if (versions.length === 0) {
  console.error('usage: node scripts/check-host-contracts.mjs <version> [version ...]')
  process.exit(2)
}

/**
 * Every `data-...` mark the contract file names, wherever it appears: a bare
 * attribute constant, a selector string, or inside a template literal. Reading
 * only the bare form would miss most of them.
 */
/**
 * Marks the contract file names that are not the host's to write.
 *
 * `data-plugin` is what a third-party plugin stamps on its own stylesheet, and
 * `src/core/stylesheet.ts` looks for it to park a foreign sheet. No host package
 * writes it, so asking whether the host still does is the wrong question.
 */
const NOT_HOST_MARKS = new Set(['data-plugin'])

/**
 * Every `data-...` mark the contract file names, wherever it appears: a bare
 * attribute constant, a selector string, or inside a template literal. Reading
 * only the bare form would miss most of them.
 */
function contractMarks() {
  const text = readFileSync('src/contracts/dom.ts', 'utf8')
  return [...new Set([...text.matchAll(/data-[a-z0-9-]+/g)].map((match) => match[0]))]
    .filter((mark) => !NOT_HOST_MARKS.has(mark))
    .sort()
}

/** Fetch and unpack one package version, once. */
function ensurePackage(version, name) {
  const dir = join('.debug', 'hosts', version, name)
  if (existsSync(join(dir, 'package', 'lib'))) return dir
  mkdirSync(dir, { recursive: true })
  const url = `https://registry.npmjs.org/@deepseek-ai/${name}/-/${name}-${version}.tgz`
  try {
    execFileSync('curl', ['-sSL', '-o', join(dir, 'pkg.tgz'), url])
    execFileSync('tar', ['-xzf', join(dir, 'pkg.tgz'), '-C', dir])
  } catch {
    return null
  }
  return existsSync(join(dir, 'package', 'lib')) ? dir : null
}

/** Every byte of the version's bundles, as one string. */
function bundle(version) {
  let text = ''
  for (const name of PACKAGES) {
    const dir = ensurePackage(version, name)
    if (dir === null) continue
    const lib = join(dir, 'package', 'lib')
    for (const file of readdirSync(lib)) {
      if (file.endsWith('.js')) text += readFileSync(join(lib, file), 'utf8') + '\n'
    }
  }
  return text
}

const marks = contractMarks()
const texts = new Map()
for (const version of versions) texts.set(version, bundle(version))

const width = Math.max(...marks.map((mark) => mark.length), 10)
const header = 'mark'.padEnd(width) + versions.map((version) => version.padEnd(15)).join('')
console.log(header)
console.log('-'.repeat(header.length))

let missing = 0
let legacy = 0
for (const mark of marks) {
  const cells = versions.map((version) => {
    if (texts.get(version).includes(mark)) return 'yes'
    // A mark an older version carries and the newest does not is a tag the host
    // retired, not a contract this plugin reads off the release being prepared:
    // the readers try both spellings (`data-plugin-css` then `data-path`).
    return version === versions[versions.length - 1] ? 'retired' : '-'
  })
  // A mark is a problem when no served version carries it at all.
  const anywhere = versions.some((version) => texts.get(version).includes(mark))
  if (!anywhere) missing += 1
  else if (cells[cells.length - 1] === 'retired') legacy += 1
  console.log(mark.padEnd(width) + cells.map((cell) => cell.padEnd(15)).join(''))
}

console.log()
const newest = versions[versions.length - 1]
const note = legacy === 0 ? '' : ` (${legacy} retired by ${newest}, still read on older ones)`
console.log(missing === 0
  ? `all ${marks.length} marks present in a served version${note}`
  : `${missing} of ${marks.length} marks missing from every served version`)
process.exit(missing === 0 ? 0 : 1)
