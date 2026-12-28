export type ColorStop = { at: number; color: string }
export type Palette = { colorA: string; colorB: string; gradient?: ColorStop[] }
export function parseGradient(input: ColorStop[]) {
  if (!Array.isArray(input) || input.length > 10) throw Error('Invalid gradient')
  let previous = 0
  return input.map(({ at, color }) => {
    if (
      !Number.isFinite(at) ||
      at <= previous ||
      at >= 1 ||
      typeof color !== 'string' ||
      !/^#[a-f0-9]{6}$/i.test(color)
    )
      throw Error('Invalid color stop')
    previous = at
    return { at, color }
  })
}
export const rgb = (v: string) => parseInt(v.slice(1), 16)
export function mixRgb(x: number, y: number, k: number) {
  let result = 0
  for (const s of [0, 8, 16])
    result |= Math.round(((x >> s) & 255) * (1 - k) + ((y >> s) & 255) * k) << s
  return result
}
export function sampleColor(p: Palette, position: number) {
  if (!p.gradient) return rgb(p.colorA)
  let left = 0,
    col = p.colorA
  for (const stop of p.gradient) {
    if (position <= stop.at)
      return mixRgb(rgb(col), rgb(stop.color), (position - left) / (stop.at - left))
    left = stop.at
    col = stop.color
  }
  return mixRgb(rgb(col), rgb(p.colorB), (position - left) / (1 - left))
}
export const stopsOf = (p: Palette) => [
  { at: 0, color: p.colorA },
  ...(p.gradient ?? []),
  { at: 1, color: p.colorB },
]
export const paint = (p: Palette) =>
  'linear-gradient(90deg,' +
  stopsOf(p)
    .map((s) => s.color + ' ' + s.at * 100 + '%')
    .join(',') +
  ')'
