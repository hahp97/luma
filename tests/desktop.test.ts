import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  cpuLoad,
  emptyMetrics,
  foreground,
  normalizeMetrics,
  processBaseName,
  normalizeDevices,
  parseNvidia,
  systemDevices,
  systemMetrics,
} from '../services/runtime/src/desktopSensors'

test('foreground identifiers use case-insensitive basenames and reject unexpected paths', () => {
  assert.equal(processBaseName('  Cyberpunk2077.EXE  '), 'cyberpunk2077')
  assert.equal(processBaseName('Example App'), 'example app')
  assert.equal(processBaseName('C:\\Games\\Example.exe'), '')
  assert.equal(processBaseName('Title\nGame.exe'), '')
})

test('CPU usage uses sample differences and unavailable sensors stay null', () => {
  assert.equal(cpuLoad({ idle: 230, total: 300 }, { idle: 280, total: 400 }), 50)
  assert.equal(cpuLoad({ idle: 230, total: 300 }, { idle: 230, total: 300 }), null)
  assert.deepEqual(normalizeMetrics(null, null), emptyMetrics)
  assert.deepEqual(normalizeMetrics({ gpu: 105, cpuTemp: 53.36, gpuTemp: 500 }, 73), {
    cpu: 73,
    gpu: 100,
    cpuTemp: 53.4,
    gpuTemp: null,
    cpuMHz: null,
    gpuMHz: null,
  })
})

test('smoke uses synthetic foreground, metrics and devices', async () => {
  process.argv.push('--smoke')
  try {
    assert.equal(await foreground(), '')
    assert.deepEqual(await systemMetrics(), emptyMetrics)
    assert.deepEqual(await systemDevices(), normalizeDevices(null))
  } finally {
    process.argv.pop()
  }
})

test('clock and GPU samples reject unavailable fields and select one graphics adapter', () => {
  assert.deepEqual(parseNvidia('23, 44.16, 1889.9\r\n76, 74, 1800'), {
    gpu: 23,
    gpuTemp: 44.2,
    gpuMHz: 1890,
  })
  assert.deepEqual(parseNvidia('N/A, [Not Supported], 0'), { gpu: null, gpuTemp: null, gpuMHz: null })
  assert.deepEqual(parseNvidia(''), { gpu: null, gpuTemp: null, gpuMHz: null })
  assert.equal(normalizeMetrics({ cpuMHz: 4275.6 }, 20).cpuMHz, 4276)
  assert.deepEqual(normalizeMetrics({ cpuMHz: -2, gpuMHz: 32768 }, null), emptyMetrics)
})

test('device names require an exact active USB profile and expose no serial numbers', () => {
  assert.deepEqual(
    normalizeDevices({
      cpu: '   Intel CPU ',
      gpu: 'NVIDIA GPU',
      ids: ['usb\\vid_1a86&pid_8042&rev_3000', 'USB\\VID_87AD&PID_70DB'],
    }),
    { cpu: 'Intel CPU', gpu: 'NVIDIA GPU', led: 'Jungle Leopard 8042', lcd: 'Wonder Vision' },
  )
  assert.deepEqual(
    normalizeDevices({
      ids: ['USB\\VID_1A86&PID_8042&REV_3001', 'USB\\VID_87AD&PID_70DB0'],
    }),
    { cpu: '', gpu: '', led: '', lcd: '' },
  )
})
