/** The text pieces of an element in order; a line break counts as one space. */
function* pieces(root: Element): Generator<{ node: Text | null; text: string }> {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT)
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.nodeType === Node.TEXT_NODE) yield { node: node as Text, text: (node as Text).data }
    else if (node.nodeName === 'BR') yield { node: null, text: ' ' }
  }
}

export function textIn(root: Element): string {
  let text = ''
  for (const piece of pieces(root)) text += piece.text
  return text
}

/** The DOM range of characters [start, end) of [textIn], or null when the element holds less text. */
export function rangeIn(root: Element, start: number, end: number): Range | null {
  const range = document.createRange()
  let offset = 0
  let started = false
  for (const { node, text } of pieces(root)) {
    const next = offset + text.length
    if (node) {
      if (!started && start < next) {
        range.setStart(node, Math.max(0, start - offset))
        started = true
      }
      if (started) range.setEnd(node, Math.min(text.length, end - offset))
    }
    if (started && end <= next) return range
    offset = next
  }
  return null
}
