export interface Clip {
  id: string
  name: string
  duration: number
  start: number
  end: number
  speed: number
  loop: boolean
  follow: boolean
}
export const rates = [0.5, 0.75, 1, 1.25, 1.5, 2]
export const minLength = 0.1
export const maxBytes = 256 * 1024 * 1024
export const maxSeconds = 3600

export function parseClip(raw: unknown): Clip | null {
  if (raw === undefined || raw === null) return null
  const { id, name, duration, start, end, speed, loop, follow } = raw as Clip
  if (
    typeof id !== 'string' ||
    !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(id) ||
    typeof name !== 'string' ||
    !name.trim() ||
    name.length > 255 ||
    /[\\/:\x00-\x1f]/.test(name) ||
    !Number.isFinite(duration) ||
    duration < minLength ||
    duration > maxSeconds ||
    !Number.isFinite(start) ||
    start < 0 ||
    !Number.isFinite(end) ||
    end > duration ||
    end - start < minLength - 1e-8 ||
    !rates.includes(speed) ||
    typeof loop !== 'boolean' ||
    typeof follow !== 'boolean'
  )
    throw Error('Invalid LCD clip')
  return { id, name, duration, start, end, speed, loop, follow }
}
export function studioTime(c: Clip, seconds: number) {
  const elapsed = Math.max(0, seconds) * c.speed
  const length = c.end - c.start
  if (!c.loop) return elapsed >= length ? c.end : c.start + elapsed
  const offset = elapsed % length
  return length - offset < 1e-8 ? c.start : c.start + offset
}
export function trim(c: Clip, edge: 'start' | 'end', value: number) {
  if (!Number.isFinite(value)) return c
  return edge === 'start'
    ? { ...c, start: Math.max(0, Math.min(c.end - minLength, value)) }
    : { ...c, end: Math.min(c.duration, Math.max(c.start + minLength, value)) }
}
