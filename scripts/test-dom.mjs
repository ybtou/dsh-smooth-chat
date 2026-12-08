/**
 * Runs the DOM cases in `test/dom/*.html` in a real Chromium and reports them:
 * `reveal.html` checks that the index the reveal engine keeps matches a full
 * walk of the same container, `fold-open.html` that an opening body is measured
 * across frames before its roll starts — both need a live document
 * (`isConnected`, `compareDocumentPosition`, text nodes, layout, rAF).
 *
 * `node --test` cannot host these, so this is a second, optional command:
 * `npm run test:dom`. It needs Microsoft Edge or Chrome; the path can be given in
 * `EDGE_PATH`. Every other rule of the suite holds here too: no fixtures in the
 * repo, a throwaway profile, and the browser closed on the way out.
 */
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import * as esbuild from 'esbuild'

const here = fileURLToPath(new URL('../test/dom/', import.meta.url))
/** Each page and the module it bundles. */
const PAGES = [
  { page: 'reveal.html', entry: 'entry.ts', bundle: 'reveal.js' },
  { page: 'fold-open.html', entry: 'fold-open-entry.ts', bundle: 'fold-open.js' },
  { page: 'exit.html', entry: 'exit-entry.ts', bundle: 'exit.js' },
  { page: 'flight.html', entry: 'flight-entry.ts', bundle: 'flight.js' },
  { page: 'marker.html', entry: 'marker-entry.ts', bundle: 'marker.js' },
  { page: 'summary.html', entry: 'summary-entry.ts', bundle: 'summary.js' },
  { page: 'wait-line.html', entry: 'wait-line-entry.ts', bundle: 'wait-line.js' },
  { page: 'message-fold.html', entry: 'message-fold-entry.ts', bundle: 'message-fold.js' },
  { page: 'sodium.html', entry: 'sodium-entry.ts', bundle: 'sodium.js' },
  { page: 'reveal-gaps.html', entry: 'reveal-gaps-entry.ts', bundle: 'reveal-gaps.js' },
  { page: 'reveal-skip.html', entry: 'reveal-skip-entry.ts', bundle: 'reveal-skip.js' },
  { page: 'reveal-blank.html', entry: 'reveal-blank-entry.ts', bundle: 'reveal-blank.js' },
  { page: 'reveal-table.html', entry: 'reveal-table-entry.ts', bundle: 'reveal-table.js' },
  { page: 'table-capped.html', entry: 'table-capped-entry.ts', bundle: 'table-capped.js' },
  { page: 'table-pin.html', entry: 'table-pin-entry.ts', bundle: 'table-pin.js' },
  { page: 'slide-reuse.html', entry: 'slide-reuse-entry.ts', bundle: 'slide-reuse.js' },
  { page: 'fold-flash.html', entry: 'fold-flash-entry.ts', bundle: 'fold-flash.js' },
  { page: 'nested-pin.html', entry: 'nested-pin-entry.ts', bundle: 'nested-pin.js' },
  { page: 'process-follow.html', entry: 'process-follow-entry.ts', bundle: 'process-follow.js' },
  { page: 'bus-defer.html', entry: 'bus-defer-entry.ts', bundle: 'bus-defer.js' },
  { page: 'bus-cost.html', entry: 'bus-cost-entry.ts', bundle: 'bus-cost.js' },
  { page: 'rise.html', entry: 'rise-entry.ts', bundle: 'rise.js' },
  { page: 'overload.html', entry: 'overload-entry.ts', bundle: 'overload.js' },
]
const PORT = Number(process.env.DOM_TEST_PORT ?? 9450)
const BROWSERS = [
  process.env.EDGE_PATH,
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
]

/** The first browser this machine actually has. */
function findBrowser() {
  for (const candidate of BROWSERS) {
    if (typeof candidate === 'string' && candidate !== '' && existsSync(candidate)) return candidate
  }
  return null
}

/** The page target the run opened, once the browser has published it. */
async function findTarget(page) {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      const response = await fetch(`http://127.0.0.1:${PORT}/json/list`)
      const targets = await response.json()
      const found = targets.find(target => target.type === 'page' && String(target.url).endsWith(page))
      if (found !== undefined) return found
    } catch {
      // The browser is still starting: the port is not open yet.
    }
    await new Promise(resolve => setTimeout(resolve, 250))
  }
  return null
}

/** One `Runtime.evaluate` over the page's own socket; the protocol is small enough to speak directly. */
function evaluate(webSocketUrl, expression) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(webSocketUrl)
    const timer = setTimeout(() => {
      socket.close()
      reject(new Error('the page did not answer within 20s'))
    }, 20000)
    socket.addEventListener('open', () => {
      socket.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression, returnByValue: true, awaitPromise: true } }))
    })
    socket.addEventListener('message', event => {
      const message = JSON.parse(String(event.data))
      if (message.id !== 1) return
      clearTimeout(timer)
      socket.close()
      if (message.error !== undefined) {
        reject(new Error(message.error.message ?? 'Runtime.evaluate failed'))
        return
      }
      resolve(message.result?.result?.value)
    })
    socket.addEventListener('error', () => {
      clearTimeout(timer)
      reject(new Error('the page socket failed'))
    })
  })
}

async function main() {
  const browser = findBrowser()
  if (browser === null) {
    console.error('test:dom needs Microsoft Edge or Chrome; set EDGE_PATH to the executable')
    process.exitCode = 1
    return
  }

  for (const { entry, bundle } of PAGES) {
    await esbuild.build({
      entryPoints: [join(here, entry)],
      bundle: true,
      format: 'iife',
      globalName: 'Verify',
      outfile: join(here, bundle),
      logLevel: 'warning',
    })
  }

  let casesTotal = 0
  let failedTotal = 0
  // One browser per page: a throwaway profile each, closed on the way out.
  for (const { page } of PAGES) {
    const profile = await mkdtemp(join(tmpdir(), 'dsh-smooth-chat-dom-'))
    const child = spawn(browser, [
      '--headless=new',
      `--remote-debugging-port=${PORT}`,
      `--user-data-dir=${profile}`,
      '--no-first-run',
      '--no-default-browser-check',
      pathToFileURL(join(here, page)).href,
    ], { stdio: 'ignore' })
    try {
      const target = await findTarget(page)
      if (target === null) throw new Error(`no page target on port ${PORT} for ${page}: the browser did not open it`)
      // The cases run as the page parses, so the result is there by the time the target is published.
      let result
      for (let attempt = 0; attempt < 40 && result === undefined; attempt += 1) {
        result = await evaluate(target.webSocketDebuggerUrl, 'JSON.stringify(window.__result)')
        if (result === undefined) await new Promise(resolve => setTimeout(resolve, 150))
      }
      if (result === undefined) throw new Error(`${page} published no result: a case threw before the end`)
      const report = JSON.parse(String(result))
      console.log(`# ${page}`)
      for (const item of report.cases) {
        console.log(`${item.ok ? '✔' : '✖'} ${item.name}${item.ok ? '' : `  ${item.detail}`}`)
      }
      casesTotal += report.total
      failedTotal += report.failed
    } catch (error) {
      console.error(`${error instanceof Error ? error.message : String(error)}`)
      failedTotal += 1
      process.exitCode = 1
    } finally {
      child.kill()
      await rm(profile, { recursive: true, force: true }).catch(() => {})
    }
  }
  console.log(`\n${Math.max(0, casesTotal - failedTotal)}/${casesTotal} cases passed`)
  if (failedTotal > 0) process.exitCode = 1
}

await main()
