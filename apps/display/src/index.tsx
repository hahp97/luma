import { useEffect, useRef, useState } from 'react'
import {
  Activity,
  Clock3,
  PanelsTopLeft,
  Type,
  Image as ImageIcon,
  Download,
  Upload,
  Trash2,
  Save,
  RotateCw,
  Monitor,
  FileImage,
  Plus,
} from 'lucide-react'
import { hex, send, type PanelProps } from '../../../packages/ui/src'
import { paintLCD } from './render'
import {
  defaults,
  dimensions,
  sizes,
  layouts,
  parseProfile,
  decodeProfile,
  encodeProfile,
  fileLimit,
  saveProfile,
  profileLimit,
  type LCDProfile,
} from './lcd'
import './lcd.css'

const libraryKey = 'luma.lcd.profiles.1',
  draftKey = 'luma.lcd.draft.1'
function library() {
  const raw: unknown = JSON.parse(localStorage.getItem(libraryKey) ?? '[]')
  if (!Array.isArray(raw) || raw.length > profileLimit) throw Error()
  return raw.map(parseProfile)
}
function imageFrom(src: string) {
  const el = new Image()
  el.src = src
  return el.decode().then(() => {
    if (!el.naturalWidth || !el.naturalHeight || el.naturalWidth * el.naturalHeight > 24_000_000)
      throw Error()
    return el
  })
}
async function localPicture(file: File) {
  if (!['image/jpeg', 'image/webp', 'image/png'].includes(file.type) || file.size > 8 * 1024 * 1024)
    throw Error()
  const data = await new Promise<string>((resolve, reject) => {
    const f = new FileReader()
    f.onerror = reject
    f.onload = () => resolve(String(f.result))
    f.readAsDataURL(file)
  })
  const photo = await imageFrom(data)
  const scale = Math.min(1, 2400 / Math.max(photo.naturalWidth, photo.naturalHeight))
  const temp = document.createElement('canvas')
  temp.width = Math.max(1, Math.round(photo.naturalWidth * scale))
  temp.height = Math.max(1, Math.round(photo.naturalHeight * scale))
  temp.getContext('2d')!.drawImage(photo, 0, 0, temp.width, temp.height)
  let result = temp.toDataURL('image/webp', 0.88)
  for (const quality of [0.78, 0.64, 0.48]) {
    if (result.length <= 1_400_000) break
    result = temp.toDataURL('image/webp', quality)
  }
  if (result.length > 1_400_000) throw Error()
  return result
}
function download(data: Blob, filename: string) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(data)
  link.download = filename
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 30000)
}
const icons = [Activity, Clock3, Type, ImageIcon, PanelsTopLeft]
const english = () => document.documentElement.lang.startsWith('en')
export default function Display({ s }: PanelProps) {
  const [en, language] = useState(english)
  const t = (vi: string, english: string) => (en ? english : vi)
  const [p, set] = useState<LCDProfile>(() => {
    try {
      return parseProfile(JSON.parse(localStorage.getItem(draftKey) ?? 'null'))
    } catch {
      return { ...defaults, caption: s.caption }
    }
  })
  const [items, list] = useState<LCDProfile[]>([])
  const [notice, say] = useState<[string, string] | null>(null)
  const [remove, confirm] = useState(false)
  const [image, showImage] = useState<HTMLImageElement | null>(null)
  const [now, clock] = useState(() => new Date())
  const canvas = useRef<HTMLCanvasElement>(null),
    picture = useRef<HTMLInputElement>(null),
    json = useRef<HTMLInputElement>(null)
  const [w, h] = dimensions(p)
  const accent = p.sync ? hex(s.frame[0]?.[0] ?? 0) : p.accent
  const saved = items.find((i) => i.name.toLowerCase() === p.name.trim().toLowerCase())
  const name = 'Luma-' + (p.name.trim().replace(/[^\p{L}\d_-]/gu, '-') || 'LCD')
  function patch(change: Partial<LCDProfile>) {
    confirm(false)
    say(null)
    set((old) => ({ ...old, ...change }))
  }
  useEffect(() => {
    const watcher = new MutationObserver(() => language(english()))
    watcher.observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] })
    const timer = setInterval(() => clock(new Date()), 1000)
    function sync(e?: StorageEvent) {
      try {
        if (!e || e.key === libraryKey || e.key === null) list(library())
        if (e?.key === draftKey && e.newValue) {
          set(parseProfile(JSON.parse(e.newValue)))
          confirm(false)
        }
      } catch {
        say(['Không đọc được dữ liệu LCD.', 'Cannot read LCD data.'])
      }
    }
    sync()
    window.addEventListener('storage', sync)
    return () => {
      watcher.disconnect()
      clearInterval(timer)
      window.removeEventListener('storage', sync)
    }
  }, [])
  useEffect(() => {
    void send({ op: 'caption', value: p.caption }).catch(() =>
      say(['Không thể đồng bộ chữ.', 'Could not sync text.']),
    )
  }, [p.caption])
  useEffect(() => {
    if (!p.name.trim()) return
    try {
      localStorage.setItem(draftKey, JSON.stringify(parseProfile(p)))
    } catch {
      say(['Không thể lưu nháp. Hãy xuất JSON.', 'Could not save draft. Export JSON instead.'])
    }
  }, [p])
  useEffect(() => {
    let active = true
    showImage(null)
    if (p.photo)
      void imageFrom(p.photo)
        .then((el) => {
          if (active) showImage(el)
        })
        .catch(() => {
          if (active) say(['Không đọc được ảnh.', 'Could not decode image.'])
        })
    return () => {
      active = false
    }
  }, [p.photo])
  useEffect(() => {
    if (canvas.current) paintLCD(canvas.current, p, accent, en, now, image)
  }, [p, accent, en, now, image])
  function persist(deleting: boolean) {
    try {
      const all = library()
      const next = deleting ? all.filter((item) => item.name !== saved?.name) : saveProfile(all, p)
      localStorage.setItem(libraryKey, JSON.stringify(next))
      list(next)
      confirm(false)
      say(
        deleting
          ? ['Đã xóa mẫu, giữ bản nháp.', 'Profile deleted, draft retained.']
          : ['Đã lưu mẫu LCD.', 'LCD profile saved.'],
      )
    } catch {
      say([
        'Không thể lưu. Tối đa 12 mẫu, dung lượng có hạn.',
        'Cannot save. Limit 12 profiles, subject to local storage space.',
      ])
    }
  }
  function exportPNG() {
    canvas.current?.toBlob((blob) => {
      if (blob) download(blob, name + '.png')
    }, 'image/png')
  }
  return (
    <section className="lcd-studio" translate="no">
      <div className="lcd-top">
        <div className="lcd-identity">
          <Monitor />
          <b>{p.size === 7 ? 'Wonder Vision' : 'LCD Studio'}</b>
        </div>
        <div className="lcd-actions">
          <button type="button" data-lcd="import" onClick={() => json.current?.click()}>
            <Upload />
            {t('Nhập', 'Import')}
          </button>
          <button
            type="button"
            disabled={!p.name.trim()}
            data-lcd="export"
            onClick={() =>
              download(
                new Blob([encodeProfile(p)], { type: 'application/json' }),
                name + '.luma-lcd.json',
              )
            }
          >
            <Download />
            JSON
          </button>
          <button
            type="button"
            className="lcd-primary"
            data-lcd="png"
            disabled={!!p.photo && !image}
            onClick={exportPNG}
          >
            <FileImage />
            {t('Xuất PNG', 'Export PNG')}
          </button>
        </div>
      </div>
      <input
        ref={json}
        type="file"
        accept=".json,application/json"
        hidden
        className="lcd-json"
        onChange={async (e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (!f) return
          try {
            if (f.size > fileLimit) throw Error()
            const item = decodeProfile(await f.text())
            if (item.photo) await imageFrom(item.photo)
            patch(item)
            say(['Đã nhập vào bản nháp.', 'Imported into draft.'])
          } catch {
            say(['Tệp LCD không hợp lệ hoặc vượt 1,5 MB.', 'Invalid LCD file or over 1.5 MB.'])
          }
        }}
      />
      <div className="lcd-main">
        <div className="lcd-left">
          <div className="lcd-stage">
            <div className="lcd-chip">
              <i />
              {t('Xem trước', 'Preview')}
            </div>
            <canvas
              width={w}
              height={h}
              ref={canvas}
              aria-label={t('Xem trước LCD', 'LCD preview')}
              style={{
                aspectRatio: w + '/' + h,
                width: 'min(88%, ' + (h > w ? (300 * w) / h : (325 * w) / h) + 'px)',
              }}
            />
            <div className="lcd-resolution">
              {w} × {h} PX
            </div>
          </div>
          <div className="lcd-library">
            <div className="lcd-line">
              <b>
                {t('Mẫu LCD', 'LCD profiles')} · {items.length}/{profileLimit}
              </b>
              <button
                title={t('Mẫu mới', 'New profile')}
                data-lcd="new"
                onClick={() => {
                  let i = 1
                  while (items.some((it) => it.name === 'Luma ' + String(i).padStart(2, '0'))) i++
                  patch({ ...defaults, name: 'Luma ' + String(i).padStart(2, '0') })
                }}
              >
                <Plus />
                {t('Tạo mới', 'New')}
              </button>
            </div>
            <div className="lcd-line">
              <select
                className="lcd-profiles"
                aria-label={t('Mẫu đã lưu', 'Saved profiles')}
                value=""
                onChange={(e) => {
                  const item = items.find((it) => it.name === e.target.value)
                  if (item) patch(item)
                }}
              >
                <option value="">{t('Mở mẫu đã lưu…', 'Open saved profile…')}</option>
                {items.map((item) => (
                  <option key={item.name} value={item.name}>
                    {item.name}
                  </option>
                ))}
              </select>
              <button
                title={t('Xóa mẫu', 'Delete profile')}
                disabled={!saved}
                data-lcd="delete"
                onClick={() => confirm(!remove)}
              >
                <Trash2 />
              </button>
            </div>
            {remove && saved ? (
              <div className="lcd-line">
                <span>
                  {t('Xóa', 'Delete')} {saved.name}?
                </span>
                <button onClick={() => confirm(false)}>{t('Hủy', 'Cancel')}</button>
                <button data-lcd="confirm-delete" onClick={() => persist(true)}>
                  {t('Xóa', 'Delete')}
                </button>
              </div>
            ) : (
              <div className="lcd-line">
                <input
                  className="lcd-name"
                  type="text"
                  maxLength={36}
                  value={p.name}
                  aria-label={t('Tên mẫu', 'Profile name')}
                  onChange={(e) => patch({ name: e.target.value })}
                />
                <button data-lcd="save" disabled={!p.name.trim()} onClick={() => persist(false)}>
                  <Save />
                  {saved ? t('Cập nhật', 'Update') : t('Lưu mẫu', 'Save')}
                </button>
              </div>
            )}
            <small role="status">
              {notice ? t(...notice) : t('Bản nháp được lưu trên máy.', 'Draft saved locally.')}
            </small>
          </div>
        </div>
        <div className="lcd-tools">
          <button
            className="wonder-preset"
            data-lcd="wonder"
            onClick={() => patch({ size: 7, layout: 'dual', portrait: false, split: 50, swap: false })}
          >
            <PanelsTopLeft />
            Wonder Vision · 2400 × 1080
          </button>
          <b>{t('Kích thước', 'Resolution')}</b>
          <div className="lcd-line">
            <select
              className="lcd-size"
              value={p.size}
              aria-label={t('Kích thước', 'Resolution')}
              onChange={(e) => patch({ size: +e.target.value })}
            >
              {sizes.map(([x, y], i) => (
                <option key={i} value={i}>
                  {i === 7 ? 'Wonder Vision · ' : ''}
                  {x} × {y}
                </option>
              ))}
            </select>
            <button
              title={t('Xoay ngang/dọc', 'Swap orientation')}
              disabled={w === h}
              data-lcd="rotate"
              onClick={() => patch({ portrait: !p.portrait })}
            >
              <RotateCw />
              {t('Xoay', 'Rotate')}
            </button>
          </div>
          <b>{t('Bố cục', 'Layout')}</b>
          <div className="lcd-modes">
            {layouts.map((mode, i) => {
              const Icon = icons[i]
              return (
                <button
                  key={mode}
                  aria-pressed={p.layout === mode}
                  data-lcd={mode}
                  onClick={() => patch({ layout: mode })}
                >
                  <Icon />
                  {
                    [
                      t('Thông số', 'Metrics'),
                      t('Đồng hồ', 'Clock'),
                      t('Văn bản', 'Text'),
                      t('Hình ảnh', 'Image'),
                      t('Hai vùng', 'Dual panel'),
                    ][i]
                  }
                </button>
              )
            })}
          </div>
          {p.layout === 'dual' && (
            <>
              <div className="lcd-line">
                <b>
                  {t('Chia vùng', 'Split')} · {p.split}%
                </b>
                <button data-lcd="swap" onClick={() => patch({ swap: !p.swap })}>
                  {t('Đổi bên', 'Swap sides')}
                </button>
              </div>
              <input
                type="range"
                min={35}
                max={65}
                aria-label={t('Chia vùng', 'Split')}
                value={p.split}
                onChange={(e) => patch({ split: +e.target.value })}
              />
            </>
          )}
          <small>
            {p.layout === 'dual'
              ? t(
                  'Đồng hồ và CPU mô phỏng. Canh theo độ cong bằng thanh chia vùng.',
                  'Clock and simulated CPU. Adjust the split to suit the bend.',
                )
              : p.layout === 'dashboard'
                ? t(
                    'Nhiệt độ và tải CPU đều là dữ liệu mô phỏng.',
                    'CPU load and temperature are simulated.',
                  )
                : p.layout === 'clock'
                  ? t('Giờ địa phương, định dạng 24 giờ.', 'Local time in 24-hour format.')
                  : p.layout === 'photo'
                    ? t('Ảnh tĩnh từ máy của bạn.', 'Still image from your computer.')
                    : t('Tối đa 24 ký tự.', 'Up to 24 characters.')}
          </small>
          <label className="lcd-field">
            {t('Nội dung', 'Caption')}
            <input
              type="text"
              className="lcd-caption"
              disabled={p.layout === 'photo'}
              aria-label={t('Nội dung màn hình', 'Display text')}
              maxLength={24}
              value={p.caption}
              onChange={(e) => patch({ caption: e.target.value })}
            />
          </label>
          <div className="lcd-line">
            <input
              type="color"
              title={t('Màu nhấn', 'Accent color')}
              aria-label={t('Màu nhấn', 'Accent color')}
              disabled={p.sync || p.layout === 'photo'}
              value={accent}
              onChange={(e) => patch({ accent: e.target.value })}
            />
            <label className="lcd-sync">
              <input
                type="checkbox"
                checked={p.sync}
                disabled={p.layout === 'photo'}
                onChange={(e) => patch({ sync: e.target.checked })}
              />
              {t('Đồng bộ LED 1 · Cổng 1', 'Sync LED 1 · Port 1')}
            </label>
          </div>
          <label className="lcd-field">
            <span className="lcd-line">
              {t('Độ sáng LCD', 'LCD brightness')}
              <output>{p.brightness}%</output>
            </span>
            <input
              className="lcd-brightness"
              type="range"
              min="0"
              max="100"
              value={p.brightness}
              onChange={(e) => patch({ brightness: +e.target.value })}
            />
          </label>
          <b>{t('Ảnh nền', 'Background')}</b>
          <div className="lcd-line">
            <button onClick={() => picture.current?.click()} data-lcd="browse">
              <ImageIcon />
              {t('Chọn ảnh', 'Browse')}
            </button>
            <select
              aria-label={t('Cách hiển thị ảnh', 'Image fitting')}
              value={p.fit}
              onChange={(e) => patch({ fit: e.target.value as LCDProfile['fit'] })}
            >
              <option value="cover">{t('Lấp đầy', 'Fill')}</option>
              <option value="contain">{t('Vừa khung', 'Fit')}</option>
            </select>
            {p.photo && (
              <button
                title={t('Gỡ ảnh', 'Remove image')}
                data-lcd="remove-image"
                onClick={() => patch({ photo: '' })}
              >
                <Trash2 />
              </button>
            )}
          </div>
          <input
            type="file"
            hidden
            className="lcd-photo"
            ref={picture}
            accept="image/jpeg,image/png,image/webp"
            onChange={async (e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (!f) return
              try {
                patch({ photo: await localPicture(f) })
              } catch {
                say(['Ảnh không hợp lệ hoặc quá lớn.', 'Image is invalid or too large.'])
              }
            }}
          />
          <small>
            {t(
              'PNG, JPG, WebP · Tối đa 8 MB. Ảnh nằm trong JSON khi xuất.',
              'PNG, JPG, WebP · Up to 8 MB. Exports include the image.',
            )}
          </small>
        </div>
      </div>
    </section>
  )
}
