import type { Layer, LightPoint } from './studio'

export type RelayStep = { id: string; reverse: boolean }
export type Segment = RelayStep & { indices: number[] }

// The field emits the physical source first. Mirrored branches only add target names.
export function relaySegments(layout: LightPoint[], layer: Pick<Layer, 'target' | 'relay'>): Segment[] {
  const groups = new Map<string, Segment>()
  const cables = new Set<string>()
  layout.forEach((p, i) => {
    if (layer.target !== 'all' && !p.targets.includes(layer.target)) return
    const cable = p.targets.includes('cables')
    const id = p.targets.find((t) => t.startsWith('fan:'))?.slice(4) ?? (cable ? '@cables' : '@fans')
    if (cable) cables.add(id)
    const segment = groups.get(id) ?? { id, indices: [], reverse: false }
    segment.indices.push(i)
    groups.set(id, segment)
  })
  const result: Segment[] = []
  for (const step of layer.relay ?? []) {
    const segment = groups.get(step.id)
    if (!segment) continue
    if (step.reverse) segment.indices.reverse()
    result.push({ ...segment, reverse: step.reverse })
    groups.delete(step.id)
  }
  // Unlisted devices retain the original fan-first order.
  return result.concat(
    [...groups.values()].sort((a, b) => Number(cables.has(a.id)) - Number(cables.has(b.id))),
  )
}
