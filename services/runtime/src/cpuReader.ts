import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import path from 'node:path'
import type { CpuReaderState } from '../../../packages/device-sdk/src'

export type CpuReading =
  { state: 'ready'; temperature: number } | { state: Exclude<CpuReaderState, 'ready'> }
const offline: CpuReading = { state: 'offline' }
export function parsePackage(line: string, now = Date.now()): CpuReading {
  const match = /^1\|(\d{13})\|([a-z]+|[0-9]{1,3})$/.exec(line)
  if (!match || match[0] !== line) return offline
  const age = now - Number(match[1])
  if (age < -2000 || age >= 15000) return offline
  const state = match[2]
  switch (state) {
    case 'unsupported':
    case 'missing':
    case 'setup':
    case 'denied':
    case 'unavailable':
    case 'offline':
      return { state }
  }
  const temperature = Number(state)
  return temperature > 0 && temperature <= 125 ? { state: 'ready', temperature } : offline
}

// Only this process can request samples. Renderer and USB code receive snapshots.
export class PackageReader {
  private child?: ChildProcessWithoutNullStreams
  private pending?: { resolve: (result: CpuReading) => void; timer: NodeJS.Timeout }
  private lastFailure: CpuReading = offline
  private retryAt = 0
  private buffer = ''
  constructor(
    private readonly launch = () =>
      spawn(path.resolve(__dirname, '../sensor/LumaCpu.exe'), ['--stream'], {
        windowsHide: true,
        stdio: 'pipe',
      }),
  ) {}
  private start() {
    const child = this.launch()
    this.child = child
    const fail = () => {
      if (this.child === child) this.finish(offline)
    }
    child.on('error', fail)
    child.on('close', fail)
    child.stdin.on('error', fail)
    child.stderr.resume()
    child.stdout.setEncoding('ascii')
    child.stdout.on('data', (chunk: string) => {
      if (this.child !== child) return
      this.buffer += chunk
      if (!this.pending || this.buffer.length > 64) {
        fail()
        return
      }
      if (!this.buffer.includes('\n')) return
      const line = this.buffer.replace(/\r?\n$/, '')
      this.buffer = ''
      this.finish(parsePackage(line))
    })
    return child
  }
  private finish(value: CpuReading) {
    const done = this.pending
    this.pending = undefined
    if (done) clearTimeout(done.timer)
    if (value.state !== 'ready') {
      this.lastFailure = value
      this.retryAt = Date.now() + (value.state === 'unsupported' ? 300000 : 15000)
      this.disconnect()
    }
    done?.resolve(value)
  }
  private disconnect() {
    const child = this.child
    this.child = undefined
    this.buffer = ''
    if (child) {
      child.stdin.destroy()
      if (child.exitCode === null) child.kill()
    }
  }
  stop() {
    this.finish(offline)
    this.retryAt = 0
  }
  sample(): Promise<CpuReading> {
    if (this.pending) return Promise.resolve(offline)
    if (Date.now() < this.retryAt) return Promise.resolve(this.lastFailure)
    return new Promise((resolve) => {
      const timer = setTimeout(() => this.finish(offline), 4000)
      this.pending = { resolve, timer }
      try {
        const child = this.child ?? this.start()
        child.stdin.write('sample\n')
      } catch {
        this.finish(offline)
      }
    })
  }
}
