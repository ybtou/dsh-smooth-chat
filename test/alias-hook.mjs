/**
 * Resolves the source aliases for `node --test`: `@dsh-smooth-chat/engine/x` and
 * `@dsh-smooth-chat/contracts/x` mean `src/engine/x.ts` and `src/contracts/x.ts`,
 * the same mapping `scripts/build.mjs` gives esbuild.
 *
 * The source is written for a bundler and imports its siblings without an
 * extension (`./send-rows`), which Node's ESM resolver refuses; a relative
 * specifier with no extension is resolved to its `.ts` file here so a unit test
 * can import a module and its whole graph.
 */
import { registerHooks } from 'node:module'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const sourceRoot = new URL('../src/', import.meta.url)
const ALIAS = /^@dsh-smooth-chat\/(.+)$/

registerHooks({
  resolve(specifier, context, nextResolve) {
    const match = ALIAS.exec(specifier)
    if (match !== null) {
      const rest = /\.ts$/.test(match[1]) ? match[1] : `${match[1]}.ts`
      return nextResolve(new URL(rest, sourceRoot).href, context)
    }
    if (specifier.startsWith('.') && !/\.[cm]?[jt]sx?$/.test(specifier) && context.parentURL !== undefined) {
      const candidate = new URL(`${specifier}.ts`, context.parentURL)
      if (existsSync(fileURLToPath(candidate))) return nextResolve(candidate.href, context)
    }
    return nextResolve(specifier, context)
  },
})
