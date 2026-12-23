import { parentPort, workerData } from 'node:worker_threads'

import { controls, type Program } from '../../../packages/device-sdk/src/timeline'
let program: Program
const { renderTimed } = require(workerData.nativePath)
export type RenderRequest =
  | { kind: 'configure'; program?: Program; points: number[]; layers: number[] }
  | { kind: 'render'; seconds: number; event: number; progress: number }

export type RenderReply = { rgb: number[] } | { error: string }

const port = parentPort
if (!port) throw new Error('The effect engine requires a worker thread')
const { renderScene } = require(workerData.nativePath) as {
  renderScene: (
    points: number[],
    layers: number[],
    seconds: number,
    event: number,
    progress: number,
  ) => number[]
}
if (typeof renderScene !== 'function') throw new Error('The native module is missing renderScene')

let points: number[] = []
let layers: number[] = []
port.on('message', (request: RenderRequest) => {
  if (request.kind === 'configure') {
    program = request.program
    points = request.points
    layers = request.layers
    return
  }
  try {
    const { seconds, event, progress } = request
    const reply: RenderReply = {
      rgb: program
        ? renderTimed(
            points,
            layers,
            seconds,
            event !== 5 && program.rows.some((r) => r.l.track?.event === event) ? 0 : event,
            progress,
            controls(program, seconds, event, progress),
          )
        : renderScene(points, layers, seconds, event, progress),
    }
    port.postMessage(reply)
  } catch (error) {
    const reply: RenderReply = { error: error instanceof Error ? error.message : String(error) }
    port.postMessage(reply)
  }
})
