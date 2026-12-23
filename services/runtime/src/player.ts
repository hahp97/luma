import path from 'node:path'
import { performance } from 'node:perf_hooks'
import { Worker } from 'node:worker_threads'
import type { Playback, Transport } from '../../../packages/device-sdk/src/studio'
import type { RenderReply, RenderRequest } from './effectWorker'

import { defaultRate, type Rate } from '../../../packages/device-sdk/src/manager'
const powerDuration = 2500
const effects: Record<Playback['event'], number> = {
  normal: 0,
  boot: 1,
  shutdown: 2,
  sleep: 3,
  wake: 4,
  off: 5,
}
import type { Program } from '../../../packages/device-sdk/src/timeline'
type EffectInput = { program?: Program; points: number[]; layers: number[] }
type Flight = { generation: number; playback: Playback }

export class Player {
  private frameInterval = 1000 / defaultRate
  setRate(rate: Rate) {
    if (this.frameInterval === 1000 / rate) return
    this.frameInterval = 1000 / rate
    this.frameTimes.length = 0
    if (this.playing) this.invalidate()
  }
  private worker: Worker | null = null
  private input: EffectInput | null = null
  private postedInput: EffectInput | null = null
  private flight: Flight | null = null
  private timer: NodeJS.Timeout | null = null
  private closed = false
  private dirty = false
  private generation = 0
  private elapsed = 0
  private powerElapsed = 0
  private lastTick = performance.now()
  private nextFrame = this.lastTick
  private readonly frameTimes: number[] = []

  private duration = 12
  private active = false
  private playing = false
  private event: Playback['event'] = 'normal'

  constructor(
    private readonly nativePath: string,
    private readonly onFrame: (rgb: number[], state: Playback) => void,
    private readonly workerPath = path.join(__dirname, 'effectWorker.cjs'),
  ) {}

  configure(points: number[], layers: number[], duration: number, program?: Program): void {
    this.advanceClock(performance.now())
    this.input = { points, layers, program }
    this.duration = duration
    this.elapsed = Math.min(this.elapsed, duration * 1000)
    this.invalidate()
  }

  activate(): void {
    if (this.active) return
    this.transport('play')
  }

  transport(action: Transport, time?: number): void {
    if (this.closed) return
    const now = performance.now()
    this.advanceClock(now)
    switch (action) {
      case 'play':
        this.active = true
        this.playing = true
        if (this.event === 'off') this.setEvent('normal')
        break
      case 'pause':
        if (!this.active) return
        this.playing = false
        break
      case 'stop':
        this.stop()
        return
      case 'seek':
        if (typeof time !== 'number' || !Number.isFinite(time)) return
        this.active = true
        this.playing = false
        this.elapsed = Math.max(0, Math.min(time, this.duration)) * 1000
        this.setEvent('normal')
        break
      case 'boot':
      case 'wake':
      case 'shutdown':
      case 'sleep':
        this.active = true
        this.playing = true
        if (action === 'boot' || action === 'wake') this.elapsed = 0
        this.setEvent(action)
        break
    }
    if (!this.playing) this.frameTimes.length = 0
    this.invalidate(now)
  }

  private get eventLength() {
    const program = this.input?.program
    return program?.rows.some((r) => r.l.track?.event === effects[this.event])
      ? program.duration * 1000
      : powerDuration
  }
  state(): Playback {
    const count = this.frameTimes.length
    const period = (this.frameTimes.at(-1) ?? 0) - (this.frameTimes[0] ?? 0)
    const progress =
      this.event === 'off'
        ? 1
        : this.event === 'sleep'
          ? (this.powerElapsed % this.eventLength) / this.eventLength
          : this.event === 'normal'
            ? 0
            : Math.min(this.powerElapsed / this.eventLength, 1)
    return {
      active: this.active,
      playing: this.playing,
      time: this.elapsed / 1000,
      event: this.event,
      progress,
      fps: this.playing && period >= 250 ? Math.round(((count - 1) * 1000) / period) : 0,
    }
  }

