import { COMPOSER_INPUT_SELECTOR, COMPOSER_TEXTAREA_SELECTOR } from '@dsh-smooth-chat/contracts/dom'
import { CARET_FIELD_ATTR } from '../../constants'

/**
 * Which kind of editable surface an element is, for the caret this plugin draws.
 *
 * @param element - usually whatever holds the focus right now.
 * @returns 'rich' for the composer's contenteditable input, 'plain' for a
 *     textarea in the composer seat or a field this plugin marks, null for
 *     anything else.
 */
export function caretSurfaceOf(element: Element) {
  if (element.matches(COMPOSER_INPUT_SELECTOR)) return 'rich'
  if (element instanceof HTMLInputElement && element.hasAttribute(CARET_FIELD_ATTR)) {
    return element.disabled || element.readOnly ? null : 'plain'
  }
  if (element instanceof HTMLTextAreaElement && element.matches(COMPOSER_TEXTAREA_SELECTOR)) {
    return element.disabled || element.readOnly ? null : 'plain'
  }
  return null
}
