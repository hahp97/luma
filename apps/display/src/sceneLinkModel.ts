export const linkKey = 'luma.lcd.scenes.1'
export type Links = Map<string, string>
const limit = 128
function name(raw: unknown, max: number) {
  if (typeof raw !== 'string' || !raw.trim() || raw.length > max) throw Error('Invalid link')
  return raw.trim()
}
// Scene titles are the portable identity available on StudioConfig. Store pairs
// rather than a plain object so user names cannot collide with object keys.
export function decodeLinks(raw: string | null): Links {
  if (raw === null) return new Map()
  if (raw.length > 150000) throw Error('Oversized link library')
  const rows: unknown = JSON.parse(raw)
  if (!Array.isArray(rows) || rows.length > limit) throw Error('Invalid link library')
  const links: Links = new Map()
  for (const row of rows) {
    if (!Array.isArray(row) || row.length !== 2) throw Error('Invalid link')
    const scene = name(row[0], 128)
    if (links.has(scene)) throw Error('Duplicate scene')
    links.set(scene, name(row[1], 36))
  }
  return links
}
export function editLink(links: Links, scene: string, profile: string | null): Links {
  const copy = new Map(links)
  const title = name(scene, 128)
  if (profile === null) copy.delete(title)
  else copy.set(title, name(profile, 36))
  if (copy.size > limit) throw Error('Link limit')
  return copy
}

export type Cue = { scene: string; profile: string; playing: boolean }
export function shouldApply(last: Cue | null, next: Cue) {
  return (
    !!next.scene &&
    !!next.profile &&
    (!last ||
      last.scene !== next.scene ||
      last.profile !== next.profile ||
      (!last.playing && next.playing))
  )
}
