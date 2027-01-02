import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { Snapshot } from '../../../packages/device-sdk/src'
import { useLanguage } from './locale/language'
import {
  captureWorkspace,
  events,
  matches,
  trigger,
  validateWorkspace,
  workspaceLimit,
  type Workspace,
  type Trigger,
} from './workspaceModel'
import {
  allProfiles,
  putProfile,
  removeProfile,
  restoreWorkspace,
  type RecordRow,
} from './workspaceStore'
import './workspace.css'

type Props = { s: Snapshot; visible: boolean; onRestore?: () => void }
type Pending = { kind: 'replace' | 'apply' | 'delete' | 'import'; profile: Workspace }
export default function WorkspaceProfiles({ s, visible, onRestore }: Props) {
  const en = useLanguage() === 'en'
  const t = (vi: string, english: string) => (en ? english : vi)
  const [root, mount] = useState<HTMLElement | null>(null)
  const [rows, list] = useState<RecordRow[]>([])
  const [name, rename] = useState('')
  const [selected, select] = useState('')
  const row = rows.find((r) => r.profile.name === selected)
  const [kind, choose] = useState<Trigger['kind']>('time')
  const [value, setValue] = useState('20:00')
  const [message, say] = useState('')
  const [pending, ask] = useState<Pending | null>(null)
  const [last, remember] = useState<Workspace | null>(null)
  const [busy, block] = useState(false)
  const lock = useRef(false)
  const file = useRef<HTMLInputElement>(null)
  const event = s.studio?.event ?? 'normal'
  const retry = t(
    'Không thể cập nhật. Kiểm tra tệp và dung lượng lưu trữ.',
    'Unable to update. Check the file and local storage.',
  )
  const enabled = rows.filter((r) => r.rule)
  const failure = () => say(retry)
  useLayoutEffect(() => {
    mount(visible ? document.getElementById('workspace-profiles') : null)
    if (!visible) ask(null)
  }, [visible])
  useEffect(() => {
    void refresh().catch(failure)
  }, [])
  useEffect(() => {
    if (row?.rule) {
      choose(row.rule.kind)
      setValue(row.rule.value)
    }
  }, [row])
  async function refresh(preferred?: string) {
    const next = await allProfiles()
    list(next)
    select(
      (old) =>
        preferred ?? (next.some((r) => r.profile.name === old) ? old : (next[0]?.profile.name ?? '')),
    )
  }
  async function run(work: () => Promise<void>) {
    if (lock.current) return
    lock.current = true
    block(true)
    say('')
    try {
      await work()
    } catch {
      failure()
    } finally {
      lock.current = false
      block(false)
    }
  }
  async function apply(p: Workspace) {
    remember(await restoreWorkspace(p))
    say(t('Đã nạp', 'Loaded') + ' · ' + p.name)
    onRestore?.()
  }
  // Fire only on the leading edge of a match. Reopening Settings or repainting
  // Studio must not overwrite manual edits while an application stays focused.
  const active = useRef(new Set<string>())
  const eventRef = useRef(event)
  eventRef.current = event
  const action = useRef((p: Workspace) => run(() => apply(p)))
  action.current = (p) => run(() => apply(p))
  const waiting = useRef(false)
  waiting.current = !!pending || busy
  useEffect(() => {
    const rules = rows.filter((r) => r.rule)
    if (!rules.length) {
      active.current.clear()
      return
    }
    let closed = false,
      polling = false
    const needsApp = rules.some((r) => r.rule?.kind === 'app')
    async function poll() {
      if (polling || waiting.current) return
      polling = true
      try {
        // Missing or failed focus detection must not suppress time or PC rules.
        const bridge = window.luma
        const app = needsApp && bridge.foreground ? await bridge.foreground().catch(() => null) : null
        if (closed || waiting.current) return
        const now = new Date()
        const hits = rules.filter((r) =>
          r.rule!.kind === 'app' && app === null
            ? active.current.has(r.profile.name)
            : matches(r.rule!, now, eventRef.current, app ?? ''),
        )
        const next = hits.find((r) => !active.current.has(r.profile.name))
        active.current = new Set(hits.map((r) => r.profile.name))
        if (next) await action.current(next.profile)
      } catch {
        if (!closed) failure()
      } finally {
        polling = false
      }
    }
    void poll()
    const timer = window.setInterval(poll, 1500)
    return () => {
      closed = true
      clearInterval(timer)
    }
  }, [rows, event])
  async function save(p: Workspace, imported = false) {
    ask(null)
    const existing = rows.find((r) => r.profile.name === p.name)
    if (!existing && rows.length >= 24) {
      say(
        t(
          'Tối đa 24 hồ sơ. Xóa một hồ sơ trước khi lưu.',
          'Limit 24 profiles. Delete one before saving.',
        ),
      )
      return
    }
    await putProfile({ profile: p, rule: imported ? undefined : existing?.rule })
    await refresh(p.name)
    rename('')
    say(t('Đã lưu', 'Saved') + ' · ' + p.name)
  }
  async function confirm() {
    if (!pending) return
    const { kind, profile } = pending
    ask(null)
    if (kind === 'apply') await apply(profile)
    else if (kind === 'delete') {
      await removeProfile(profile.name)
      await refresh()
    } else await save(profile, kind === 'import')
  }
  async function rule(enable: boolean) {
    if (!row) return
    let next: Trigger | undefined
    if (enable) {
      try {
        next = trigger(kind, value)
      } catch {
        say(
          t(
            'Kiểm tra giờ hoặc nhập tên ứng dụng, ví dụ game.exe.',
            'Check the time or enter an app name such as game.exe.',
          ),
        )
        return
      }
    }
    if (
      next &&
      rows.some((r) => r !== row && r.rule?.kind === next.kind && r.rule.value === next.value)
    ) {
      say(t('Điều kiện đã dùng.', 'Trigger already assigned.'))
      return
    }
    active.current.delete(row.profile.name)
    await putProfile({ profile: row.profile, rule: next })
    await refresh()
    say(enable ? t('Đã bật tự động', 'Automation enabled') : t('Đã tắt tự động', 'Automation off'))
  }
  function download(p: Workspace) {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([JSON.stringify(p)], { type: 'application/json' }))
    a.download = p.name.replace(/[^\p{L}\d_-]/gu, '-') + '.luma-workspace.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 30000)
  }
  if (!root || !visible) return null
  return createPortal(
    <fieldset
      className="ws-profiles"
      translate="no"
      disabled={busy}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <legend>
        {t('Hồ sơ Luma', 'Workspace profiles')} · {rows.length}/24
      </legend>
      <small>
        {t(
          'Sơ đồ, cảnh LED, mẫu LCD, liên kết, độ sáng và ngôn ngữ. Tệp chứa ảnh và tham chiếu video, không chứa video gốc.',
          'Layout, LED scenes, LCD profiles, links, brightness and language. Exports include photos and video references. Keep original videos separately.',
        )}
      </small>
      <div>
        <input
          data-ws="name"
          value={name}
          maxLength={60}
          placeholder={t('Tên hồ sơ', 'Profile name')}
          onChange={(e) => rename(e.target.value)}
        />
        <button
          data-ws="save"
          disabled={!name.trim()}
          onClick={() =>
            run(async () => {
              const p = captureWorkspace(await window.luma.read(), name)
              if (rows.some((r) => r.profile.name === p.name)) ask({ kind: 'replace', profile: p })
              else await save(p)
            })
          }
        >
          {t('Lưu hiện tại', 'Save current')}
        </button>
      </div>
      <div>
        <select
          data-ws="profile"
          value={selected}
          aria-label={t('Hồ sơ', 'Profile')}
          onChange={(e) => {
            select(e.target.value)
            choose('time')
            setValue('20:00')
            ask(null)
            say('')
          }}
        >
          {!rows.length && <option value="">{t('Chưa có hồ sơ', 'No profiles')}</option>}
          {rows.map((r) => (
            <option key={r.profile.name} value={r.profile.name}>
              {r.rule ? '● ' : ''}
              {r.profile.name}
            </option>
          ))}
        </select>
        <button
          data-ws="apply"
          disabled={!row}
          onClick={() => row && ask({ kind: 'apply', profile: row.profile })}
        >
          {t('Nạp', 'Load')}
        </button>
        <button
          data-ws="delete"
          disabled={!row}
          onClick={() => row && ask({ kind: 'delete', profile: row.profile })}
        >
          {t('Xóa', 'Delete')}
        </button>
      </div>
      <div>
        <button onClick={() => file.current?.click()}>{t('Nhập JSON', 'Import JSON')}</button>
        <input
          hidden
          type="file"
          ref={file}
          data-ws="import"
          accept=".json"
          onChange={(e) => {
            const input = e.target.files?.[0]
            e.target.value = ''
            if (input)
              void run(async () => {
                if (input.size > workspaceLimit) throw Error()
                ask({ kind: 'import', profile: validateWorkspace(JSON.parse(await input.text())) })
              })
          }}
        />
        <button data-ws="export" disabled={!row} onClick={() => row && download(row.profile)}>
          {t('Xuất JSON', 'Export JSON')}
        </button>
        {last && (
          <button data-ws="undo" onClick={() => run(() => apply(last))}>
            {t('Hoàn tác', 'Undo load')}
          </button>
        )}
      </div>
      {pending && (
        <section>
          <b>
            {
              {
                apply: t('Thay bố trí và thư viện hiện tại?', 'Replace current layout and libraries?'),
                delete: t('Xóa hồ sơ và lịch?', 'Delete profile and trigger?'),
                import: t(
                  'Lưu hồ sơ nhập, ghi đè nếu trùng tên và tắt lịch của hồ sơ?',
                  'Save import, replace any matching profile and disable its trigger?',
                ),
                replace: t('Ghi đè hồ sơ?', 'Replace profile?'),
              }[pending.kind]
            }
          </b>
          <small>
            {pending.profile.name} · {pending.profile.scene.fans.length} {t('thiết bị', 'devices')} ·{' '}
            {pending.profile.config.name}
          </small>
          <div>
            <button data-ws="confirm" onClick={() => run(confirm)}>
              {t('Xác nhận', 'Confirm')}
            </button>
            <button onClick={() => ask(null)}>{t('Hủy', 'Cancel')}</button>
          </div>
        </section>
      )}
      {row && (
        <details>
          <summary>
            {t('Chuyển tự động', 'Auto-switch')} · {enabled.length} {t('đang bật', 'enabled')}
          </summary>
          <small>
            {t(
              'Tự thay sơ đồ và thư viện khi khớp điều kiện. Chỉ kiểm tra tên ứng dụng khi bật quy tắc ứng dụng.',
              'Matching a trigger replaces the current workspace and libraries. Application names are checked only with an enabled app rule.',
            )}
          </small>
          <div>
            <select
              data-ws="rule"
              value={kind}
              onChange={(e) => {
                choose(e.target.value as Trigger['kind'])
                setValue(e.target.value === 'time' ? '20:00' : e.target.value === 'event' ? 'boot' : '')
              }}
            >
              <option value="time">{t('Giờ máy', 'Local time')}</option>
              <option value="event">{t('PC ảo', 'Virtual PC')}</option>
              <option value="app">{t('Ứng dụng', 'Active app')}</option>
            </select>
            {kind === 'event' ? (
              <select data-ws="trigger" value={value} onChange={(e) => setValue(e.target.value)}>
                {events.map((v, i) => (
                  <option key={v} value={v}>
                    {en ? v : ['Bật máy', 'Ngủ', 'Đánh thức', 'Tắt máy'][i]}
                  </option>
                ))}
              </select>
            ) : (
              <input
                type={kind === 'time' ? 'time' : 'text'}
                maxLength={100}
                data-ws="trigger"
                value={value}
                placeholder="game.exe"
                onChange={(e) => setValue(e.target.value)}
              />
            )}
          </div>
          <div>
            <button disabled={!value.trim()} data-ws="enable" onClick={() => run(() => rule(true))}>
              {row.rule ? t('Cập nhật', 'Update') : t('Bật', 'Enable')}
            </button>
            {row.rule && (
              <button data-ws="disable" onClick={() => run(() => rule(false))}>
                {t('Tắt', 'Disable')} · {row.rule.value}
              </button>
            )}
          </div>
        </details>
      )}
      {message && <small role="status">{message}</small>}
    </fieldset>,
    root,
  )
}