  close(): void {
    this.closed = true
    this.clearTimer()
    this.releaseWorker()
  }

  private setEvent(event: Playback['event']) {
    this.event = event
    this.powerElapsed = 0
  }

  private advanceClock(now: number) {
    const elapsed = now - this.lastTick
    this.lastTick = now
    if (!this.playing) return
    this.elapsed = (this.elapsed + elapsed) % (this.duration * 1000)
    if (this.event === 'normal') return

    this.powerElapsed += elapsed
    if (this.powerElapsed < this.eventLength || this.event === 'sleep') return

    if (this.event === 'shutdown') {
      this.setEvent('off')
      this.playing = false
      this.frameTimes.length = 0
    } else {
      this.setEvent('normal')
    }
  }

  private clearTimer() {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
  }

  private invalidate(now = performance.now()) {
    this.generation++
    this.dirty = this.active
    this.nextFrame = now
    this.clearTimer()
    this.pump()
  }

  private stop() {
    this.active = false
    this.playing = false
    this.elapsed = 0
    this.frameTimes.length = 0
    this.setEvent('normal')
    this.invalidate()
    this.onFrame([], this.state())
  }

  private releaseWorker() {
    const worker = this.worker
    this.worker = null
    this.flight = null
    this.postedInput = null
    if (worker) void worker.terminate()
  }

  private workerFailed(error: unknown) {
    this.releaseWorker()
    console.warn('Luma effect worker stopped', error)
    this.stop()
  }

  private createWorker() {
    const worker = new Worker(this.workerPath, {
      workerData: { nativePath: this.nativePath },
    })
    this.worker = worker
    worker.on('message', (reply: RenderReply) => {
      if (this.worker === worker) this.accept(reply)
    })
    worker.on('error', (error) => {
      if (this.worker === worker) this.workerFailed(error)
    })
    worker.on('exit', (code) => {
      if (this.worker === worker) this.workerFailed(new Error('Worker exited with code ' + code))
    })
    worker.unref()
    return worker
  }

  private pump() {
    if (this.closed || !this.active || !this.input || this.flight || (!this.dirty && !this.playing))
      return
    const now = performance.now()
    if (!this.dirty && now < this.nextFrame - 0.5) {
      this.timer = setTimeout(
        () => {
          this.timer = null
          this.pump()
        },
        Math.max(1, Math.round(this.nextFrame - now)),
      )
      return
    }

    this.advanceClock(now)
    const playback = this.state()
    // Keep the original cadence across a late Windows timer tick, without replaying overdue frames.
    this.nextFrame = Math.max(this.nextFrame + this.frameInterval, now + 1)
    this.dirty = false
    try {
      const worker = this.worker ?? this.createWorker()
      const send = (message: RenderRequest) => worker.postMessage(message)
      if (this.postedInput !== this.input) {
        send({ kind: 'configure', ...this.input })
        this.postedInput = this.input
      }
      this.flight = { generation: this.generation, playback }
      send({
        kind: 'render',
        seconds: playback.time,
        event: effects[playback.event],
        progress: playback.progress,
      })
    } catch (error) {
      this.workerFailed(error)
    }
  }

  private accept(reply: RenderReply) {
    const flight = this.flight
    this.flight = null
    if (!flight) return
    if (flight.generation !== this.generation) {
      this.pump()
      return
    }
    if ('error' in reply) {
      this.workerFailed(new Error(reply.error))
      return
    }
    if (flight.playback.playing) {
      const now = performance.now()
      this.frameTimes.push(now)
      while ((this.frameTimes[0] ?? now) < now - 1000) this.frameTimes.shift()
    }
    this.onFrame(reply.rgb, { ...flight.playback, fps: this.state().fps })
    if (!this.timer) this.pump()
  }
}
