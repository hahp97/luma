import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseLeopard } from '../services/runtime/src/leopardSensors'
import { mergeSensors, emptyMetrics } from '../services/runtime/src/desktopSensors'

const now = new Date(2027, 0, 2, 18, 5, 54).valueOf()
function packet(temp: unknown = 41) {
  const sensor = (label: string, value: unknown) => ({ sensorname: 'CPU [#0]: Intel : ' + label, value })
  const bytes = Buffer.from(
    JSON.stringify({
      pid: 1234,
      systemTime: '2027-01-02 18:05:54',
      cpuLayout: {
        temperature_list: [
          sensor('DTS : Distance to TjMAX', 80),
          sensor('Enhanced : CPU Package', '43.00'),
          sensor('DTS : CPU Package', temp),
        ],
        currentRefreshRate_list: [
          sensor('P-core Clocks', 4500),
          sensor('P-core 0 Clock', 2000),
          sensor('E-core 6 Clock', '3000.00'),
          sensor('Bus Clock', 100),
        ],
      },
    }),
  )
  const data = Buffer.alloc(bytes.length + 4)
  data.writeUInt32LE(bytes.length)
  bytes.copy(data, 4)
  return data
}

test('SystemInfos reads package DTS and individual P/E core clocks only', () => {
  assert.deepEqual(parseLeopard(packet(), 12, 12, 1234, now), { cpuTemp: 41, cpuMHz: 2500 })
  assert.equal(parseLeopard(packet(400), 12, 12, 1234, now)?.cpuTemp, 43)
})

test('SystemInfos rejects stale, torn, malformed or orphaned readings', () => {
  const b = packet()
  for (const [before, after, pid, offset] of [
    [8, 10, 1234, 0],
    [9, 9, 1234, 0],
    [8, 8, 99, 0],
    [8, 8, 1234, 15000],
    [8, 8, 1234, -3000],
  ])
    assert.equal(parseLeopard(b, before, after, pid, now + offset), null)
  assert.equal(parseLeopard(b.subarray(0, 10), 12, 12, 1234, now), null)
  b.fill(0, 5)
  assert.equal(parseLeopard(b, 12, 12, 1234, now), null)
})

test('temperature falls back to live sources or a dash as the vendor apps exit', () => {
  const trcc = { cpuTemp: 45, cpuMHz: 1900, cpuSource: 'TRCC' }
  const feed = parseLeopard(packet(), 2, 2, 1234, now)
  assert.equal(mergeSensors(trcc, null, feed).cpuSource, 'Jungle Leopard')
  assert.equal(mergeSensors({}, null, feed).cpuTemp, 41)
  assert.equal(mergeSensors(trcc, null, null).cpuSource, 'TRCC')
  assert.equal(
    mergeSensors({ cpuTemp: 40, cpuSource: 'LibreHardwareMonitor' }, null, null).cpuSource,
    'LibreHardwareMonitor',
  )
  assert.deepEqual(mergeSensors(null, null, null), emptyMetrics)
})
