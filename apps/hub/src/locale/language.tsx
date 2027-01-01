import { useSyncExternalStore } from 'react'
import { Languages } from 'lucide-react'
const key = 'luma.language.1'
const read = () => (document.documentElement.lang === 'en' ? 'en' : 'vi')
function set(value: string | null) {
  document.documentElement.lang = value === 'en' ? 'en' : 'vi'
  window.dispatchEvent(new Event('luma:language'))
}
set(localStorage.getItem(key))
window.addEventListener('storage', (e) => {
  if (e.key === key || e.key === null) set(e.newValue)
})
function subscribe(refresh: () => void) {
  window.addEventListener('luma:language', refresh)
  return () => window.removeEventListener('luma:language', refresh)
}
export const useLanguage = () => useSyncExternalStore(subscribe, read)
export function LanguageSwitch() {
  const lang = useLanguage()
  return (
    <button
      data-language={lang}
      type="button"
      title={lang === 'vi' ? 'Switch to English' : 'Đổi sang tiếng Việt'}
      onClick={() => {
        const next = lang === 'vi' ? 'en' : 'vi'
        set(next)
        try {
          localStorage.setItem(key, next)
        } catch {
          /* the current window can still switch */
        }
      }}
    >
      <Languages size={18} />
      <span>{lang === 'vi' ? 'English' : 'Tiếng Việt'}</span>
    </button>
  )
}
