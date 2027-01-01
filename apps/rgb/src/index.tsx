/** @jsxImportSource ../../hub/src/locale */
import { useState } from 'react'
import { hex, send, type PanelProps } from '../../../packages/ui/src'
export default function RGB({ s }: PanelProps) {
  const [port, pick] = useState(0),
    [color, paint] = useState('#ff5969')
  const value = parseInt(color.slice(1), 16)
  return (
    <>
      <div className="tabs">
        {s.frame.map((row, p) => (
          <button key={p} className={p === port ? 'active' : ''} onClick={() => pick(p)}>
            Cổng {p + 1} · {row.length}
          </button>
        ))}
      </div>
      <section>
        <div className="row">
          <h3>Tô từng bóng</h3>
          <label className="row">
            <input type="color" value={color} onChange={(e) => paint(e.target.value)} />
            {color}
          </label>
          <button onClick={() => send({ op: 'fill', port, color: value })}>Tô cả cổng</button>
        </div>
        <div className="pixels">
          {s.frame[port].map((c, index) => (
            <button
              title={'LED ' + (index + 1)}
              key={index}
              style={{
                background: hex(c),
                color:
                  (c >> 16) * 299 + ((c >> 8) & 255) * 587 + (c & 255) * 114 > 120000 ? '#111' : 'white',
              }}
              onClick={() => send({ op: 'pixel', port, index, color: value })}
            >
              {index + 1}
            </button>
          ))}
        </div>
        <label className="row">
          Độ sáng{' '}
          <input
            type="range"
            value={s.brightness}
            onChange={(e) => send({ op: 'brightness', value: e.target.valueAsNumber })}
          />
          {s.brightness}%
        </label>
      </section>
    </>
  )
}
