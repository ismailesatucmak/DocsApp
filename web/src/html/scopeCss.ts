/** Selectors for the page itself; inside the app that is the element holding the document. */
const ROOT = /(^|[\s,>+~(])(?:html|body|:root)(?![\w-])/gi

const scopeSelector = (selector: string, scope: string) => {
  const inner = selector.replace(ROOT, '$1:scope-root')
  if (!inner.includes(':scope-root')) return `${scope} :is(${selector})`
  // "html body p" and "body.dark p" both start at the holder.
  return selector
    .split(',')
    .map((part) => {
      const rest = part.trim().replace(/^(?:(?:html|body|:root)(?:[.#:[][^\s>+~]*)?\s*>?\s*)+/i, '')
      return rest === part.trim() ? `${scope} ${rest}` : `${scope} ${rest}`.trim()
    })
    .join(', ')
}

function declarations(style: CSSStyleDeclaration, keep?: (property: string) => boolean): string {
  // As written: a shorthand using var() has no readable longhands.
  if (!keep) return style.cssText
  return Array.from({ length: style.length }, (_, i) => style.item(i))
    .filter((name) => keep(name) && style.getPropertyValue(name))
    .map((name) => `${name}:${style.getPropertyValue(name)}${style.getPropertyPriority(name) ? ' !important' : ''}`)
    .join(';')
}

/**
 * Limits a document's stylesheet to the element matching [scope], so it can't restyle the app. [keep] may drop
 * properties, e.g. fixed colours that would be unreadable in the dark theme.
 */
export function scopeCss(css: string, scope: string, keep?: (property: string) => boolean): string {
  const sheet = new CSSStyleSheet()
  try {
    sheet.replaceSync(css.replace(/@import[^;]+;/gi, ''))
  } catch {
    return ''
  }
  const print = (rules: CSSRuleList): string =>
    [...rules]
      .map((rule) => {
        if (rule instanceof CSSStyleRule) {
          const body = declarations(rule.style, keep)
          if (!body) return ''
          return `${scopeSelector(rule.selectorText, scope)}{${body}}`
        }
        if (rule instanceof CSSMediaRule) return `@media ${rule.media.mediaText}{${print(rule.cssRules)}}`
        if (typeof CSSSupportsRule !== 'undefined' && rule instanceof CSSSupportsRule) {
          return `@supports ${rule.conditionText}{${print(rule.cssRules)}}`
        }
        return ''
      })
      .join('\n')
  return print(sheet.cssRules)
}
