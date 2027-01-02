/** @jsxImportSource ../locale */
import WorkspaceProfiles from '../WorkspaceProfiles'
import { Activity as Keep, Fragment, useState, useEffect, useRef, lazy, Suspense } from 'react'
import {
  LayoutGrid,
  Clapperboard,
  Network,
  Download,
  Upload,
  Box,
  Lightbulb,
  Monitor,
  Square,
  Layers,
  Settings,
  Plug,
  Save,
  ChevronRight,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Copy,
  X,
  CircleDot,
  SlidersHorizontal,
  Activity,
} from 'lucide-react'
import { useDevice, send } from '../../../../packages/ui/src'
import {
  initial,
  blank,
  cable,
  uid,
  append,
  makeFan,
  count,
  upsert,
  model,
  type Template,
  type Scene,
} from './model'
import { Field } from './Field'
import { Builder } from './Builder'
import { Signals } from './Signals'
import { readTemplate, downloadTemplate, maxFile } from './templateFile'
import { version } from '../../../../package.json'
import './editor.css'
import './signals.css'
import { studioLayout } from './layout'
import { LanguageSwitch, useLanguage } from '../locale/language'
import Home from '../Home'
import Brand from '../Brand'
import '../shell.css'
const MonitorPanel = lazy(() => import('../../../monitor/src'))
const RGB = lazy(() => import('../../../rgb/src'))
const FanSimulator = lazy(() => import('../../../fan/src'))
type Tab = 'home' | 'lighting' | 'builder' | 'signals' | 'studio' | 'output' | 'lcd' | 'rgb' | 'fan'
const LCD = lazy(() => import('../../../display/src'))
const Studio = lazy(() => import('../../../studio/src'))
const key = 'luma.workspace.1'
function restore(): Scene {
  try {
    const scene = JSON.parse(localStorage.getItem(key) || 'null') as Scene
    if (scene?.templates.length && scene.fans.every((f) => !!model(scene, f))) return scene
  } catch {}
  return initial()
}
type Dialog = 'library' | 'settings' | 'add' | 'reset' | 'apply' | null
export default function Designer({ standalone = false }: { standalone?: boolean }) {
  const language = useLanguage()
  const [tab, setTab] = useState<Tab>(standalone ? 'studio' : 'home')
  const [previewing, preview] = useState(false)
  const [visited, visit] = useState<Tab[]>([tab])
  const studio = tab === 'studio',
    builder = tab === 'builder',
    signals = tab === 'signals'
  const [scene, store] = useState<Scene>(restore),
    [ids, pick] = useState(() => scene.fans.slice(0, 3).map((f) => f.id))
  const [draft, update] = useState<Template>(() => blank())
  const [historyRevision, bump] = useState(0)
  const fileInput = useRef<HTMLInputElement>(null)
  const [dialog, modal] = useState<Dialog>(null)
  const [led, toggle] = useState(false),
    [collapsed, collapse] = useState(false)
  const [message, tell] = useState(''),
    timer = useRef<number>(0)
  const [history, past] = useState<Scene[]>([]),
    [future, next] = useState<Scene[]>([])
  const device = useDevice()
  function toast(msg: string) {
    tell(msg)
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => tell(''), 2700)
  }
  useEffect(() => {
    if (!localStorage.getItem(key)) {
      try {
        localStorage.setItem(key, JSON.stringify(scene))
      } catch {
        toast('Chưa lưu được sơ đồ')
      }
    }
    const sync = (event: StorageEvent) => {
      if (event.key !== key) return
      store(restore())
      past([])
      next([])
      pick([])
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])
  useEffect(() => {
    void send({ op: 'layout', value: studioLayout(scene) }).catch(() =>
      toast('Không đồng bộ được bố trí với Studio'),
    )
  }, [scene])
  function persist(s: Scene) {
    store(s)
    try {
      localStorage.setItem(key, JSON.stringify(s))
      return true
    } catch {
      toast('Chưa lưu được trên máy')
      return false
    }
  }
  function commit(s: Scene) {
    past((h) => [...h.slice(-64), scene])
    next([])
    return persist(s)
  }
  function undo() {
    if (!history.length) return
    bump((v) => v + 1)
    persist(history[history.length - 1])
    past(history.slice(0, -1))
    next([scene, ...future])
  }
  function redo() {
    if (!future.length) return
    bump((v) => v + 1)
    persist(future[0])
    past([...history, scene])
    next(future.slice(1))
  }
  function edit(id?: string) {
    tell('')
    if (id) update(scene.templates.find((t) => t.id === id)!)
    modal(null)
    go('builder')
  }
  function fresh() {
    tell('')
    const t = blank()
    t.name = 'Quạt tùy chỉnh ' + (scene.templates.length + 1)
    update(t)
    modal(null)
    go('builder')
  }
  const previous = scene.templates.find((t) => t.id === draft.id)
  const linked = scene.fans.filter((f) => f.model === draft.id).length
  function save(confirm = false) {
    if (!builder) {
      if (persist(scene)) toast('Đã lưu bố trí trên máy')
      return
    }
    if (!draft.name.trim() || !count(draft)) {
      toast('Nhập tên và chọn ít nhất một vùng LED')
      return
    }
    if (previous && linked && previous !== draft && !confirm) {
      modal('apply')
      return
    }
    const s = upsert(scene, draft)
    if (commit(s)) toast(previous ? 'Đã cập nhật mẫu' : 'Đã lưu mẫu trong thư viện')
    modal(null)
  }
  function add(t: Template, n = 1, a = 0, flip = false) {
    if (!count(t) || !t.name.trim()) {
      toast('Nhập tên và chọn vùng sáng')
      return
    }
    // Editing a linked template and adding a variant must not rewrite unrelated fans.
    const old = scene.templates.find((x) => x.id === t.id)
    if (old && old !== t) t = { ...t, id: uid(), name: t.name + ' · bản sao' }
    const base = upsert(scene, t),
      g = n > 1 ? uid() : ''
    const list = Array.from({ length: n }, (_, i) => ({
      ...makeFan(
        t.id,
        480 - ((Math.min(n, 4) - 1) * 168 + 160) / 2 + (i % 4) * 168,
        275 + Math.floor(i / 4) * 168,
        g,
        a,
      ),
      flip,
      ...(t.cable
        ? scene.fans.some((f) => model(scene, f).cable)
          ? { size: 190, x: 435, y: 345 }
          : { size: 260, x: 350, y: 230 }
        : {}),
    }))
    const out = append(base, list)
    if (commit(out))
      toast(
        out.fans.slice(-n).some((f) => f.port < 0)
          ? 'Đã thêm · Dấu ! là thiết bị chưa gán cổng'
          : t.cable
            ? 'Đã thêm cover vào sơ đồ'
            : 'Đã thêm ' + n + ' quạt vào sơ đồ',
      )
    pick(list.map((f) => f.id))
    update(t)
    modal(null)
    go('lighting')
  }
  function cloneTemplate(t: Template) {
    update({ ...t, id: uid(), name: t.name + ' · bản sao' })
    modal(null)
    go('builder')
  }
  useEffect(() => {
    function keydown(e: KeyboardEvent) {
      if (e.key === 'Escape' && dialog) {
        e.stopPropagation()
        modal(null)
      }
      if ((builder || tab === 'lighting') && !dialog && e.ctrlKey && e.key.toLowerCase() === 's') {
        e.preventDefault()
        save()
      }
      if (dialog) e.stopPropagation()
    }
    window.addEventListener('keydown', keydown, true)
    return () => window.removeEventListener('keydown', keydown, true)
  })
  const editorTab = ['lighting', 'studio', 'builder', 'signals'].includes(tab)
  function go(next: Tab | 'settings' | 'library') {
    tell('')

    if (next === 'settings' || next === 'library') {
      modal(next)
      return
    }
    modal(null)
    visit((prev) => (prev.includes(next) ? prev : [...prev, next]))
    // A preview may run behind the LCD or Connections page. Yield to other LED editors.
    if (!['lighting', 'home', 'lcd', 'output'].includes(next)) preview(false)
    setTab(next)
  }
  useEffect(
    () =>
      window.luma.onNavigate((id) =>
        go(
          (
            {
              designer: 'lighting',
              hub: 'home',
              studio: 'studio',
              display: 'lcd',
              monitor: 'output',
              rgb: 'rgb',
              fan: 'fan',
            } as const
          )[id],
        ),
      ),
    [],
  )
  useEffect(() => {
    const title = document.querySelector<HTMLElement>('.luma-nav [aria-current=page] span')?.textContent
    document.title = 'Luma v' + version + (title ? ' · ' + title : '')
  }, [tab, language, !!device])
  if (!device) return null
  const en = language === 'en'
  const nav = [
    [LayoutGrid, 'home', 'Tổng quan', en ? 'Overview' : 'Tổng quan'],
    [Lightbulb, 'lighting', 'Ánh sáng', en ? 'LED layout' : 'Sơ đồ LED'],
    [Clapperboard, 'studio', 'Studio', en ? 'Effects' : 'Hiệu ứng'],
    [Monitor, 'lcd', 'LCD Studio', en ? 'LCD screen' : 'Màn hình LCD'],
    [Activity, 'output', 'Hub · USB', en ? 'Connections' : 'Kết nối'],
    [Box, 'builder', 'Thiết bị', en ? 'Device builder' : 'Tạo thiết bị'],
    [Network, 'signals', 'Tín hiệu', en ? 'LED mapping' : 'Thứ tự LED'],
    [Layers, 'library', 'Thư viện', en ? 'Templates' : 'Mẫu thiết bị'],
  ] as const
  const off = scene.fans.filter((f) => f.port < 0).length
  const menu = (
    <nav className="luma-nav" aria-label={en ? 'Navigation' : 'Điều hướng'}>
      <button title="Thu gọn thanh bên" className="brand" onClick={() => collapse(!collapsed)}>
        <Brand />
      </button>
      {nav.map(([Icon, id, title, label], i) => (
        <Fragment key={id}>
          {i === 5 && <div className="nav-group">{en ? 'Customize' : 'Tùy chỉnh'}</div>}
          <button
            title={title}
            data-tab={id}
            aria-current={tab === id ? 'page' : undefined}
            className={'nav-item' + ((dialog ?? tab) === id ? ' here' : '')}
            onClick={() => go(id)}
          >
            <Icon />
            <span>{label}</span>
          </button>
        </Fragment>
      ))}
      <div className="nav-spacer" />
      {(['led', 'lcd'] as const).map(
        (k) =>
          device.outputs?.[k].active && (
            <button
              className="nav-item live-stop"
              key={k}
              onClick={() => window.luma.output(k, 'stop')}
              title={(en ? 'Stop ' : 'Dừng ') + k.toUpperCase()}
            >
              <Square />
              <span>{(en ? 'Stop ' : 'Dừng ') + k.toUpperCase()}</span>
            </button>
          ),
      )}
      <LanguageSwitch />
      <button className="nav-item" title="Cài đặt" data-tab="settings" onClick={() => go('settings')}>
        <Settings />
        <span>Cài đặt</span>
      </button>
    </nav>
  )
  const cls = 'editor' + (editorTab ? '' : ' inactive-editor')
  const appId = standalone ? 'studio' : 'designer'
  const live = [device.outputs?.led.active ? 'LED' : '', device.outputs?.lcd.active ? 'LCD' : '']
    .filter(Boolean)
    .join(' + ')
  const workspace = !standalone && <WorkspaceProfiles s={device} visible={dialog === 'settings'} />
  const pages = [
    ['lcd', LCD, en ? 'LCD display' : 'Màn hình LCD'],
    ['output', MonitorPanel, en ? 'Connections' : 'Kết nối'],
    ['rgb', RGB, en ? 'Port colors' : 'Tô màu theo cổng'],
    ['fan', FanSimulator, en ? 'Fan simulator' : 'Quạt mô phỏng'],
  ] as const
  return (
    <div className={'luma-shell' + (collapsed ? ' compact' : '')} data-app={appId} data-page={tab}>
      {workspace}
      {menu}
      <div className="luma-body">
        {tab === 'home' && <Home s={device} go={go} />}
        {pages.map(
          ([id, Panel, title]) =>
            visited.includes(id) && (
              <div
                key={id}
                data-page-panel={id}
                hidden={tab !== id}
                className={'shell embedded ' + (id === 'lcd' ? 'lcd-shell' : '')}
              >
                <main>
                  <header>
                    <h1>{title}</h1>
                    <span className="tag">{live ? 'USB · ' + live : en ? 'Preview' : 'Xem trước'}</span>
                  </header>
                  <Suspense fallback={<section>Đang tải…</section>}>
                    <Panel s={device} />
                  </Suspense>
                </main>
              </div>
            ),
        )}
        <div className={cls}>
          <header>
            <div className="crumb">
              <button title="Ẩn / hiện thanh bên" onClick={() => collapse(!collapsed)}>
                {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
              </button>
              <span>{builder ? 'Thiết bị' : signals ? 'Hub ảo' : 'Ánh sáng'}</span>
              <ChevronRight />
              {studio
                ? 'Studio'
                : builder
                  ? draft.cable
                    ? 'Cover dây nguồn'
                    : 'Tạo mẫu quạt'
                  : signals
                    ? 'Tín hiệu'
                    : 'Sơ đồ'}
            </div>
            <div className="switch modes">
              {['Realistic View', 'LED View'].map((name, i) => (
                <button
                  aria-pressed={led === !!i}
                  key={name}
                  onClick={() => toggle(!!i)}
                  className={led === !!i ? 'chosen' : ''}
                >
                  {i ? <CircleDot /> : <Box />}
                  {name}
                </button>
              ))}
            </div>
            <div className="line">
              <span className="badge">
                <Box />
                {live
                  ? 'USB · ' + live
                  : device.manager?.mode === 'exclusive' || device.second?.mode === 'exclusive'
                    ? 'LED ảo · ' + device.sourceRate + ' FPS'
                    : 'Mô phỏng'}
              </span>
              <button onClick={() => save()}>
                <Save />
                {builder ? 'Lưu mẫu' : 'Lưu bố trí'}
              </button>
            </div>
          </header>
          {visited.includes('studio') && (
            <Keep mode={studio ? 'visible' : 'hidden'}>
              <Suspense fallback={<section className="desk">Đang mở Studio…</section>}>
                <Studio scene={scene} led={led} device={device} notify={toast} />
              </Suspense>
            </Keep>
          )}
          {visited.includes('builder') && (
            <Keep mode={builder ? 'visible' : 'hidden'}>
              <Builder
                key={draft.id}
                t={draft}
                setT={update}
                led={led}
                add={(...args) => add(draft, ...args)}
                newTemplate={fresh}
              />
            </Keep>
          )}
          {signals && (
            <Signals
              key={historyRevision}
              scene={scene}
              led={led}
              ids={ids}
              pick={pick}
              commit={commit}
              undo={undo}
              redo={redo}
              canBack={!!history.length}
              canNext={!!future.length}
              edit={edit}
              notify={toast}
              frame={device.frame}
              studioActive={!!device.studio?.active}
            />
          )}
          {visited.includes('lighting') && (
            <Keep mode={['lighting', 'home', 'lcd', 'output'].includes(tab) ? 'visible' : 'hidden'}>
              <Field
                playing={previewing}
                play={preview}
                scene={scene}
                commit={commit}
                led={led}
                ids={ids}
                pick={pick}
                add={() => modal('add')}
                edit={edit}
                device={device}
                undo={undo}
                redo={redo}
                canBack={!!history.length}
                canNext={!!future.length}
                notify={toast}
              />
            </Keep>
          )}
          <footer>
            <Plug />
            {live ? 'USB · ' + live : 'Chưa kết nối phần cứng'}
            {device.outputs?.led.active && (
              <button onClick={() => window.luma.output('led', 'stop')}>■ LED</button>
            )}
            {device.outputs?.lcd.active && (
              <button onClick={() => window.luma.output('lcd', 'stop')}>■ LCD</button>
            )}
            <span className="spacer" />
            {!builder && (
              <>
                {scene.fans.length} {scene.fans.some((f) => model(scene, f).cable) ? 'thiết bị' : 'quạt'}{' '}
                ·{' '}
                {scene.fans
                  .filter((f) => f.port >= 0 && !f.source)
                  .reduce((n, f) => n + count(model(scene, f)), 0)}{' '}
                / 280 LED ảo {off ? ' · ' + off + ' chưa gán' : ''}
              </>
            )}
          </footer>
          {message && (
            <div className="toast" role="status">
              {message}
            </div>
          )}
          {dialog && (
            <div
              className="shade"
              onMouseDown={(e) => {
                if (e.target === e.currentTarget) modal(null)
              }}
            >
              <div
                className="popup"
                style={
                  dialog === 'settings'
                    ? { width: 'min(620px,90vw)', maxHeight: '85vh', overflow: 'auto' }
                    : undefined
                }
                role="dialog"
                aria-modal="true"
              >
                <div className="line">
                  <h2>
                    {
                      {
                        settings: 'Cài đặt · Luma v' + version,
                        library: 'Thư viện mẫu',
                        add: 'Thêm quạt',
                        apply: 'Cập nhật mẫu liên kết',
                        reset: 'Đặt lại sơ đồ',
                      }[dialog]
                    }
                  </h2>
                  <button title="Đóng" onClick={() => modal(null)}>
                    <X />
                  </button>
                </div>
                {dialog === 'settings' ? (
                  <>
                    <div className="line">
                      <span>{language === 'en' ? 'Language' : 'Ngôn ngữ'}</span>
                      <LanguageSwitch />
                    </div>
                    <div id="workspace-profiles" />
                    <p>
                      V chọn · B tô LED · R xoay · F lật · Space kéo nền · Ctrl + D nhân bản · Ctrl + G
                      gom nhóm · Ctrl + Z hoàn tác. Nhấp đúp vào một quạt để chọn riêng.
                    </p>
                    <button className="wide" onClick={() => window.luma.open('monitor')}>
                      <Activity />
                      Hub · USB
                    </button>
                    <button className="wide" onClick={() => window.luma.open('rgb')}>
                      <SlidersHorizontal />
                      Điều khiển từng cổng
                    </button>
                    <button className="wide" onClick={() => go('fan')}>
                      {en ? 'Fan simulator' : 'Quạt mô phỏng'}
                    </button>
                    <button className="wide" onClick={() => modal('reset')}>
                      Khôi phục sơ đồ minh họa
                    </button>
                  </>
                ) : dialog === 'reset' ? (
                  <>
                    <p>
                      Thay toàn bộ sơ đồ và thư viện bằng 10 quạt minh họa? Bạn có thể hoàn tác trên sơ
                      đồ.
                    </p>
                    <button
                      className="prime wide"
                      onClick={() => {
                        const s = initial()
                        commit(s)
                        pick(s.fans.slice(0, 3).map((f) => f.id))
                        modal(null)
                        update(blank())
                        go('lighting')
                      }}
                    >
                      Khôi phục
                    </button>
                  </>
                ) : dialog === 'apply' ? (
                  <>
                    <p>
                      Áp dụng cấu trúc này cho {linked} thiết bị? Bố trí vẫn giữ nguyên. Dải địa chỉ bị
                      trùng hoặc vượt cổng sẽ được bỏ gán.
                    </p>
                    <button className="prime wide" onClick={() => save(true)}>
                      Cập nhật {linked} thiết bị
                    </button>
                    <button className="wide" onClick={() => cloneTemplate(draft)}>
                      Tạo bản sao để chỉnh riêng
                    </button>
                  </>
                ) : (
                  <>
                    <button className="prime wide" onClick={fresh}>
                      <Plus />
                      Tạo mẫu quạt mới
                    </button>
                    <button
                      className="wide"
                      onClick={() => {
                        edit()
                        update(cable())
                      }}
                    >
                      <Plus />
                      Tạo cover dây nguồn
                    </button>

                    <input
                      hidden
                      type="file"
                      ref={fileInput}
                      accept=".json,application/json"
                      aria-label="Tệp mẫu JSON"
                      onChange={async (e) => {
                        const file = e.currentTarget.files?.[0]
                        e.currentTarget.value = ''
                        if (!file) return
                        try {
                          if (file.size > maxFile) throw Error('Mẫu vượt quá 512 KB.')
                          const t = readTemplate(await file.text())
                          if (commit(upsert(scene, t))) toast('Đã nhập mẫu · ' + t.name)
                        } catch (err) {
                          toast((err as Error).message)
                        }
                      }}
                    />
                    <button className="wide" onClick={() => fileInput.current?.click()}>
                      <Upload />
                      Nhập mẫu JSON
                    </button>
                    {scene.templates.map((t) => (
                      <div key={t.id} className="line library">
                        <div>
                          <b translate="no">{t.name}</b>
                          <small>
                            {count(t)} LED · {scene.fans.filter((f) => f.model === t.id).length} thiết bị
                          </small>
                        </div>
                        <button
                          title="Xuất mẫu JSON"
                          onClick={() => {
                            try {
                              downloadTemplate(t)
                            } catch (err) {
                              toast((err as Error).message)
                            }
                          }}
                        >
                          <Download />
                        </button>
                        <button title="Tạo bản sao" onClick={() => cloneTemplate(t)}>
                          <Copy />
                        </button>
                        <button onClick={() => edit(t.id)}>Sửa</button>
                        <button className="lit" onClick={() => add(t)}>
                          Thêm
                        </button>
                      </div>
                    ))}
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
