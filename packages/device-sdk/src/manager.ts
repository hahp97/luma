export const rates = [12, 18, 24, 30, 42, 60] as const
export type Rate = (typeof rates)[number]
export const defaultRate: Rate = 24
export type LinkMode = 'simulation' | 'standby' | 'exclusive'
export type Owner = 'vendor' | 'luma' | 'none'
export type Failure = 'timeout' | 'corrupt' | 'crash'
export type ManagerCommand = { hub?: number } & (
  | { op: 'manager'; action: 'delay' | 'bandwidth'; value: number }
  | { op: 'manager'; action: 'standby' | 'claim' | 'release' | 'reset' | 'clear' }
  | { op: 'manager'; action: 'vendor' | 'plug'; value: boolean }
  | { op: 'manager'; action: 'rate'; value: Rate }
  | { op: 'manager'; action: 'fail'; value: Failure }
)
export type Trace = {
  id: number
  time: number
  kind: 'state' | 'layout' | 'rgb' | 'warning' | 'error'
  text: string
  bytes?: number
  sample?: string
}
export interface ManagerState {
  delay: number
  bandwidth: number
  mode: LinkMode
  owner: Owner
  online: boolean
  rate: Rate
  waiting: boolean
  fps: number
  bytes: number
  frames: number
  replaced: number
  errors: number
  lastIssue: string
  logs: Trace[]
  received: number[][] | null
}
