import { useEffect, useState, useRef } from 'react'
import { Link2, Unlink, RotateCcw } from 'lucide-react'
import type { StudioState } from '../../../packages/device-sdk/src/studio'
import type { LCDProfile } from './lcd'
import { linkKey, decodeLinks, editLink, shouldApply, type Cue } from './sceneLinkModel'
import './sceneLink.css'

function readLinks() {
  try {
    return decodeLinks(localStorage.getItem(linkKey))
  } catch {
    return null
  }
}

type Props = {
  studio: StudioState | undefined
  items: LCDProfile[]
  en: boolean
  apply: (profile: LCDProfile) => void
}
export default function SceneLink({ studio, items, en, apply }: Props) {
  const [links, setLinks] = useState(readLinks)
  const [failed, error] = useState(false)
  const t = (vi: string, english: string) => (en ? english : vi)
  const scene = studio?.config.name.trim() ?? ''
  const playing = !!studio?.playing
  const target = links?.get(scene)
  const found = target ? items.find((p) => p.name.toLowerCase() === target.toLowerCase()) : undefined
  const state = playing
    ? t('Đang phát', 'Playing')
    : studio?.active
      ? t('Tạm dừng', 'Paused')
      : t('Đã dừng', 'Stopped')
  const last = useRef<Cue | null>(null)
  useEffect(() => {
    function sync(e: StorageEvent) {
      if (e.key === null || e.key === linkKey) {
        setLinks(readLinks())
        error(false)
      }
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])
  useEffect(() => {
    const next = { scene, profile: found?.name.toLowerCase() ?? '', playing }
    const trigger = shouldApply(last.current, next)
    last.current = next
    if (found && trigger) apply(found)
  }, [scene, found, playing, apply])

  function update(title: string, profile: string | null) {
    try {
      const live = decodeLinks(localStorage.getItem(linkKey))
      const next = editLink(live, title, profile)
      localStorage.setItem(linkKey, JSON.stringify([...next]))
      setLinks(next)
      error(false)
    } catch {
      error(true)
    }
  }

  const clear = t('Bỏ liên kết', 'Unlink')
  const restore = t('Nạp lại mẫu', 'Reload profile')
  const other = links ? [...links].filter(([key]) => key !== scene) : []
  return (
    <div className="lcd-scene-link" translate="no">
      <div className="lcd-line">
        <b>
          <Link2 />
          Studio
        </b>
        {location.hash !== '#studio' && (
          <button data-link="open" onClick={() => window.luma.open('studio')}>
            {t('Mở Studio', 'Open Studio')}
          </button>
        )}
        <small>{studio ? state : t('Chưa có cảnh', 'No scene')}</small>
      </div>
      <strong data-link="scene" title={scene}>
        {scene || t('Mở cảnh trong Studio', 'Open a scene in Studio')}
      </strong>
      {links === null ? (
        <>
          <small role="alert">{t('Không đọc được liên kết.', 'Cannot read scene links.')}</small>
          <button
            onClick={() => {
              try {
                localStorage.removeItem(linkKey)
                setLinks(new Map())
                error(false)
              } catch {
                error(true)
              }
            }}
          >
            {t('Xóa liên kết lỗi', 'Clear unreadable links')}
          </button>
        </>
      ) : (
        <>
          <div className="lcd-line">
            <select
              data-link="profile"
              value={found?.name ?? ''}
              disabled={!scene || !items.length}
              aria-label={t('Liên kết mẫu LCD', 'Link LCD profile')}
              onChange={(e) => update(scene, e.target.value)}
            >
              <option disabled value="">
                {!items.length
                  ? t('Hãy lưu một mẫu LCD', 'Save an LCD profile first')
                  : t('Chọn mẫu để liên kết', 'Link a saved profile')}
              </option>
              {items.map((item) => (
                <option value={item.name} key={item.name}>
                  {item.name}
                </option>
              ))}
            </select>
            {found && (
              <button
                title={restore}
                aria-label={restore}
                data-link="reload"
                onClick={() => apply(found)}
              >
                <RotateCcw />
              </button>
            )}
            {target && (
              <button
                title={clear}
                aria-label={clear}
                data-link="clear"
                onClick={() => update(scene, null)}
              >
                <Unlink />
              </button>
            )}
          </div>
          <small role="status">
            {target && !found
              ? t('Không tìm thấy mẫu', 'Missing profile') + ' · ' + target
              : t(
                  'Nạp mẫu khi liên kết, mở lại LCD, đổi cảnh hoặc phát. Lưu bản nháp trước.',
                  'Linking, reopening LCD, switching scenes or playing loads this profile. Save edits first.',
                )}
          </small>
          {other.length > 0 && (
            <details>
              <summary>
                {t('Cảnh khác', 'Other scenes')} · {other.length}
              </summary>
              {other.map(([key, value]) => (
                <div className="lcd-line" key={key}>
                  <span>
                    {key} → {value}
                  </span>
                  <button
                    title={clear + ' · ' + key}
                    aria-label={clear + ' · ' + key}
                    onClick={() => update(key, null)}
                  >
                    <Unlink />
                  </button>
                </div>
              ))}
            </details>
          )}
        </>
      )}
      {failed && (
        <small role="alert">
          {t('Không lưu được. Tối đa 128 liên kết.', 'Could not save. Limit 128 links.')}
        </small>
      )}
    </div>
  )
}
