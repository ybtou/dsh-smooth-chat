/**
 * The motion values the plugin's script and its stylesheets share. The port
 * keeps the timings of dsh-claude-style v0.22.6 and carries them here, so the
 * package loads without the theme package's generated module.
 *
 * The PAGE entries are the values the theme would otherwise resolve for the
 * port: the ink a capped message folds against, the wash the rail's button takes
 * and the page box the rail's band is cut from.
 */
export const MOTION = {
  // Shorter than any feedback: the caret trails each keystroke, and a glide any longer reads as lag.
  '--dsh-claude-duration-instant': '80ms',
  '--dsh-claude-duration-feedback': '120ms',
  '--dsh-claude-duration-reveal': '120ms',
  '--dsh-claude-duration-surface': '150ms',
  // The sent message's flight from the composer card to its row.
  '--dsh-claude-duration-flight': '400ms',
  '--dsh-claude-duration-roll': '160ms',
  '--dsh-claude-duration-move': '200ms',
  '--dsh-claude-duration-slide': '240ms',
  '--dsh-claude-duration-stream-fade': '240ms',
  '--dsh-claude-duration-step': '500ms',
  '--dsh-claude-ease-standard': 'ease',
  '--dsh-claude-ease-out': 'ease-out',
  '--dsh-claude-ease-roll': 'cubic-bezier(0.4, 0, 0.2, 1)',
  '--dsh-claude-ease-glide': 'cubic-bezier(0.22, 0.61, 0.36, 1)',
  '--dsh-claude-period-blink': '1000ms',
  '--dsh-claude-period-hold': '840ms',
  '--dsh-claude-period-landed': '1400ms',
  '--dsh-claude-period-preview-reveal': '4000ms',
  '--dsh-claude-timing-feedback': 'var(--dsh-claude-duration-feedback) var(--dsh-claude-ease-standard)',
} as const

/** The two theme-side inks and the page box, as fallbacks the host's own aliases can override. */
const PAGE = {
  '--dsh-claude-chip': 'var(--dsw-specific-selector, rgba(255, 255, 255, 0.06))',
  '--dsh-claude-hover-bg': 'var(--dsw-alias-interactive-bg-hover, rgba(255, 255, 255, 0.08))',
  '--dsh-claude-page-width': '100vw',
  '--dsh-claude-page-height': '100dvh',
} as const

/** Every declaration the plugin writes on the root: the motions and the page's own values. */
export const ROOT_TOKENS = { ...MOTION, ...PAGE } as const

/** The root rule, mounted once with the plugin's stylesheets. */
export const TOKEN_CSS = `:root{${Object.entries(ROOT_TOKENS).map(([name, value]) => `${name}:${value}`).join(';')}}`
