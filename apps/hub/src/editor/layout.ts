import { cablePhase, channel, count, dots, model, world, type Scene } from './model'
import type { LightPoint } from '../../../../packages/device-sdk/src/studio'
// One point per occupied hub address. Aliases add selectable targets without a second writer.
export function studioLayout(scene: Scene): LightPoint[] {
  const targets = new Map<number, Set<string>>()
  const lights = new Map<number, LightPoint>()
  for (const f of scene.fans) {
    if (f.port < 0) continue
    const t = model(scene, f),
      n = count(t)
    for (const d of dots(t)) {
      const index = channel(scene, f, d.address),
        key = 128 * f.port + index
      let names = targets.get(key)
      if (!names) {
        names = new Set()
        targets.set(key, names)
      }
      if (t.cable) names.add('cables')
      names.add('fan:' + (f.source || f.id))
      names.add('fan:' + f.id)
      if (f.group) names.add('group:' + f.group)
      names.add('zone:' + d.z.id)
      names.add('part:' + f.id + ':' + d.z.id)
      names.add('led:' + f.id + ':' + d.address)
      if (f.source || d.z.link) continue
      const p = world(f, d)
      lights.set(key, {
        port: f.port,
        index,
        x: p.x / 960,
        y: p.y / 720,
        local: t.cable ? cablePhase(t.cable, d) : d.address / n,
        ink: f.ink[d.key] ? parseInt(f.ink[d.key].slice(1), 16) : -1,
        targets: [],
      })
    }
  }
  return [...lights]
    .sort(([a], [b]) => a - b)
    .map(([k, p]) => ({ ...p, targets: Array.from(targets.get(k)!) }))
}
