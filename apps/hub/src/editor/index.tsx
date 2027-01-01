/** @jsxImportSource ../locale */
import { useState, useEffect, useRef, lazy, Suspense } from 'react'
import {
  LayoutGrid,
  Clapperboard,
  Network,
  Download,
  Upload,
  Box,
  Lightbulb,
  Monitor,
  Fan as FanIcon,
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
  const [lcd, display] = useState(false)
  const [studio, openStudio] = useState(standalone)
  const [scene, store] = useState<Scene>(restore),
    [ids, pick] = useState(() => scene.fans.slice(0, 3).map((f) => f.id))
  const [draft, update] = useState<Template>(() => blank())
  const [signals, wire] = useState(false)
  const [historyRevision, bump] = useState(0)
  const fileInput = useRef<HTMLInputElement>(null)
  const [builder, show] = useState(false),
    [dialog, modal] = useState<Dialog>(null)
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
    wire(false)
    openStudio(false)
    show(true)
  }
  function fresh() {
    tell('')
    const t = blank()
    t.name = 'Quạt tùy chỉnh ' + (scene.templates.length + 1)
    update(t)
    modal(null)
    wire(false)
    openStudio(false)
    show(true)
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
    wire(false)
    openStudio(false)
    show(false)
  }
  function cloneTemplate(t: Template) {
    update({ ...t, id: uid(), name: t.name + ' · bản sao' })
    modal(null)
    wire(false)
    openStudio(false)
    show(true)
  }
  useEffect(() => {
    function keydown(e: KeyboardEvent) {
      if (e.key === 'Escape' && dialog) {
        e.stopPropagation()
        modal(null)
      }
      if (!lcd && e.ctrlKey && e.key.toLowerCase() === 's') {
        e.preventDefault()
        save()
      }
      if (dialog) e.stopPropagation()
    }
    window.addEventListener('keydown', keydown, true)
    return () => window.removeEventListener('keydown', keydown, true)
  })
  if (!device) return null
  const nav = [
    [LayoutGrid, 'Tổng quan', () => window.luma.open('hub')],
    [Box, 'Thiết bị', () => edit()],
    [
      Lightbulb,
      'Ánh sáng',
      () => {
        tell('')
        wire(false)
        openStudio(false)
        show(false)
      },
    ],
    [
      Network,
      'Tín hiệu',
      () => {
        tell('')
        openStudio(false)
        show(false)
        wire(true)
      },
    ],
    [
      Clapperboard,
      'Studio',
      () => {
        tell('')
        show(false)
        wire(false)
        openStudio(true)
      },
    ],
    [
      Monitor,
      'LCD Studio',
      () => {
        modal(null)
        display(true)
      },
    ],
    [FanIcon, 'Tản nhiệt', () => window.luma.open('fan')],
    [Layers, 'Thư viện', () => modal('library')],
    [Activity, 'Hub ảo', () => window.luma.open('monitor')],
  ] as const
  const off = scene.fans.filter((f) => f.port < 0).length
  const menu = (
    <nav>
      <button title="Thu gọn thanh bên" className="brand" onClick={() => collapse(!collapsed)}>
        <i />
        <i />
        <i />
        <strong>LUMA</strong>
      </button>
      {nav.map(([Icon, name, action], i) => (
        <button
          key={name}
          title={name}
          className={
            (i === (lcd ? 5 : studio ? 4 : builder ? 1 : signals ? 3 : 2) && !dialog) ||
            (i === 7 && dialog === 'library')
              ? 'here'
              : ''
          }
          onClick={() => {
            if ([1, 2, 3, 4, 7].includes(i)) display(false)
            action()
          }}
        >
          <Icon />
          <span>{name}</span>
        </button>
      ))}
      <div className="spacer" />
      <LanguageSwitch />
      <button
        title="Cài đặt"
        onClick={() => {
          display(false)
          modal('settings')
        }}
      >
        <Settings />
        <span>Cài đặt</span>
      </button>
    </nav>
  )
  const cls = 'editor ' + (collapsed ? 'compact' : '')
  const appId = standalone ? 'studio' : 'designer'
  if (lcd)
    return (
      <div data-app={appId} className="lcd-page">
        <div className={cls + ' lcd-sidebar'}>{menu}</div>
        <div className="shell lcd-shell">
          <main>
            <header>
              <h1>LCD Studio</h1>
              <span className="tag">
                <Box size={15} /> Thiết bị ảo
              </span>
            </header>
            <Suspense fallback={<section>Đang tải…</section>}>
              <LCD s={device} />
            </Suspense>
            <footer>Chỉ mô phỏng · Không kết nối phần cứng</footer>
          </main>
        </div>
      </div>
    )
  return (
    <div className={cls} data-app={appId}>
      {menu}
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
            {device.manager?.mode === 'exclusive' || device.second?.mode === 'exclusive'
              ? 'LED ảo · ' + device.sourceRate + ' FPS'
              : 'Mô phỏng'}
          </span>
          <button onClick={() => save()}>
            <Save />
            {builder ? 'Lưu mẫu' : 'Lưu bố trí'}
          </button>
        </div>
      </header>
      {studio ? (
        <Suspense fallback={<section className="desk">Đang mở Studio…</section>}>
          <Studio scene={scene} led={led} device={device} notify={toast} />
        </Suspense>
      ) : builder ? (
        <Builder
          key={draft.id}
          t={draft}
          setT={update}
          led={led}
          add={(...args) => add(draft, ...args)}
          newTemplate={fresh}
        />
      ) : signals ? (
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
      ) : (
        <Field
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
      )}
      <footer>
        <Plug />
        Chưa kết nối phần cứng
        <span className="spacer" />
        {!builder && (
          <>
            {scene.fans.length} {scene.fans.some((f) => model(scene, f).cable) ? 'thiết bị' : 'quạt'} ·{' '}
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
          <div className="popup" role="dialog" aria-modal="true">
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
                <p>
                  Tất cả thao tác chỉ chạy trên thiết bị ảo. Bố trí được lưu tự động trên máy. Mẫu đang
                  chỉnh chỉ được lưu khi bấm “Lưu mẫu” hoặc thêm vào sơ đồ.
                </p>
                <p>
                  V chọn · B tô LED · R xoay · F lật · Space kéo nền · Ctrl + D nhân bản · Ctrl + G gom
                  nhóm · Ctrl + Z hoàn tác. Nhấp đúp vào một quạt để chọn riêng.
                </p>
                <button className="wide" onClick={() => window.luma.open('monitor')}>
                  <Activity />
                  Theo dõi hub ảo
                </button>
                <button className="wide" onClick={() => window.luma.open('rgb')}>
                  <SlidersHorizontal />
                  Điều khiển từng cổng
                </button>
                <button className="wide" onClick={() => modal('reset')}>
                  Khôi phục sơ đồ minh họa
                </button>
              </>
            ) : dialog === 'reset' ? (
              <>
                <p>
                  Thay toàn bộ sơ đồ và thư viện bằng 10 quạt minh họa? Bạn có thể hoàn tác trên sơ đồ.
                </p>
                <button
                  className="prime wide"
                  onClick={() => {
                    const s = initial()
                    commit(s)
                    pick(s.fans.slice(0, 3).map((f) => f.id))
                    modal(null)
                    update(blank())
                    wire(false)
                    openStudio(false)
                    show(false)
                  }}
                >
                  Khôi phục
                </button>
              </>
            ) : dialog === 'apply' ? (
              <>
                <p>
                  Áp dụng cấu trúc này cho {linked} thiết bị? Bố trí vẫn giữ nguyên. Dải địa chỉ bị trùng
                  hoặc vượt cổng sẽ được bỏ gán.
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
  )
}
