/**
 * Other plugins that own behaviour this plugin also carries: the theme package
 * the chat motion was ported from, and dsh-chat-ux, whose interactions the
 * theme itself ported. Each answer is read when it is asked for: the boot list
 * covers startup, the live stylesheet covers later mounts and hot reloads.
 */

const THEME_STAMP = 'data-dsh-claude-style'
const THEME_SHEET = 'style[data-plugin="dsh-claude-style"]'
const CHAT_UX_SHEET = 'style[data-plugin="dsh-chat-ux"]'

declare global {
  interface Window {
    /** The host's boot list: the plugin entries this page loaded. */
    __DSH_BOOT__?: { entries?: readonly { id?: string }[] }
  }
}

/** Whether the boot list names a plugin entry, read once: the list is fixed for the page's life. */
const bootListNames = (() => {
  let seen: boolean | null = null
  return (entry: string) => {
    if (seen !== null) return seen
    const entries = window.__DSH_BOOT__?.entries
    seen = Array.isArray(entries) && entries.some(item => typeof item?.id === 'string' && item.id.includes(entry))
    return seen
  }
})()

/** Whether a plugin that owns behaviour this plugin also carries is on the page right now. */
export function peerPresent(plugin: 'dsh-chat-ux' | 'dsh-claude-style'): boolean {
  if (plugin === 'dsh-chat-ux') {
    return document.head.querySelector(CHAT_UX_SHEET) !== null || bootListNames('dsh-chat-ux')
  }
  return document.body.hasAttribute(THEME_STAMP) || document.querySelector(THEME_SHEET) !== null || bootListNames('dsh-claude-style')
}
