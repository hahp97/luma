import {workspaceClipIds} from '../../hub/src/workspaceStore'
import { maxBytes, maxSeconds, minLength } from './videoModel'

// The database holds only bytes. An exported profile never embeds media or a path.
async function transaction<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>) {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const opening = indexedDB.open('luma.lcd.media', 1)
    opening.onupgradeneeded = () => opening.result.createObjectStore('clips')
    opening.onerror = () => reject(opening.error)
    opening.onsuccess = () => resolve(opening.result)
  })
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction('clips', mode)
      tx.onabort = () => reject(tx.error)
      const req = run(tx.objectStore('clips'))
      tx.oncomplete = () => resolve(req.result)
    })
  } finally {
    db.close()
  }
}
export async function localBlob(id: string): Promise<Blob | null> {
  const blob: unknown = await transaction('readonly', (s) => s.get(id))
  return blob instanceof Blob ? blob : null
}
export async function prune(id?: string) {
  const keys = await transaction('readonly', (s) => s.getAllKeys())
  const refs = new Set<string>(id ? [id] : [])
  // Read current references after the snapshot. Never remove a saved or draft clip.
  const profiles = JSON.parse(localStorage.getItem('luma.lcd.profiles.1') ?? '[]')
  const draft = JSON.parse(localStorage.getItem('luma.lcd.draft.1') ?? 'null')
  for (const p of [...profiles, draft]) if (p?.clip?.id) refs.add(p.clip.id)
  for(const saved of await workspaceClipIds())refs.add(saved)
  const unused = keys.filter((k) => typeof k === 'string' && !refs.has(k))
  if (unused.length)
    await transaction('readwrite', (s) => {
      for (const id of unused) s.delete(id)
      return s.count()
    })
  return unused.length
}
function probe(file: File) {
  return new Promise<number>((resolve, reject) => {
    const video = document.createElement('video')
    video.muted = true
    const url = URL.createObjectURL(file)
    const timeout = setTimeout(() => finish(0), 15000)
    function finish(seconds: number) {
      const pixels = video.videoWidth * video.videoHeight
      clearTimeout(timeout)
      video.onloadedmetadata = video.onseeked = video.onerror = null
      video.removeAttribute('src')
      video.load()
      URL.revokeObjectURL(url)
      if (
        !Number.isFinite(seconds) ||
        seconds < minLength ||
        seconds > maxSeconds ||
        pixels === 0 ||
        pixels > 3840 * 2160
      )
        reject(Error('format'))
      else resolve(seconds)
    }
    video.onerror = () => finish(0)
    video.onloadedmetadata = () => {
      // MediaRecorder WebM files can omit duration. Seek to EOF to discover it.
      if (Number.isFinite(video.duration)) finish(video.duration)
      else {
        video.onseeked = () =>
          finish(Number.isFinite(video.duration) ? video.duration : video.currentTime)
        video.currentTime = maxSeconds + 1
      }
    }
    video.preload = 'auto'
    video.src = url
  })
}
export async function importFile(file: File) {
  if (
    file.size < 1 ||
    file.size > maxBytes ||
    !/(\.mp4|\.webm)$/i.test(file.name) ||
    file.name.length > 255 ||
    /[\\/:\x00-\x1f]/.test(file.name)
  )
    throw Error('format')
  const duration = await probe(file)
  const id = crypto.randomUUID()
  try {
    await transaction('readwrite', (s) => s.add(new Blob([file], { type: file.type }), id))
  } catch {
    throw Error('storage')
  }
  return { id, duration, name: file.name }
}
