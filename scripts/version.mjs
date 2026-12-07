/**
 * Set the build channel on the package version.
 *
 * The same source ships from four channels, and a build has to say which one it
 * came from: a reader looking at `window.__dshSmoothChatVersion` in a running
 * page should be able to tell a development build from a release candidate
 * without checking out the repository.
 *
 *   node scripts/version.mjs ci      0.5.10-ci
 *   node scripts/version.mjs dev     0.5.10-dev
 *   node scripts/version.mjs rc      0.5.10-rc.1
 *   node scripts/version.mjs rc 2    0.5.10-rc.2
 *   node scripts/version.mjs release 0.5.10
 *
 * `release` strips the channel: a published version carries no prerelease tag,
 * which is also what makes it sort above every candidate of the same number.
 * The other three are prereleases, so `0.5.10-rc.1` orders below `0.5.10` —
 * npm will not offer a candidate as an upgrade to the release it precedes.
 */

import { readFileSync, writeFileSync } from 'node:fs'

/** Every channel tag this script knows how to replace. */
const CHANNELS = ['ci', 'dev', 'rc', 'release']

/** A version with any channel tag taken off. */
const plain = (version) => version.split('-')[0]

const mode = process.argv[2]
if (!CHANNELS.includes(mode)) {
  console.error('usage: node scripts/version.mjs <' + CHANNELS.join('|') + '> [rc number]')
  process.exit(1)
}

const pkg = JSON.parse(readFileSync('package.json', 'utf8'))
const base = plain(pkg.version)

/** The tag this channel writes, or null for a release. */
const tagFor = (channel, number) => {
  if (channel === 'release') return null
  if (channel === 'rc') return 'rc.' + String(number ?? 1)
  return channel
}

const number = process.argv[3]
const tag = tagFor(mode, number)
pkg.version = tag === null ? base : base + '-' + tag
writeFileSync('package.json', JSON.stringify(pkg, null, 2) + "\n")
console.log(pkg.version)
