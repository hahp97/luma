import { dots, count, label, channel, model, ports, type Fan, type Scene, type Template } from './model'
export function steps(t: Template, group: boolean) {
  const sorted = dots(t)
    .filter((d) => !d.z.link)
    .sort((a, b) => a.address - b.address)
  const names = new Map(
    t.zones.filter((z) => z.kind === 'custom').map((z, i) => [z.id, 'Dải tự vẽ ' + (i + 1)]),
  )
  const buckets = new Map<string, { name: string; addresses: number[] }>()
  for (const d of sorted) {
    const key = group ? d.z.id : d.key
    let entry = buckets.get(key)
    if (!entry) {
      entry = {
        name: (names.get(d.z.id) ?? label(d.z)) + (group ? '' : ' · ' + (d.i + 1)),
        addresses: [],
      }
      buckets.set(key, entry)
    }
    entry.addresses.push(d.address)
  }
  return Array.from(buckets.values())
}
export function probeFrame(s: Scene, f: Fan, addresses: number[], on = true) {
  const frame = ports.map((n) => Array<number>(n).fill(0))
  if (on && f.port >= 0)
    for (const a of addresses) {
      if (!Number.isInteger(a) || a < 0 || a >= count(model(s, f))) throw Error('Địa chỉ ngoài quạt')
      frame[f.port][channel(s, f, a)] = 0x40ffd9
    }
  return frame
}
