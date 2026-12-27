/** Letters people type for each other: phone keyboards without Turkish letters, and the dotted and dotless i. */
const SAME = ['iıİ', 'sş', 'cç', 'gğ', 'oö', 'uü']
const MAX_VARIANTS = 256

/**
 * All spellings of [query] that should count as the same word. The Word editor searches for exact letters
 * (ignoring case), so it gets every combination; very long queries only get the plain spellings.
 */
export function turkishVariants(query: string): string[] {
  const choices = [...query.toLocaleLowerCase('tr')].map((char) => [...(SAME.find((letters) => letters.includes(char)) ?? char)])
  const count = choices.reduce((total, letters) => total * letters.length, 1)
  if (count > MAX_VARIANTS) return [...new Set([query, query.toLocaleLowerCase('tr'), query.toLocaleUpperCase('tr')])]
  return choices.reduce<string[]>((words, letters) => words.flatMap((word) => letters.map((letter) => word + letter)), [''])
}
