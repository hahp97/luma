import { app, Menu, nativeImage, Tray, type BrowserWindow } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import { emptyMetrics, stopWindowsMetrics, systemMetrics, type Metrics } from './desktopSensors'

export { foreground, emptyMetrics, type Metrics } from './desktopSensors'

const loginArgument = '--luma-login'
export const launchedAtLogin = () => process.argv.includes(loginArgument)

type DesktopOptions = {
  open: () => void | Promise<unknown>
  onMetrics?: (metrics: Metrics) => void
  synthetic?: boolean
}

export type Desktop = {
  trayAvailable: boolean
  attach(window: BrowserWindow): void
  show(): void
  stop(): void
}

type WindowPreferences = { closeToTray: boolean; minimizeToTray: boolean }

function trayIcon() {
  const icon = nativeImage.createFromPath(path.resolve(__dirname, '../../../assets/luma.png'))
  return icon.resize({ width: 32, height: 32, quality: 'best' })
}

function readPreferences(file: string): WindowPreferences {
  try {
    const value = JSON.parse(fs.readFileSync(file, 'utf8'))
    return { closeToTray: value.closeToTray === true, minimizeToTray: value.minimizeToTray === true }
  } catch {
    return { closeToTray: false, minimizeToTray: false }
  }
}

export function startDesktop(options: DesktopOptions): Desktop {
  const synthetic = options.synthetic || process.argv.includes('--smoke')
  if (synthetic) {
    options.onMetrics?.({ ...emptyMetrics })
    return { trayAvailable: false, attach: () => {}, show: () => {}, stop: () => {} }
  }
  const settingsFile = path.join(app.getPath('userData'), 'desktop-v1.json')
  const preferences = readPreferences(settingsFile)
  const tracked = new Set<BrowserWindow>()
  let focused: BrowserWindow | undefined
  let quit = false
  let tray: Tray | undefined

  function desktopOpen() {
    if (quit) return
    const window =
      focused && !focused.isDestroyed() ? focused : [...tracked].find((w) => !w.isDestroyed())
    if (!window) {
      void Promise.resolve()
        .then(options.open)
        .catch((err) => console.error('Luma tray open failed', err))
    } else {
      if (window.isMinimized()) window.restore()
      window.show()
      window.focus()
    }
  }

  const loginSupported = process.platform === 'win32' && app.isPackaged
  const installed = app.isPackaged && fs.existsSync(path.resolve(__dirname, '../../../installed.flag'))
  const login = { path: process.execPath, args: [loginArgument], ...(installed ? { name: 'Luma' } : {}) }
  function getLaunchOnLogin(): boolean {
    try {
      return loginSupported && app.getLoginItemSettings(login).openAtLogin
    } catch {
      return false
    }
  }

  function setPreference(key: keyof WindowPreferences, value: boolean) {
    const next = { ...preferences, [key]: value }
    try {
      fs.writeFileSync(settingsFile + '.tmp', JSON.stringify(next), 'utf8')
      fs.renameSync(settingsFile + '.tmp', settingsFile)
      Object.assign(preferences, next)
    } catch (err) {
      console.error('Luma tray preference failed', err)
    }
    updateMenu()
  }

  function updateMenu() {
    tray?.setContextMenu(
      Menu.buildFromTemplate([
        { label: 'Mở Luma / Open Luma', click: desktopOpen },
        { type: 'separator' },
        {
          label: 'Đóng vào khay / Close to tray',
          type: 'checkbox',
          checked: preferences.closeToTray,
          click: (item) => setPreference('closeToTray', item.checked),
        },
        {
          label: 'Thu nhỏ vào khay / Minimize to tray',
          type: 'checkbox',
          checked: preferences.minimizeToTray,
          click: (item) => setPreference('minimizeToTray', item.checked),
        },
        {
          label: 'Chạy khi đăng nhập / Launch at login',
          type: 'checkbox',
          enabled: loginSupported,
          checked: getLaunchOnLogin(),
          click: (item) => {
            try {
              if (loginSupported) app.setLoginItemSettings({ ...login, openAtLogin: item.checked })
            } catch (err) {
              console.error('Luma login preference failed', err)
            }
            updateMenu()
          },
        },
        { type: 'separator' },
        { label: 'Thoát hoàn toàn / Quit Luma', click: () => app.quit() },
      ]),
    )
  }
  try {
    tray = new Tray(trayIcon())
    tray.setToolTip('Luma')
    tray.on('click', desktopOpen)
    tray.on('double-click', desktopOpen)
    updateMenu()
  } catch (err) {
    tray?.destroy()
    tray = undefined
    console.error('Luma tray unavailable', err)
  }

  let timer: NodeJS.Timeout | undefined
  async function measure() {
    try {
      const metrics = await systemMetrics()
      if (!quit) options.onMetrics?.(metrics)
    } catch (err) {
      console.error('Luma metrics unavailable', err)
    } finally {
      if (!quit) {
        timer = setTimeout(() => void measure(), 2500)
        timer.unref()
      }
    }
  }
  if (options.onMetrics) void measure()

  function attach(window: BrowserWindow) {
    if (tracked.has(window)) return
    tracked.add(window)
    window.on('focus', () => {
      focused = window
    })
    function close(event: Electron.Event) {
      if (!quit && tray && preferences.closeToTray) {
        event.preventDefault()
        window.hide()
      }
    }
    function minimize() {
      if (!quit && tray && preferences.minimizeToTray) window.hide()
    }
    window.on('close', close)
    window.on('minimize', minimize)
    window.once('closed', () => {
      tracked.delete(window)
      if (focused === window) focused = undefined
    })
  }

  function stop() {
    if (quit) return
    quit = true
    app.removeListener('before-quit', stop)
    if (timer) clearTimeout(timer)
    tray?.destroy()
    tray = undefined
    stopWindowsMetrics()
    tracked.clear()
  }
  app.once('before-quit', stop)
  return { trayAvailable: !!tray, attach, stop, show: desktopOpen }
}
