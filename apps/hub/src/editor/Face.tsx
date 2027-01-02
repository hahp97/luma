/** @jsxImportSource ../locale */
import { useMemo } from 'react'
import { dots, label, type Dot, type Template } from './model'
export type FaceProps = {
  template: Template
  led: boolean
  color: (dot: Dot) => string
  side?: boolean
  back?: boolean
  active?: string
  onDot?: (d: Dot) => void
  small?: boolean
}
export function Face({ template, led, color, side = false, back, active, onDot, small }: FaceProps) {
  const points = useMemo(() => dots(template), [template])
  const shared = new Map<number, string>()
  for (const d of points) if (!d.z.link) shared.set(d.address, color(d))

  if (template.cable) {
    const { lanes, leds } = template.cable
    const y = points[0].y - 3
    return (
      <div className="rotor cable">
        <svg className="lightmap" viewBox="0 0 100 100">
          {points
            .filter((d) => !d.i)
            .map((d) => (
              <polyline
                key={d.z.id}
                points={d.z.path!.map((p) => p.x + ',' + p.y).join(' ')}
                fill="none"
                stroke="#282936"
                strokeWidth="4.25"
              />
            ))}
          {points.map((d, i) => {
            const c = shared.get(d.address)!
            const a = d.i ? points[i - 1] : d,
              b = d.i < leds - 1 ? points[i + 1] : d
            return (
              <g
                key={d.z.id + d.key}
                data-led={d.address}
                onPointerDown={
                  onDot
                    ? (e) => {
                        e.stopPropagation()
                        onDot(d)
                      }
                    : undefined
                }
                style={{ cursor: onDot ? 'pointer' : undefined }}
              >
                {led ? (
                  <>
                    <circle cx={d.x} cy={d.y} r={Math.min(1.85, 41 / leds)} fill={c} />
                    {!small && leds <= 32 && (
                      <text
                        x={d.x}
                        y={d.y + 0.6}
                        fontSize="1.7"
                        textAnchor="middle"
                        fill="white"
                        stroke="#10111a"
                        strokeWidth=".55"
                        paintOrder="stroke"
                      >
                        {d.address + 1}
                      </text>
                    )}
                  </>
                ) : (
                  <path
                    d={
                      'M' +
                      (a.x + d.x) / 2 +
                      ' ' +
                      (a.y + d.y) / 2 +
                      ' L' +
                      d.x +
                      ' ' +
                      d.y +
                      ' ' +
                      (b.x + d.x) / 2 +
                      ' ' +
                      (b.y + d.y) / 2
                    }
                    stroke={c}
                    fill="none"
                    strokeWidth="2.65"
                    strokeLinecap="round"
                    style={small ? undefined : { filter: 'drop-shadow(0 0 .8px ' + c + ')' }}
                  />
                )}
              </g>
            )
          })}
          {[points[0].x - 6, points[leds - 1].x + 1].map((x) => (
            <g key={x}>
              <rect
                x={x}
                y={y}
                width="5"
                height={lanes * 4.5 + 1.5}
                rx="1"
                fill="#171821"
                stroke="#484954"
                strokeWidth=".3"
              />
              <rect x={x + 2} y={y + 1} width="1" height={lanes * 4.5 - 0.5} fill="#373846" />
            </g>
          ))}
        </svg>
      </div>
    )
  }
  const edge = points.filter((d) => d.z.kind === 'mirror' && d.z.side === 1)
  const showSide = !small && !side && !back && !led && !!onDot
  const spots = points.filter((d) => d.i === 0 && d.z.on)
  const markers = [
    spots.find((d) => d.z.kind === 'hub' || d.z.kind === 'outer' || d.z.kind === 'under'),
    spots.find((d) => d.z.kind === 'mirror'),
    spots.find((d) => d.z.kind === 'rail'),
  ]
  return (
    <div
      className={
        'rotor ' +
        (led ? 'points ' : 'solid ') +
        (small ? 'mini ' : '') +
        (side ? 'side ' : '') +
        (back ? 'back ' : '')
      }
    >
      {!led && !side && template.frame === 'photo' && <div className="housing" />}
      {showSide && edge.length > 0 && (
        <div className="infinity" style={{ color: color(edge[0]) }}>
          {[0, 1, 2, 3, 4].map((i) => (
            <span
              key={i}
              style={{
                inset: i * 2 + 3 + '% ' + (i * 8 + 5) + '%',
                opacity: 1 - i * 0.17,
                color: color(edge[i % edge.length]),
              }}
            />
          ))}
        </div>
      )}
      <svg className="lightmap" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
        {!led && !side && template.frame !== 'photo' && (
          <g className="fan-shell" pointerEvents="none">
            <rect
              x="1"
              y="1"
              width="98"
              height="98"
              rx={template.frame === 'round' ? 48 : 11}
              fill="#171924"
              stroke="#404456"
              strokeWidth=".55"
            />
            {template.frame !== 'round' &&
              [8, 92].flatMap((x) =>
                [8, 92].map((y) => (
                  <circle
                    key={x + '-' + y}
                    cx={x}
                    cy={y}
                    r="3"
                    fill="#070912"
                    stroke="#454858"
                    strokeWidth=".4"
                  />
                )),
              )}
            <circle cx="50" cy="50" r="44" fill="#090b14" stroke="#262936" strokeWidth="2" />
            {Array.from({ length: template.blades ?? 9 }, (_, i) => (
              <path
                key={i}
                transform={'rotate(' + (360 * i) / (template.blades ?? 9) + ' 50 50)'}
                d="M 43 44 Q 54 32 48 12 Q 65 11 74 24 Q 62 25 53 45 Z"
                fill="#282c3b"
                stroke="#333849"
                strokeWidth=".45"
              />
            ))}
            <circle
              cx="50"
              cy="50"
              r={template.core ?? 12}
              fill="#11131c"
              stroke="#454759"
              strokeWidth=".6"
            />
            <path
              transform="translate(42.5 42.5) scale(.12)"
              fill="#c2c5cf"
              d="M41,26 64,26 45,82 108,82 94,102 26,102 18,94ZM94,20 95,39 113,47 91,55 78,75 77,55 64,47 81,39Z"
            />
            {back && <path d="M17 17L83 83M17 83L83 17" stroke="#181924" strokeWidth="4" />}
          </g>
        )}
        {led && (
          <rect
            x=".4"
            y=".4"
            width="99.2"
            height="99.2"
            rx="7"
            fill="#0c1019"
            stroke="#394359"
            strokeDasharray="2 2"
            strokeWidth=".45"
          />
        )}
        {side && (
          <g>
            {[0, 1, 2, 3].map((k) => (
              <g key={k} transform={'translate(0 ' + (k * 23 + 6) + ')'}>
                <rect
                  x="0"
                  y="0"
                  width="100"
                  height="19"
                  rx="2"
                  fill="#191c26"
                  stroke="#414452"
                  strokeWidth=".3"
                />
                <text x="5" y="10.4" fill="#ddddea" fontSize="3">
                  {['Trên', 'Phải', 'Dưới', 'Trái'][k]}
                </text>
                <rect x="20" y="2" width="77" height="15" rx="2" fill="#080711" />
              </g>
            ))}
          </g>
        )}
        {points.map((d) => {
          const z = d.z
          if (side && z.kind !== 'mirror') return null
          const c = shared.get(d.address) ?? color(d)
          shared.set(d.address, c)
          const segment = z.side >= 0
          const x = side ? 23 + (71 * (d.i + 0.5)) / z.n : d.x,
            y = side ? 15.5 + z.side * 23 : d.y
          const length = segment ? 69 / z.n : 0
          const radius = z.kind === 'under' ? 21 : z.kind === 'outer' ? 40.5 : 15.7
          const r = Math.min(
            small ? 2.4 : 1.6,
            segment ? Math.min(1.42, length * 0.41) : z.path ? 1.75 : (radius * 2.65) / z.n,
          )
          const pathRadius = 2 * Math.PI * radius
          const degrees = (d.i * 360) / z.n
          const ring = !segment && !z.path
          const selected = z.id === active && c === '#75fff3'
          return (
            <g
              key={z.id + '-' + d.i}
              transform={
                side || led || !segment ? '' : 'rotate(' + 90 * z.side + ' ' + x + ' ' + y + ')'
              }
              className={onDot ? 'dot-target' : ''}
              style={{ color: c }}
              data-led={d.address}
              onPointerDown={
                onDot
                  ? (e) => {
                      e.stopPropagation()
                      onDot(d)
                    }
                  : undefined
              }
            >
              <title>
                {label(z)} · LED {d.address + 1}
              </title>
              {led || z.path ? (
                <circle
                  cx={x}
                  cy={y}
                  r={r}
                  fill={c}
                  stroke={selected ? '#fff' : 'none'}
                  strokeWidth=".28"
                />
              ) : ring ? (
                <circle
                  cx="50"
                  cy="50"
                  r={radius}
                  fill="none"
                  stroke={c}
                  strokeWidth={z.kind === 'under' ? 5.5 : small ? 3.5 : 2.45}
                  strokeDasharray={(pathRadius / z.n) * 0.85 + ' ' + pathRadius}
                  transform={'rotate(' + (degrees - 90 - 153 / z.n) + ' 50 50)'}
                />
              ) : side ? (
                <g>
                  {[0, 1, 2, 3].map((j) => (
                    <rect
                      key={j}
                      x={x - length * 0.48 + j * 0.6}
                      y={y - 6 + j * 1.55}
                      width={Math.max(0.6, length * 0.96 - j * 1.2)}
                      height={12 - j * 3.1}
                      rx=".7"
                      strokeWidth=".65"
                      stroke={c}
                      fill="none"
                      opacity={1 - j * 0.2}
                    />
                  ))}
                </g>
              ) : (
                <rect
                  x={x - length * 0.483}
                  y={y - (z.kind === 'mirror' ? 0.65 : 1)}
                  rx=".38"
                  width={length * 0.966}
                  height={z.kind === 'mirror' ? 1.3 : 2}
                  fill={c}
                />
              )}
              {led && !small && z.n <= 24 && r > 1.3 && (
                <text
                  x={x}
                  y={y + 0.54}
                  textAnchor="middle"
                  fontSize="1.48"
                  fill="#fff"
                  stroke="#151529"
                  strokeWidth=".36"
                  paintOrder="stroke"
                  fontWeight={700}
                >
                  {d.address + 1}
                </text>
              )}
              {onDot && (
                <circle
                  cx={x}
                  cy={y}
                  r={segment ? Math.min(1.45, r) : Math.max(r, 2)}
                  fill="transparent"
                />
              )}
            </g>
          )
        })}
      </svg>
      {showSide &&
        markers.map(
          (d, i) =>
            d && (
              <button
                key={i}
                className={'marker mark' + i}
                title={label(d.z)}
                onClick={() => onDot?.(d)}
              >
                0{i + 1}
              </button>
            ),
        )}
    </div>
  )
}
