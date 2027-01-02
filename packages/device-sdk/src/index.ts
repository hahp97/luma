import type { ManagerCommand, ManagerState } from './manager'
import type { StudioConfig, StudioState, Transport, LightPoint } from './studio'
export const modules = ['designer', 'hub', 'rgb', 'display', 'monitor', 'fan', 'studio'] as const
export type AppId = (typeof modules)[number]
export const titles: Record<AppId, string> = {
  designer: 'Designer',
  hub: 'Hub',
  rgb: 'RGB',
  display: 'LCD Studio',
  monitor: 'Monitor',
  fan: 'Fan',
  studio: 'Studio',
}
export const modes = ['independent', 'shared', 'first'] as const
export type Mode = (typeof modes)[number]
export type Command =
  | ManagerCommand
  | { op: 'studio'; value: StudioConfig }
  | { op: 'layout'; value: LightPoint[] }
  | { op: 'transport'; action: Transport; time?: number }
  | { op: 'preview'; probe?: boolean; value: number[][] | null }
  | { op: 'pixel'; port: number; index: number; color: number }
  | { op: 'fill'; port: number; color: number }
  | { op: 'brightness'; value: number; fromEffects?: boolean }
  | { op: 'speed'; port: number; value: number }
  | { op: 'mode'; value: Mode }
  | { op: 'caption'; value: string }
  | { op: 'animate'; value: boolean }
export type Output = 'led' | 'lcd'
export type OutputState = { active: boolean; ready: boolean; frames: number; error: string }
export type OutputOptions = { level: number; source: number; rate: number; custom?: number[] }
export type CpuReaderState =
  'ready' | 'missing' | 'unsupported' | 'setup' | 'denied' | 'offline' | 'unavailable'
export interface Snapshot {
  ledStart?: number
  devices?: { cpu: string; gpu: string; led: string; lcd: string }
  metrics?: {
    cpu: number | null
    gpu: number | null
    cpuTemp: number | null
    cpuSource?: string
    cpuReader?: CpuReaderState
    gpuTemp: number | null
    cpuMHz?: number | null
    gpuMHz?: number | null
  }
  outputs?: Record<Output, OutputState>
  kind: 'virtual'
  studio?: StudioState
  sourceRate?: number
  second?: ManagerState
  manager?: ManagerState
  revision: number
  frame: number[][]
  brightness: number
  caption: string
  mode: Mode
  duties: (number | null)[]
  animate: boolean
}
export interface DeviceDriver {
  read(): Snapshot
  run(input: unknown): void
  tick(): boolean
}
export interface Bridge {
  pawnInfo(): Promise<void>
  foreground(): Promise<string>
  output(id: Output, action: 'start' | 'stop' | 'configure', options?: OutputOptions): Promise<void>
  screen(data: Uint8Array): Promise<boolean>
  preflight(): Promise<{ name: string; ok: boolean }[]>
  recording(id: number): Promise<import('./recording').Recording | null>
  sample(id: number): Promise<Uint32Array>
  read(): Promise<Snapshot>
  send(command: Command): Promise<void>
  open(app: AppId): Promise<void>
  onNavigate(fn: (id: AppId) => void): () => void
  subscribe(fn: (s: Snapshot) => void): () => void
}
declare global {
  interface Window {
    luma: Bridge
  }
}
