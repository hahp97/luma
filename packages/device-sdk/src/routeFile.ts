import { parseRelay } from './studio'
import type { RelayStep } from './relay'

export type RouteItem = RelayStep & { name: string; leds: number; kind: 'wire' | 'fan' }
export type RouteFile = { format: 'luma.relay'; version: 1; name: string; steps: RouteItem[] }
export const maxRouteBytes = 128 * 1024
function title(value: unknown): string {
  if (typeof value !== 'string' || !value.trim() || value.length > 48 || /[\u0000-\u001f]/.test(value))
    throw Error('Tên tuyến hoặc thiết bị không hợp lệ.')
  return value.trim()
}
export function parseRoute(raw: unknown): RouteFile {
  const r = raw as RouteFile
  if (r?.format !== 'luma.relay' || r.version !== 1 || !Array.isArray(r.steps) || !r.steps.length)
    throw Error('Cần tệp tuyến Relay phiên bản 1.')
  const steps = parseRelay(r.steps).map((step, i) => {
    const { name, leds, kind } = r.steps[i]
    if ((kind !== 'wire' && kind !== 'fan') || !Number.isInteger(leds) || leds < 1 || leds > 280)
      throw Error('Thông tin thiết bị không hợp lệ.')
    return { ...step, name: title(name), leds, kind }
  })
  if (steps.reduce((n, s) => n + s.leds, 0) > 280) throw Error('Tuyến vượt 280 địa chỉ.')
  return { format: 'luma.relay', version: 1, name: title(r.name), steps }
}
export function bindRoute(file: RouteFile, current: RouteItem[], mapping: Map<string, string>) {
  const byId = new Map(current.map((s) => [s.id, s]))
  const taken = new Set<string>()
  const matched: RelayStep[] = []
  let resized = 0
  for (const step of file.steps) {
    const id = mapping.get(step.id) ?? step.id
    const s = byId.get(id)
    if (!s || s.kind !== step.kind) continue
    if (taken.has(id)) throw Error('Thiết bị đã được dùng trong tuyến.')
    taken.add(id)
    if (s.leds !== step.leds) resized++
    matched.push({ id, reverse: step.reverse })
  }
  const extra = current.filter((s) => !taken.has(s.id)).map(({ id, reverse }) => ({ id, reverse }))
  return { steps: [...matched, ...extra], matched: matched.length, extra: extra.length, resized }
}
