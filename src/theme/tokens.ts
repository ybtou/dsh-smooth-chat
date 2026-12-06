/**
 * The motion values the plugin's script and its stylesheets share. The port keeps
 * the timings of dsh-claude-style v0.22.6 and carries them here, so the package
 * loads without the theme package's generated module.
 *
 * Only the tokens something still reads are listed: the settings page and the
 * model seat that read the rest were removed, and a token nobody resolves is a
 * value running through the whole sheet for nothing.
 */
export const MOTION = {
  // Shorter than any feedback: the caret trails each keystroke, and a glide any
  // longer reads as lag.
  '--dsh-claude-duration-instant': '80ms',
  // A folded body's ink settling into its place.
  '--dsh-claude-duration-reveal': '120ms',
  // The sent message's flight from the composer card to its row.
  '--dsh-claude-duration-surface': '150ms',
  '--dsh-claude-duration-flight': '400ms',
  '--dsh-claude-duration-move': '200ms',
  '--dsh-claude-duration-slide': '240ms',
  // The fade the streamed characters take: characters arrive many per second, so
  // a fade as short as an entrance's ends before the next arrival and reads as a
  // swap.
  '--dsh-claude-duration-stream-fade': '240ms',
  // A process summary's count rolling from one figure to the next.
  '--dsh-claude-duration-roll': '160ms',
  '--dsh-claude-duration-step': '500ms',
  // The curves. `--ease-roll` is the slide's own and the roll's; `--ease-glide`
  // the reasoning stream's travel; `--ease-standard` the caret's blink step.
  '--dsh-claude-ease-standard': 'ease',
  '--dsh-claude-ease-out': 'ease-out',
  '--dsh-claude-ease-roll': 'cubic-bezier(0.4, 0, 0.2, 1)',
  '--dsh-claude-ease-glide': 'cubic-bezier(0.22, 0.61, 0.36, 1)',
  // The caret's blink and the reasoning stream's hold before it lands.
  '--dsh-claude-period-blink': '1000ms',
  '--dsh-claude-period-hold': '840ms',
} as const

/** Every declaration the plugin writes on the root, mounted once with its stylesheets. */
export const TOKEN_CSS = `:root{${Object.entries(MOTION).map(([name, value]) => `${name}:${value}`).join(';')}}`
