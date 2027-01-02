import { test } from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { PassThrough } from 'node:stream'
import type { ChildProcessWithoutNullStreams } from 'node:child_process'
import { parsePackage, PackageReader } from '../services/runtime/src/cpuReader'
import { applyPackage, emptyMetrics } from '../services/runtime/src/desktopSensors'

const now = 1798893900657
test('CPU pipe accepts one fresh, versioned package value and rejects outliers, stale or malformed input', () => {
  assert.deepEqual(parsePackage('1|' + now + '|42', now), { state: 'ready', temperature: 42 })
  for (const value of ['0', '-1', 'NaN', '999', '126', '40.5', '52|other', '59\n', '0x41', 'temp', '']) {
    assert.deepEqual(parsePackage('1|' + now + '|' + value, now), { state: 'offline' })
  }
  for (const diff of [-2100, 15000, 60000])
    assert.equal(parsePackage('1|' + now + '|58', now + diff).state, 'offline')
  assert.equal(parsePackage('2|' + now + '|58', now).state, 'offline')
  for (const code of ['missing', 'unavailable', 'denied', 'unsupported', 'setup', 'offline'])
    assert.equal(parsePackage('1|' + now + '|' + code, now).state, code)
})

test('Standalone source takes priority over existing providers and retains unrelated GPU and clock readings', () => {
  const old = { ...emptyMetrics, cpuTemp: 78, cpuSource: 'TRCC', gpuTemp: 30, cpuMHz: 4300 }
  assert.deepEqual(applyPackage(old, { state: 'ready', temperature: 39 }), {
    ...old,
    cpuReader: 'ready',
    cpuTemp: 39,
    cpuSource: 'Luma · Intel CPU Package',
  })
  assert.deepEqual(applyPackage(old, { state: 'missing' }), { ...old, cpuReader: 'missing' })
  assert.equal(applyPackage(emptyMetrics, { state: 'offline' }).cpuTemp, null)
})

function fakeChild() {
  const child = Object.assign(new EventEmitter(), {
    stdin: new PassThrough(),
    stdout: new PassThrough(),
    stderr: new PassThrough(),
    exitCode: null,
    killed: false,
    kill() {
      this.killed = true
    },
  })
  return child
}
test('Package process supports partial replies, one in-flight request and recovery after suspend', async () => {
  const processes: ReturnType<typeof fakeChild>[] = []
  const reader = new PackageReader(() => {
    const child = fakeChild()
    processes.push(child)
    return child as unknown as ChildProcessWithoutNullStreams
  })
  const first = reader.sample()
  assert.equal(processes[0].stdin.read().toString(), 'sample\n')
  assert.equal((await reader.sample()).state, 'offline')
  processes[0].stdout.write('1|' + Date.now() + '|4')
  processes[0].stdout.write('2\r\n')
  assert.deepEqual(await first, { state: 'ready', temperature: 42 })
  const next = reader.sample()
  reader.stop()
  assert.equal((await next).state, 'offline')
  assert.ok(processes[0].killed)
  const resumed = reader.sample()
  processes[0].stdout.write('1|' + Date.now() + '|37\n')
  processes[1].stdout.write('1|' + Date.now() + '|missing\n')
  assert.equal((await resumed).state, 'missing')
  assert.equal((await reader.sample()).state, 'missing')
  assert.equal(processes.length, 2)
  reader.stop()
})
test('Failed or oversized readers are released without flooding restarts', async () => {
  for (const cause of ['oversized', 'closed', 'spawn']) {
    const child = fakeChild()
    let attempts = 0
    const reader = new PackageReader(() => {
      attempts++
      if (cause === 'spawn') throw Error('missing')
      return child as unknown as ChildProcessWithoutNullStreams
    })
    const result = reader.sample()
    if (cause === 'closed') child.emit('close')
    if (cause === 'oversized') child.stdout.write('x'.repeat(80))
    assert.equal((await result).state, 'offline')
    await reader.sample()
    assert.equal(attempts, 1)
    reader.stop()
  }
})
