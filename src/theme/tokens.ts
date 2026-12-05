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
  // The accent the effort ladder strong rung wears, and its flash. The theme
  // package resolved these from its palette; here they follow the host own
  // brand colour, so a theme switch moves them with everything else.
  '--dsh-claude-apex': 'color-mix(in oklch, var(--dsw-alias-brand-primary, #4d6bfe) 82%, var(--dsw-alias-label-primary, #1a1a1a))',
  '--dsh-claude-apex-flash': 'color-mix(in srgb, var(--dsw-alias-brand-primary, #4d6bfe) 52%, var(--dsw-static-neutral-bluish-00, #ffffff))',
  // The ladder two ends: the accent mixed toward the raised surface (weak)
  // and toward the label ink (strong). Every rung between is one mix, so the
  // ladder reads as one ramp that follows the theme.
  '--dsh-claude-effort-low': 'color-mix(in oklch, var(--dsw-alias-brand-primary, #4d6bfe) 68%, var(--dsw-alias-bg-layer-3, #f2f2f2))',
  '--dsh-claude-effort-high': 'color-mix(in oklch, var(--dsw-alias-brand-primary, #4d6bfe) 82%, var(--dsw-alias-label-primary, #1a1a1a))',
  // The level name fading across on a release, and how far it travels.
  '--dsh-claude-duration-fade': '300ms',
  '--dsh-claude-distance-nudge': '4px',
  '--dsh-claude-swap-blur': '3px',
  // A line of words swapping in place (swapping-text.ts): the two halves travel
  // for --duration-swap, the arriving half waits out the gap first, and the box
  // carries its width across the longer of the two. The theme package resolves
  // these off its own motion scale; this port states them once.
  '--dsh-claude-duration-swap': '150ms',
  '--dsh-claude-duration-swap-gap': '50ms',
  '--dsh-claude-swap-distance': '4px',
  '--dsh-claude-swap-duration': 'var(--dsh-claude-duration-swap)',
  '--dsh-claude-swap-gap': 'var(--dsh-claude-duration-swap-gap)',
  '--dsh-claude-swap-ease': 'ease-in-out',
  // The effort field: one block twinkle, and one stream of light crossing.
  '--dsh-claude-period-flash': '1450ms',
  '--dsh-claude-period-flow': '4000ms',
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
  // A card opening or folding: long enough to read as travel, short enough that
  // a reader pressing twice does not wait for it.
  '--dsh-claude-duration-open': '250ms',
  // A card taking a new height as its content changes (a folded group, a filter).
  '--dsh-claude-duration-resize': '300ms',
  '--dsh-claude-ease-settle': 'cubic-bezier(0.22, 1, 0.36, 1)',
  // How far a card scales while it opens, and the resting scale it starts from.
  '--dsh-claude-scale-dropdown': '0.97',
  '--dsh-claude-scale-dropdown-exit': '0.99',
  // A line that only separates: the provider rule above a group of models.
  '--dsh-claude-divider': 'var(--dsw-alias-border-l1, rgba(0, 0, 0, 0.12))',
  // The font a vendor lockup's own wordmark is set in. The theme package picks
  // per appearance (its own serif for Claude, the system face otherwise); this
  // port has no font of its own to ship, so it takes the host's family.
  '--dsh-claude-font-brand': 'var(--dsw-font-family, ui-sans-serif, system-ui, sans-serif)',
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
