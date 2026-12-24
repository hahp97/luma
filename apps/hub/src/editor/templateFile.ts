import { cable, blank, sequence, uid, type Template, type Zone } from './model'

export const maxFile = 512 * 1024
function check(ok: unknown, reason: string): asserts ok {
  if (!ok) throw Error(reason)
}
export function readTemplate(raw: string): Template {
  check(new TextEncoder().encode(raw).length <= maxFile, 'Mẫu vượt quá 512 KB.')
  let file
  try {
    file = JSON.parse(raw)
  } catch {
    throw Error('Tệp JSON không hợp lệ.')
  }
  check(file?.format === 'luma.fan' && file.version === 1, 'Cần tệp mẫu Luma phiên bản 1.')
  const { zones, name, order } = file
  check(typeof name === 'string' && name.trim() && name.length <= 128, 'Tên mẫu không hợp lệ.')
  check(Array.isArray(zones) && zones.length <= 64, 'Cần danh sách tối đa 64 vùng.')
  const ids = new Set<string>()
  const required = new Map(blank().zones.map((z) => [z.id, z]))
  const rows: Zone[] = zones.map((z) => {
    check(
      typeof z?.id === 'string' && /^[a-zA-Z0-9_-]{1,48}$/.test(z.id) && !ids.has(z.id),
      'Mã vùng trùng hoặc không hợp lệ.',
    )
    ids.add(z.id)
    check(
      Number.isInteger(z.n) &&
        z.n >= 1 &&
        z.n <= 120 &&
        typeof z.on === 'boolean' &&
        typeof z.reverse === 'boolean',
      'Thông số vùng không hợp lệ.',
    )
    const row: Zone = { id: z.id, kind: z.kind, n: z.n, on: z.on, reverse: z.reverse, side: z.side }
    if (z.kind === 'custom') {
      check(
        z.side === -1 &&
          Array.isArray(z.path) &&
          z.path.length >= 2 &&
          z.path.length <= 512 &&
          z.path.every((p: unknown) => {
            const pt = p as { x: number; y: number }
            return pt && [pt.x, pt.y].every((v) => Number.isFinite(v) && v >= 0 && v <= 100)
          }),
        'Đường LED không hợp lệ.',
      )
      row.path = z.path.map(({ x, y }: { x: number; y: number }) => ({ x, y }))
    } else {
      const origin = required.get(z.id)
      check(origin && origin.kind === z.kind && origin.side === z.side, 'Vùng LED không hợp lệ.')
      required.delete(z.id)
    }
    if (z.link !== undefined) {
      check(typeof z.link === 'string' && z.link !== z.id, 'Liên kết không hợp lệ.')
      row.link = z.link
    }
    return row
  })
  check(required.size === 0, 'Thiếu vùng chuẩn của quạt.')
  for (const z of rows)
    if (z.link !== undefined)
      check(
        rows.some((a) => a.id === z.link && a.on && !a.link),
        'Thiếu vùng nguồn hoặc liên kết vòng.',
      )
  const t: Template = { id: uid(), name: name.trim(), zones: rows }
  if (file.cable !== undefined) {
    check(file.cable && !order, 'Cấu hình dây nguồn không hợp lệ.')
    const expected = cable(file.cable, t.id, t.name)
    check(
      expected.zones.some((z) => z.on),
      'Mẫu chưa có LED.',
    )
    check(
      expected.zones.length === rows.length &&
        expected.zones.every((z, i) => {
          const r = rows[i]
          return (
            z.id === r.id &&
            z.n === r.n &&
            z.on === r.on &&
            z.reverse === r.reverse &&
            z.link === r.link &&
            JSON.stringify(z.path) === JSON.stringify(r.path)
          )
        }),
      'Sơ đồ LED không khớp cấu hình.',
    )
    return expected
  }
  if (file.blades !== undefined) {
    check(Number.isInteger(file.blades) && file.blades >= 5 && file.blades <= 13, 'Số cánh không hợp lệ')
    t.blades = file.blades
  }
  if (file.frame !== undefined) {
    check(['square', 'round', 'photo'].includes(file.frame), 'Khung không hợp lệ')
    t.frame = file.frame
  }
  if (file.core !== undefined) {
    check(Number.isInteger(file.core) && file.core >= 8 && file.core <= 14, 'Trục không hợp lệ')
    t.core = file.core
  }
  const keys = new Set(sequence(t))
  check(keys.size > 0, 'Mẫu chưa có LED.')
  if (order !== undefined) {
    check(
      Array.isArray(order) && order.length === keys.size && order.every((k) => keys.delete(k)),
      'Thứ tự LED thiếu hoặc trùng địa chỉ.',
    )
    t.order = order
  }
  return t
}
export function writeTemplate(t: Template) {
  const raw = JSON.stringify(
    {
      format: 'luma.fan',
      version: 1,
      name: t.name,
      cable: t.cable,

      blades: t.blades,
      frame: t.frame,
      core: t.core,
      zones: t.zones,
      order: t.order ? sequence(t) : undefined,
    },
    null,
    2,
  )
  readTemplate(raw)
  return raw
}
export function downloadTemplate(t: Template) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([writeTemplate(t)], { type: 'application/json' }))
  a.download = 'Luma-' + t.name.replace(/[^\p{L}0-9_ -]/gu, '_').slice(0, 48) + '.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}
