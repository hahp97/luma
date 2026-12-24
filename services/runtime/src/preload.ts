import { contextBridge, ipcRenderer } from 'electron'
import type { Bridge, Snapshot } from '../../../packages/device-sdk/src/index'
const api: Bridge = {
  preflight: () => ipcRenderer.invoke('virtual:preflight'),
  recording: (id) => ipcRenderer.invoke('virtual:recording', id),
  sample: (id) => ipcRenderer.invoke('virtual:sample', id),
  read: () => ipcRenderer.invoke('virtual:read'),
  send: (c) => ipcRenderer.invoke('virtual:send', c),
  open: (id) => ipcRenderer.invoke('window:open', id),
  subscribe: (fn) => {
    const onFrame = (_: unknown, s: Snapshot) => fn(s)
    ipcRenderer.on('virtual:frame', onFrame)
    return () => {
      ipcRenderer.removeListener('virtual:frame', onFrame)
    }
  },
}
contextBridge.exposeInMainWorld('luma', api)
