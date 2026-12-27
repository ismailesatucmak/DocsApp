/** The print preview keeps every sheet in memory; about 150 pages of text is safe on a small phone. */
export const MAX_PRINTED_CHARS = 300_000

/**
 * Hides everything after the first [max] characters of [root] and says so at the top of the first sheet.
 * Returns the undo.
 */
export function limitForPrint(root: HTMLElement, max = MAX_PRINTED_CHARS): () => void {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  let left = max
  let node = walker.nextNode()
  while (node && (left -= (node as Text).data.length) >= 0) node = walker.nextNode()
  if (!node) return () => {}

  const hidden: Element[] = []
  for (let at: Element | null = node.parentElement; at && at !== root; at = at.parentElement) {
    for (let next = at.nextElementSibling; next; next = next.nextElementSibling) hidden.push(next)
  }
  hidden.forEach((el) => el.classList.add('print-cut'))
  const note = document.createElement('p')
  note.className = 'print-note'
  note.textContent = 'Belge uzun olduğu için yalnızca baş kısmı yazdırıldı.'
  root.prepend(note)
  return () => {
    hidden.forEach((el) => el.classList.remove('print-cut'))
    note.remove()
  }
}
