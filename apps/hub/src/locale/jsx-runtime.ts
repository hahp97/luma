import { jsx as single, jsxs as multiple, Fragment } from 'react/jsx-runtime'
import { englishText } from './core'
export { Fragment }
export type { JSX } from 'react/jsx-runtime'

// Translate presentation strings before React reconciliation. Keep values, keys,
// callbacks, component props and user content in their original language.
function localize(create: typeof single): typeof single {
  return (type, props, key) => {
    if (
      document.documentElement.lang !== 'en' ||
      !props ||
      (typeof type !== 'string' && type !== Fragment)
    )
      return create(type, props, key)
    const p = props as Record<string, unknown>
    if (p.translate === 'no') return create(type, props, key)
    let changed: Record<string, unknown> | undefined
    for (const attr of ['title', 'placeholder', 'aria-label', 'alt', 'children']) {
      const value = p[attr]
      if (typeof value === 'string') {
        const text = englishText(value)
        if (text !== value) (changed ??= { ...p })[attr] = text
      } else if (
        attr === 'children' &&
        Array.isArray(value) &&
        value.some((v) => typeof v === 'string')
      ) {
        ;(changed ??= { ...p }).children = value.map((v) => (typeof v === 'string' ? englishText(v) : v))
      }
    }
    return create(type, changed ?? props, key)
  }
}
export const jsx = localize(single)
export const jsxs = localize(multiple)
