/** @jsxImportSource ../../hub/src/locale */
import { useEffect, useRef, useState } from 'react'
import { Bookmark, Download, Trash2, Upload, ArrowLeft } from 'lucide-react'
import {
  parseRoute,
  bindRoute,
  maxRouteBytes,
  type RouteItem,
  type RouteFile,
} from '../../../packages/device-sdk/src/routeFile'
import type { RelayStep } from '../../../packages/device-sdk/src/relay'
import type { Stop } from './Relay'
import './routes.css'

const key = 'luma.studio.routes.1'
function read() {
  const list: unknown = JSON.parse(localStorage.getItem(key) ?? '[]')
  if (!Array.isArray(list)) throw Error()
  return list.map(parseRoute)
}
function exportRoute(file: RouteFile) {
  const link = document.createElement('a')
  link.download = 'Luma-' + file.name.replace(/[^\p{L}\d_-]/gu, '-') + '.json'
  link.href = URL.createObjectURL(
    new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' }),
  )
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 30000)
}
export function RouteLibrary({
  route,
  change,
}: {
  route: Stop[]
  change: (steps: RelayStep[]) => void
}) {
  const [open, show] = useState(false),
    [name, rename] = useState(''),
    [list, setList] = useState<RouteFile[]>([])
  const [file, review] = useState<RouteFile | null>(null),
    [remove, confirm] = useState<RouteFile | null>(null)
  const [note, say] = useState(''),
    [mapping, map] = useState(new Map<string, string>())
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    function sync() {
      try {
        setList(read())
      } catch {
        say('Không đọc được thư viện tuyến.')
      }
    }
    sync()
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])
  const current: RouteItem[] = route.map(({ id, name, reverse, indices, kind }) => ({
    id,
    name,
    reverse,
    kind,
    leds: indices.length,
  }))
  function save() {
    try {
      const item = parseRoute({ name, steps: current, format: 'luma.relay', version: 1 })
      const records = read()
      if (records.some((s) => s.name.toLowerCase() === item.name.toLowerCase()))
        return say('Tên tuyến đã dùng. Chọn tên khác.')
      if (records.length >= 24) return say('Đã đủ 24 tuyến. Hãy xóa một tuyến trước.')
      const next = [item, ...records]
      localStorage.setItem(key, JSON.stringify(next))
      setList(next)
      rename('')
      say('Đã lưu ' + item.name)
    } catch {
      say('Không thể lưu tuyến. Kiểm tra tên và dung lượng lưu trữ.')
    }
  }
  function discard(item: RouteFile) {
    try {
      const next = read().filter((s) => JSON.stringify(s) !== JSON.stringify(item))
      localStorage.setItem(key, JSON.stringify(next))
      setList(next)
      confirm(null)
      say('Đã xóa tuyến khỏi thư viện.')
    } catch {
      say('Không thể xóa tuyến.')
    }
  }
  function preview(item: RouteFile | null) {
    review(item)
    confirm(null)
    say('')
    map(
      new Map(
        item?.steps.map((s) => [
          s.id,
          current.find((c) => c.id === s.id && c.kind === s.kind)?.id ?? '',
        ]) ?? [],
      ),
    )
  }
  const plan = file ? bindRoute(file, current, mapping) : null
  const used = new Set(mapping.values())
  return (
    <div className="route-book">
      <button
        title="Tuyến đã lưu"
        className="route-toggle"
        aria-expanded={open}
        onClick={() => {
          show(!open)
          preview(null)
        }}
      >
        <Bookmark />
        Tuyến đã lưu <b>{list.length}</b>
      </button>
      {open && (
        <div className="route-body">
          {file && plan ? (
            <>
              <div className="route-row">
                <button title="Về thư viện tuyến" onClick={() => preview(null)}>
                  <ArrowLeft />
                </button>
                <strong translate="no">{file.name}</strong>
              </div>
              <p>
                {plan.matched}/{file.steps.length} thiết bị khớp · {plan.extra} nối cuối · {plan.resized}{' '}
                khác số LED
              </p>
              <div className="route-scroll">
                {file.steps.map((s, i) => (
                  <label key={s.id} className="route-row">
                    <span>
                      {i + 1}. {s.name}
                      {s.reverse ? ' ↶' : ''}
                      <small>{s.leds} LED</small>
                    </span>
                    <select
                      aria-label={'Ghép thiết bị ' + (i + 1)}
                      value={mapping.get(s.id) ?? ''}
                      onChange={(e) => map(new Map(mapping).set(s.id, e.target.value))}
                    >
                      <option value="">Bỏ qua</option>
                      {current
                        .filter((c) => c.kind === s.kind)
                        .map((c) => (
                          <option
                            key={c.id}
                            value={c.id}
                            disabled={used.has(c.id) && mapping.get(s.id) !== c.id}
                          >
                            {c.name} · {c.leds}
                          </option>
                        ))}
                    </select>
                  </label>
                ))}
              </div>
              <button
                className="prime wide"
                disabled={!plan.matched}
                onClick={() => {
                  change(plan.steps)
                  preview(null)
                  show(false)
                }}
              >
                Áp dụng tuyến
              </button>
            </>
          ) : (
            <>
              <div className="route-row">
                <input
                  aria-label="Tên tuyến"
                  placeholder="Tên tuyến mới"
                  maxLength={48}
                  value={name}
                  onChange={(e) => rename(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && name.trim() && current.length) save()
                  }}
                />
                <button className="prime" disabled={!name.trim() || !current.length} onClick={save}>
                  Lưu tuyến
                </button>
              </div>
              <input
                hidden
                type="file"
                ref={input}
                accept=".json,application/json"
                onChange={async (e) => {
                  const f = e.target.files?.[0]
                  e.target.value = ''
                  if (!f) return
                  try {
                    if (f.size > maxRouteBytes) throw Error()
                    preview(parseRoute(JSON.parse(await f.text())))
                  } catch {
                    say('Tệp tuyến không hợp lệ hoặc vượt 128 KiB.')
                  }
                }}
              />
              <button className="wide" onClick={() => input.current?.click()}>
                <Upload />
                Nhập tuyến JSON
              </button>
              <div className="route-scroll">
                {list.map((r) => (
                  <div className="route-row" key={r.name}>
                    {remove === r ? (
                      <>
                        <span>Xóa {r.name}?</span>
                        <button onClick={() => confirm(null)}>Hủy</button>
                        <button onClick={() => discard(r)}>Xác nhận xóa</button>
                      </>
                    ) : (
                      <>
                        <button
                          className="route-name"
                          title={'Mở tuyến ' + r.name}
                          onClick={() => preview(r)}
                        >
                          <span translate="no">{r.name}</span> · {r.steps.length}
                        </button>
                        <button title={'Xuất tuyến ' + r.name} onClick={() => exportRoute(r)}>
                          <Download />
                        </button>
                        <button title={'Xóa tuyến ' + r.name} onClick={() => confirm(r)}>
                          <Trash2 />
                        </button>
                      </>
                    )}
                  </div>
                ))}
              </div>
            </>
          )}
          {note && <small role="status">{note}</small>}
        </div>
      )}
    </div>
  )
}
