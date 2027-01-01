import { defaultRate } from '../packages/device-sdk/src/manager'
import { Player } from '../services/runtime/src/player'
import { compile, capacities } from '../packages/device-sdk/src/compile'
import { DeviceManager } from '../services/runtime/src/deviceManager'
import { timeline } from '../packages/device-sdk/src/timeline'
import { makeLayer, type StudioConfig } from '../packages/device-sdk/src/studio'
import { fileURLToPath } from 'node:url'
import { setTimeout as sleep } from 'node:timers/promises'
const base = new URL('../services/runtime/', import.meta.url)
const points = capacities.flatMap((n, port) =>
  Array.from({ length: n }, (_, index) => ({
    port,
    index,
    x: index / n,
    y: port / 5,
    local: (index % 20) / 20,
    ink: -1,
    targets: (port === 2 && index >= 60) || port === 3 ? ['cables'] : [],
  })),
)
const seconds = Number(process.argv[2] ?? 60)
if (!Number.isFinite(seconds) || seconds < 1 || seconds > 600)
  throw Error('Expected seconds from 1 to 600')
for (const n of [1, 4]) {
  const scene: StudioConfig = {
    name: 'Bench',
    duration: 20,
    layers: [
      { ...makeLayer('meteor'), path: 'relay' as const },
      {
        ...makeLayer('static'),
        flow: true,
        gradient: [
          { at: 0.2, color: '#ff0088' },
          { at: 0.65, color: '#00aaee' },
        ],
        blend: 'screen' as const,
        opacity: 0.65,
      },
      { ...makeLayer('counter'), target: 'cables' },
      { ...makeLayer('shower'), path: 'relay' as const },
    ].slice(0, n),
  }
  const result = compile(points, scene)
  const samples: number[] = []
  const player = new Player(
    fileURLToPath(new URL('luma.node', base)),
    (rgb) => {
      if (rgb.length !== points.length) throw Error('Invalid frame')
      samples.push(performance.now())
    },
    fileURLToPath(new URL('dist/effectWorker.cjs', base)),
  )
  try {
    player.configure(result.points, result.layers, scene.duration, timeline(points, scene))
    player.activate()
    await sleep(1000)
    samples.length = 0
    const start = performance.now(),
      cpu = process.cpuUsage()
    await sleep(seconds * 1000)
    const elapsed = performance.now() - start,
      used = process.cpuUsage(cpu)
    const times = samples
      .slice(1)
      .map((v, i) => v - samples[i])
      .sort((a, b) => a - b)
    if (!times.length) throw Error('No frames')
    console.log(
      JSON.stringify({
        targetFps: defaultRate,
        rssMiB: +(process.memoryUsage().rss / 1048576).toFixed(1),
        leds: points.length,
        layers: n,
        seconds: elapsed / 1000,
        frames: samples.length,
        fps: +((1000 * samples.length) / elapsed).toFixed(2),
        p95Ms: +times[Math.floor(times.length * 0.95)].toFixed(2),
        lateIntervals: times.filter((t) => t > (1.5 * 1000) / defaultRate).length,
        cpuOneCorePercent: +((used.user + used.system) / (10 * elapsed)).toFixed(2),
      }),
    )
  } finally {
    player.close()
  }
}

// Repeat the same simulated ten seconds at different link capacities.
for (const bandwidth of [8, 16, 32, 64]) {
  const hub = new DeviceManager()
  hub.command({ op: 'manager', action: 'bandwidth', value: bandwidth }, 0)
  hub.command({ op: 'manager', action: 'standby' }, 0)
  hub.command({ op: 'manager', action: 'claim' }, 0)
  let frame = 0
  for (let ms = 0; ms < 10000; ms++) {
    if (ms >= (frame * 1000) / defaultRate) {
      frame++
      hub.offer(
        capacities.map((n) => Array<number>(n).fill(frame)),
        ms,
      )
    } else hub.advance(ms)
  }
  const { frames, replaced } = hub.status(10000)
  hub.command({ op: 'manager', action: 'plug', value: false }, 10000)
  hub.command({ op: 'manager', action: 'plug', value: true }, 10100)
  hub.command({ op: 'manager', action: 'vendor', value: true }, 10101)
  hub.command({ op: 'manager', action: 'claim' }, 10102)
  hub.advance(11000)
  const status = hub.status(11000)
  if (status.owner !== 'vendor' || status.received !== null)
    throw Error('Unexpected reclaim or stale frame')
  console.log(
    JSON.stringify({
      simulatedKiBps: bandwidth,
      deliveredFps: frames / 10,
      replaced,
      reconnectOwner: status.owner,
    }),
  )
  hub.close()
}
