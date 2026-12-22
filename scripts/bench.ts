import { defaultRate } from '../packages/device-sdk/src/manager'
import { Player } from '../services/runtime/src/player'
import { compile, capacities } from '../packages/device-sdk/src/compile'
import { makeLayer } from '../packages/device-sdk/src/studio'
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
    targets: [],
  })),
)
const seconds = Number(process.argv[2] ?? 60)
if (!Number.isFinite(seconds) || seconds < 1 || seconds > 600)
  throw Error('Expected seconds from 1 to 600')
for (const n of [1, 4]) {
  const result = compile(points, {
    name: 'Bench',
    duration: 20,
    layers: [makeLayer('wave'), makeLayer('aurora'), makeLayer('chase'), makeLayer('meteor')].slice(
      0,
      n,
    ),
  })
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
    player.configure(result.points, result.layers, 20)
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
