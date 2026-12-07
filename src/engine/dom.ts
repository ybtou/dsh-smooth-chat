/** Safe `closest` for event/walk targets; non-Element targets return null. */
export function closestFrom<E extends Element = HTMLElement>(node: EventTarget | null | undefined, selector: string): E | null {
  if (node === null || node === undefined || typeof (node as Partial<Element>).closest !== 'function') return null
  return (node as Element).closest<E>(selector)
}


/** Make one element with a class and optional words, which is most of what this plugin builds. */
export function buildElement(tag: string, className: string, text?: string) {
  const element = document.createElement(tag)
  element.className = className
  if (text !== undefined) element.textContent = text
  return element
}

/** Write an attribute only when it would change: a no-op write still costs a style pass. */
export function setAttributeIfChanged(element: Element, name: string, value: string) {
  if (element.getAttribute(name) !== value) element.setAttribute(name, value)
}

/** Whether the page has laid this element out: a header in a skipped subtree has no box yet. */
export function rendered(element: Element) {
  return element.getClientRects().length > 0
}
