/**
 * The one factual reading two modules share about a thinking row: which element
 * inside it is the control a press lands on.
 *
 * The fold presses it (when the reader's own switch says a running row opens
 * itself), and the stream measures the header it stands in. Neither owns the
 * reading, so it lives here rather than in either of them.
 */

/** The toggle control inside a thinking row, across both the host's DisclosureRow and a bare button. */
export function thinkRowControl(row: Element) {
  const control = row.querySelector('[role="button"], button')
  return control instanceof HTMLElement ? control : null
}
