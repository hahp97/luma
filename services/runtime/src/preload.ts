import { contextBridge, ipcRenderer } from 'electron'
import type { Bridge, Snapshot, AppId } from '../../../packages/device-sdk/src/index'
let pending: AppId | undefined
let navigate: ((id: AppId) => void) | undefined
ipcRenderer.on('desktop:tab', (_event, id: AppId) => {
  if (navigate) navigate(id)
  else pending = id
})
const api: Bridge = {
  pawnInfo: () => ipcRenderer.invoke('desktop:pawn-info'),
  foreground: () => ipcRenderer.invoke('desktop:foreground'),
  output: (id, action, options) => ipcRenderer.invoke('output:control', id, action, options),
  screen: (data) => ipcRenderer.invoke('output:screen', data),
  preflight: () => ipcRenderer.invoke('virtual:preflight'),
  recording: (id) => ipcRenderer.invoke('virtual:recording', id),
  sample: (id) => ipcRenderer.invoke('virtual:sample', id),
  read: () => ipcRenderer.invoke('virtual:read'),
  send: (c) => ipcRenderer.invoke('virtual:send', c),
  open: (id) => ipcRenderer.invoke('window:open', id),
  onNavigate: (fn) => {
    navigate = fn
    if (pending) {
      fn(pending)
      pending = undefined
    }
    return () => {
      if (navigate === fn) navigate = undefined
    }
  },
  subscribe: (fn) => {
    const onFrame = (_: unknown, s: Snapshot) => fn(s)
    ipcRenderer.on('virtual:frame', onFrame)
    return () => {
      ipcRenderer.removeListener('virtual:frame', onFrame)
    }
  },
}
contextBridge.exposeInMainWorld('luma', api)
