import { useEffect, useState } from 'react'
import type { Snapshot, Command } from '../../device-sdk/src/index'
export type PanelProps = { s: Snapshot }
export const hex = (c: number) => '#' + c.toString(16).padStart(6, '0')
export const send = (c: Command) => window.luma.send(c)
export function useDevice() {
  const [state, set] = useState<Snapshot>()
  useEffect(() => {
    let alive = true
    const apply = (s: Snapshot) => {
      if (alive) set((old) => (old && old.revision > s.revision ? old : s))
    }
    const stop = window.luma.subscribe(apply)
    window.luma.read().then(apply)
    return () => {
      alive = false
      stop()
    }
  }, [])
  return state
}
export function Strip({ row }: { row: number[] }) {
  return (
    <div className="strip">
      {row.map((c, i) => (
        <i key={i} style={{ background: hex(c) }} />
      ))}
    </div>
  )
}
export function DisplayPreview({ s }: PanelProps) {
  return (
    <div className="screen">
      <strong style={{ color: hex(s.frame[0][0]) }}>{s.caption}</strong>
    </div>
  )
}
