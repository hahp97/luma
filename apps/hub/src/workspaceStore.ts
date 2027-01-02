import {
  captureWorkspace,
  validateWorkspace,
  writeWorkspace,
  type Workspace,
  type Trigger,
} from './workspaceModel'
import { studioLayout } from './editor/layout'

export type RecordRow = { profile: Workspace; rule?: Trigger }
async function transaction<T>(
  action: (store: IDBObjectStore) => IDBRequest<T>,
  mode: IDBTransactionMode,
) {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const open = indexedDB.open('luma.workspaces', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('profiles')
    open.onerror = () => reject(open.error)
    open.onsuccess = () => resolve(open.result)
  })
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction('profiles', mode)
      tx.onabort = () => reject(tx.error)
      const req = action(tx.objectStore('profiles'))
      tx.oncomplete = () => resolve(req.result)
    })
  } finally {
    db.close()
  }
}
export const allProfiles = (): Promise<RecordRow[]> => transaction((store) => store.getAll(), 'readonly')
export const putProfile = (row: RecordRow) =>
  transaction((store) => store.put(row, row.profile.name), 'readwrite')
export const removeProfile = (name: string) => transaction((store) => store.delete(name), 'readwrite')
export async function workspaceClipIds() {
  const rows = await allProfiles()
  return rows.flatMap(({ profile: p }) =>
    [...p.profiles, p.draft].flatMap((item) => (item.clip ? [item.clip.id] : [])),
  )
}
export async function restoreWorkspace(raw: unknown) {
  const next = validateWorkspace(raw)
  const live = await window.luma.read()
  if (live.kind !== 'virtual' || !live.studio) throw Error('Virtual only')
  const previous = captureWorkspace(live, 'Previous')
  const send = window.luma.send
  async function transfer(p: Workspace) {
    await send({ op: 'layout', value: studioLayout(p.scene) })
    await send({ op: 'brightness', value: p.brightness })
    await send({ op: 'studio', value: p.config })
  }
  let changes
  try {
    await transfer(next)
    changes = writeWorkspace(next)
  } catch (e) {
    await transfer(previous)
    if (!live.studio.active) await send({ op: 'transport', action: 'stop' })
    else if (!live.studio.playing)
      await send({ op: 'transport', action: 'seek', time: live.studio.time })
    throw e
  }
  for (const c of changes)
    window.dispatchEvent(new StorageEvent('storage', { ...c, storageArea: localStorage }))
  return previous
}
