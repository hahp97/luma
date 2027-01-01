export type Scenario = 'verified' | 'unknown' | 'ambiguous' | 'vendor' | 'unlocked'
export type Stage =
  'idle' | 'identified' | 'claimed' | 'static' | '12' | '18' | '24' | 'blocked' | 'lost' | 'stopped'
export type Drill = { scenario: Scenario; stage: Stage }
export type Action = Scenario | 'next' | 'stop' | 'loss' | 'reset'
export const initialDrill: Drill = { scenario: 'verified', stage: 'idle' }

// No transport. Each streaming step models one second of changed RGB frames,
// with no automatic retries or layout writes.
export function output(stage: Stage) {
  const fps = stage === '12' || stage === '18' || stage === '24' ? Number(stage) : 0
  const frames = stage === 'static' ? 1 : fps
  return { fps, frames, bytes: frames * 849, held: stage === 'claimed' || frames > 0 }
}

export function rehearse(state: Drill, action: Action): Drill {
  const { scenario, stage } = state
  const at = (stage: Stage): Drill => ({ scenario, stage })
  if (action === 'reset') return at('idle')
  if (action === 'stop') return output(stage).held || stage === 'identified' ? at('stopped') : state
  if (action === 'loss') return output(stage).held ? at('lost') : state
  if (action !== 'next') return stage === 'idle' ? { scenario: action, stage } : state
  if (stage === 'idle')
    return at(['verified', 'vendor', 'unlocked'].includes(scenario) ? 'identified' : 'blocked')
  if (stage === 'identified') return at(scenario === 'verified' ? 'claimed' : 'blocked')
  switch (stage) {
    case 'claimed':
      return at('static')
    case 'static':
      return at('12')
    case '12':
      return at('18')
    case '18':
      return at('24')
    default:
      return state
  }
}
