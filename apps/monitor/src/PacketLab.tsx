/** @jsxImportSource ../../hub/src/locale */
import { memo, useEffect, useRef, useState } from 'react'
import { Download, Upload, Pause, Play, X, RefreshCw, ShieldCheck } from 'lucide-react'
import { maxBytes, replay, rgbOffset } from '../../../drivers/virtual/src/replay'
import { hex } from '../../../packages/ui/src'
import './packet.css'

const byte = (x: number) => x.toString(16).padStart(2, '0').toUpperCase()
type Clip = ReturnType<typeof replay>
import {useLanguage} from '../../hub/src/locale/language'
export const PacketLab = memo(function PacketLab({ id, close }: { id: number; close: () => void }) {
 useLanguage()
  const dialog = useRef<HTMLDialogElement>(null),
    input = useRef<HTMLInputElement>(null)
  const [clip, setClip] = useState<Clip | null>(null),
    [issue, setIssue] = useState('')
  const [pos, seek] = useState(0),
    [port, select] = useState(0),
    [pixel, pick] = useState(0)
  const [playing, play] = useState(false),
    [source, label] = useState('')
  const generation = useRef(0),
    hub = id ? 'B' : 'A'
  async function load(file?: File) {
    const token = ++generation.current
    play(false)
    setIssue('')
    try {
      if (file && file.size > maxBytes) throw Error('Tệp vượt 512 KiB')
      const raw = file ? await file.text() : JSON.stringify(await window.luma.recording(id))
      if (token !== generation.current) return
      if (raw === 'null' && !file)
        throw Error(
          'Hub ' + hub + ' chưa nhận khung. Nhận quyền LED trong Monitor rồi mở lại Packet Lab.',
        )
      const result = replay(raw)
      setClip(result)
      seek(0)
      label(file ? 'Tệp · ' + file.name : 'Bản chụp hub ' + hub)
    } catch (e) {
      if (token === generation.current) {
        setClip(null)
        setIssue(e instanceof Error ? e.message : 'Không đọc được bản ghi')
      }
    }
  }
  useEffect(() => {
    const d = dialog.current!
    d.showModal()
    void load()
    return () => {
      generation.current++
      d.close()
    }
  }, [id])
  const frames = clip?.frames,
    frame = frames?.[pos],
    last = frames?.at(-1)?.ms ?? 0
  useEffect(() => {
    if (!playing || !frames) return
    const start = performance.now() - frames[pos].ms
    let current = pos,
      handle = 0
    const tick = (now: number) => {
      while (current + 1 < frames.length && frames[current + 1].ms <= now - start) current++
      seek(current)
      if (current + 1 < frames.length) handle = requestAnimationFrame(tick)
      else play(false)
    }
    handle = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(handle)
  }, [playing, frames])
  function save() {
    if (!clip) return
    const link = document.createElement('a')
    link.href = URL.createObjectURL(
      new Blob([JSON.stringify(clip.recording)], { type: 'application/json' }),
    )
    link.download = 'Luma-' + clip.recording.hub + '.leopard.json'
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 15000)
  }
  const offset = rgbOffset(port, pixel)
  const start = Math.min(817, Math.max(0, offset - 12))
  return (
    <dialog className="packets" aria-label="Packet Lab" ref={dialog} onCancel={close}>
      <div className="pk-top">
        <strong>Packet Lab</strong>
        <span>Leopard · 8042</span>
        <button title="Lấy bản chụp mới" onClick={() => load()}>
          <RefreshCw />
          Hub {hub}
        </button>
        <button onClick={() => input.current?.click()}>
          <Upload />
          Nhập JSON
        </button>
        <input
          hidden
          ref={input}
          type="file"
          accept=".json"
          onChange={(e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (file) void load(file)
          }}
        />
        <button disabled={!clip} onClick={save}>
          <Download />
          Xuất JSON
        </button>
        <button title="Đóng Packet Lab" onClick={close}>
          <X />
        </button>
      </div>
      {issue && <p role="alert">{issue}</p>}
      {clip && frames && frame && (
        <>
          <div className="pk-source">
            <span>{source}</span>
            <b>
              <ShieldCheck />
              Đã kiểm tra {frames.length} khung
            </b>
          </div>
          <div className="pk-info">
            <div>
              <small>Thời lượng</small>
              <strong>{(last / 1000).toFixed(2)} s</strong>
            </div>
            <div>
              <small>FPS trung bình</small>
              <strong>{last ? (((frames.length - 1) * 1000) / last).toFixed(1) : '—'}</strong>
            </div>
            <div>
              <small>Bố trí + RGB</small>
              <strong>34 + 849 B</strong>
            </div>
            <div>
              <small>Checksum XOR</small>
              <strong>0x{byte(frame.packet[848])}</strong>
            </div>
          </div>
          <div className="pk-controls">
            <button
              disabled={frames.length === 1}
              title={playing ? 'Dừng phát lại' : 'Phát lại'}
              onClick={() => {
                if (!playing && pos === frames.length - 1) seek(0)
                play(!playing)
              }}
            >
              {playing ? <Pause /> : <Play />}
            </button>
            <input
              aria-label="Tua bản ghi"
              type="range"
              min={0}
              max={frames.length - 1}
              value={pos}
              onChange={(e) => {
                play(false)
                seek(+e.target.value)
              }}
            />
            <output>
              {pos + 1} / {frames.length} · {frame.ms} ms
            </output>
          </div>
          <div className="pk-rows">
            {frame.colors.map((row, i) => (
              <div key={i}>
                <b>0{i + 1}</b>
                <div>
                  {row.map((color, k) => (
                    <button
                      key={k}
                      style={{ background: hex(color) }}
                      aria-label={'Cổng ' + (i + 1) + ' LED ' + (k + 1)}
                      aria-pressed={i === port && k === pixel}
                      onClick={() => {
                        select(i)
                        pick(k)
                      }}
                    />
                  ))}
                </div>
                <small>{row.length} LED</small>
              </div>
            ))}
          </div>
          <div className="pk-detail">
            <div>
              <i style={{ background: hex(frame.colors[port][pixel]) }} />
              Cổng 0{port + 1} · LED {pixel + 1}{' '}
              <strong>{hex(frame.colors[port][pixel]).toUpperCase()}</strong>
              <span>
                RGB · byte {offset}–{offset + 2} (từ 0)
              </span>
            </div>
            <code>
              {Array.from(frame.packet.slice(start, start + 32), (v, i) => (
                <span
                  key={i}
                  className={i + start >= offset && i + start < offset + 3 ? 'selected' : ''}
                >
                  {byte(v)}
                </span>
              ))}
            </code>
          </div>
          <details>
            <summary>Bố trí 5 cổng · 34 byte</summary>
            <code>{Array.from(clip.layout, byte).join(' ')}</code>
          </details>
        </>
      )}
      <small>Phát lại ngoại tuyến · Tối đa 240 khung · Không tác động tới Studio hay thiết bị</small>
    </dialog>
  )
})
