import { open } from 'node:fs/promises'
import path from 'node:path'

const capacity = 1024 * 1024
const end = capacity - 4
type Sample = { sensorname?: unknown; value?: unknown }
type Feed = {
  systemTime: unknown
  pid: unknown
  cpuLayout?: { temperature_list?: Sample[]; currentRefreshRate_list?: Sample[] }
}
function reading(v: unknown, limit: number) {
  const n = typeof v === 'string' && /^\d+(?:\.\d+)?$/.test(v) ? Number(v) : v
  return typeof n === 'number' && n > 0 && n <= limit ? n : null
}

export function parseLeopard(
  data: Buffer,
  before: number,
  after: number,
  producer: number,
  now: number,
) {
  if (
    !Number.isInteger(producer) ||
    producer <= 0 ||
    before !== after ||
    before & 1 ||
    data.length < 5 ||
    data.length > end
  )
    return null
  const length = data.readUInt32LE()
  if (length !== data.length - 4) return null
  let feed: Feed
  try {
    feed = JSON.parse(data.toString('utf8', 4))
  } catch {
    return null
  }
  if (
    !feed ||
    Number(feed.pid) !== producer ||
    typeof feed.systemTime !== 'string' ||
    !/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(feed.systemTime)
  )
    return null
  // SystemInfos uses the local Windows wall clock. The file mtime may stay fixed for its entire lifetime.
  const age = now - Date.parse(feed.systemTime.replace(' ', 'T'))
  if (!Number.isFinite(age) || age < -2000 || age >= 15000) return null
  const temps = feed.cpuLayout?.temperature_list
  if (!Array.isArray(temps)) return null
  let cpuTemp: number | null = null
  for (const row of temps) {
    const name = row?.sensorname
    if (
      typeof name !== 'string' ||
      !/^CPU \[#0\]:.*:\s*CPU (?:Package|\(Tctl\/Tdie\)|Die \(average\))$/i.test(name)
    )
      continue
    const value = reading(row.value, 125)
    if (value === null) continue
    cpuTemp = value
    if (/:\s*DTS\s*:/i.test(name)) break
  }
  if (cpuTemp === null) return null
  const clocks = feed.cpuLayout?.currentRefreshRate_list
  let sum = 0,
    count = 0
  if (Array.isArray(clocks))
    for (const row of clocks) {
      const name = row?.sensorname
      if (typeof name !== 'string' || !/^CPU \[#0\]:.*:\s*(?:P-|E-)?Core #?\d+ Clock$/i.test(name))
        continue
      const mhz = reading(row.value, 12000)
      if (mhz !== null) {
        sum += mhz
        count++
      }
    }
  return { cpuTemp, cpuMHz: count ? Math.round(sum / count) : null }
}

// SystemInfos publishes an even sequence after a complete write. Ignore an in-flight sample.
// Never open the vendor executable, hardware handles or other files in the Temp folder.
export async function readLeopard(pid: unknown) {
  if (typeof pid !== 'number' || pid <= 0 || !process.env.LOCALAPPDATA) return null
  const file = await open(
    path.join(process.env.LOCALAPPDATA, 'Temp', 'Jungle_Leopard_Display.bin'),
    'r',
  ).catch(() => null)
  if (!file) return null
  try {
    const stat = await file.stat()
    if (!stat.isFile() || stat.size !== capacity) return null
    const word = Buffer.alloc(4)
    const readWord = async (position: number) => {
      if ((await file.read(word, 0, 4, position)).bytesRead !== 4) throw Error('Short sensor sample')
      return word.readUInt32LE()
    }
    const before = await readWord(end)
    if (before & 1) return null
    const size = 4 + (await readWord(0))
    if (size <= 4 || size > end) return null
    const data = Buffer.alloc(size)
    if ((await file.read(data, 0, size, 0)).bytesRead !== size) return null
    return parseLeopard(data, before, await readWord(end), pid, Date.now())
  } catch {
    return null
  } finally {
    await file.close().catch(() => {})
  }
}
