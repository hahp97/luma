import { useEffect, useRef, useState, type RefObject } from 'react'
import { convertGif } from './gif'
import { Film, Image as Photo, Pause, Play, X } from 'lucide-react'
import type { StudioState } from '../../../packages/device-sdk/src/studio'
import { type Clip, rates, studioTime, trim, minLength } from './videoModel'
import { importFile, localBlob, prune } from './videoCache'
import './video.css'

type Props = {
  clip: Clip | null
  onChange: (clip: Clip | null) => void
  onFrame: (source: HTMLVideoElement | null) => void
  en: boolean
  studio?: StudioState
  canvas?: RefObject<HTMLCanvasElement | null>
  recording?: boolean
  browsePhoto: () => void
  addPhoto: (file: File) => Promise<void>
}
type Status = 'empty' | 'loading' | 'ready' | 'missing' | 'error'
function Seconds({
  label,
  edge,
  clip,
  commit,
}: {
  label: string
  edge: 'start' | 'end'
  clip: Clip
  commit: (c: Clip) => void
}) {
  const value = clip[edge]
  return (
    <label>
      {label}
      <input
        key={value}
        data-video={edge}
        type="number"
        min={edge === 'start' ? 0 : clip.start + minLength}
        max={edge === 'end' ? clip.duration : clip.end - minLength}
        step="0.01"
        defaultValue={+value.toFixed(3)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
        }}
        onBlur={(e) => {
          const next = trim(clip, edge, e.currentTarget.valueAsNumber)
          e.currentTarget.value = String(+next[edge].toFixed(3))
          if (next[edge] !== value) commit(next)
        }}
      />
    </label>
  )
}

export default function Video(props: Props) {
  const { clip, onChange, en, studio, recording } = props
  const t = (vi: string, english: string) => (en ? english : vi)
  const source = useRef<HTMLVideoElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const current = useRef(props)
  current.current = props
  const [status, setStatus] = useState<Status>('empty')
  const [busy, setBusy] = useState(false)
  const conversion = useRef<AbortController | null>(null)
  const [progress, report] = useState<number | null>(null)
  const [over, highlight] = useState(false)
  useEffect(
    () => () => {
      conversion.current?.abort()
    },
    [clip?.id],
  )
  const [notice, notify] = useState<'gif-limit' | 'format' | 'storage' | 'play' | number | null>(null)
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(0)
  const [auto, autoplay] = useState(true)
  const id = clip?.id
  const ready = status === 'ready'
  const locked = busy || !!recording
  const following = !!clip?.follow
  const generation = useRef(0)
  function seek(seconds: number) {
    const v = source.current
    if (!v || !clip || !ready) return
    const next = Math.min(clip.end, Math.max(clip.start, seconds))
    v.currentTime = next
    setTime(next)
  }
  useEffect(() => {
    const v = source.current!
    const epoch = ++generation.current
    setBusy(false)
    report(null)
    notify(null)
    setTime(0)
    setPlaying(false)
    autoplay(true)
    if (!id) {
      setStatus('empty')
      return () => {
        generation.current++
      }
    }
    setStatus('loading')
    let url = '',
      token = 0,
      nextFrame = 0
    const valid = () => generation.current === epoch
    const fail = () => {
      if (!valid()) return
      v.pause()
      setStatus('error')
      current.current.onFrame(null)
    }
    const show = () => {
      if (!valid() || v.seeking || v.readyState < 2) return
      const c = current.current.clip
      if (!c || c.id !== id) return
      if (!c.follow && v.currentTime >= c.end && !v.paused) {
        if (c.loop) {
          v.currentTime = c.start
          return
        }
        v.pause()
        autoplay(false)
        if (v.currentTime > c.end + 0.001) {
          v.currentTime = c.end
          return
        }
      }
      current.current.onFrame(v)
      setTime(v.currentTime)
    }
    const frame = (now: number) => {
      if (!valid()) return
      if (now + 1 >= nextFrame) {
        // Carry fractional frame intervals so 30 FPS clips still preview at ~24 FPS.
        nextFrame = Math.max(nextFrame, now - 1000 / 24) + 1000 / 24
        show()
      }
      token = v.requestVideoFrameCallback(frame)
    }
    v.onloadeddata = () => {
      if (!valid()) return
      const c = current.current.clip
      if (!c || c.id !== id) return
      if (Number.isFinite(v.duration) && Math.abs(v.duration - c.duration) > 0.15) {
        fail()
        return
      }
      setStatus('ready')
      if (c.start > 0) v.currentTime = c.start
      else show()
      token = v.requestVideoFrameCallback(frame)
    }
    v.onplay = () => setPlaying(true)
    v.onpause = () => {
      setPlaying(false)
      show()
    }
    v.onended = () => {
      const c = current.current.clip
      if (!c || current.current.recording) return
      if (c.loop && (!c.follow || current.current.studio?.playing)) {
        v.currentTime = c.start
        void v.play().catch(() => {
          if (valid()) notify('play')
        })
      } else autoplay(false)
    }
    // timeupdate still fires for background or occluded windows.
    v.ontimeupdate = () => {
      if (!v.paused && performance.now() >= nextFrame) show()
    }
    v.onseeked = () => {
      const { studio, clip, recording } = current.current
      if (clip?.follow && !recording && !studio?.playing) {
        const target = studioTime(clip, studio?.active ? studio.time : 0)
        if (Math.abs(v.currentTime - target) > 0.06 && target < clip.duration - 0.05) {
          v.currentTime = target
          return
        }
      }
      show()
    }
    v.onerror = fail
    void localBlob(id)
      .then((blob) => {
        if (!valid()) return
        if (!blob) {
          setStatus('missing')
          return
        }
        v.muted = true
        url = URL.createObjectURL(blob)
        v.src = url
      })
      .catch(fail)
    return () => {
      generation.current++
      v.cancelVideoFrameCallback(token)
      v.ontimeupdate = v.onloadeddata = v.onseeked = v.onerror = v.onended = v.onplay = v.onpause = null
      v.pause()
      v.removeAttribute('src')
      v.load()
      if (url) URL.revokeObjectURL(url)
      current.current.onFrame(null)
    }
  }, [id])

  const target = clip && following ? studioTime(clip, studio?.active ? studio.time : 0) : null
  const shouldPlay =
    !!clip &&
    ready &&
    !recording &&
    (following
      ? !!studio?.active && studio.playing && studio.event !== 'off' && target !== clip.end
      : auto)
  useEffect(() => {
    const v = source.current
    if (!v || !ready || !clip) return
    v.playbackRate = clip.speed
    if (recording) {
      v.pause()
      return
    }
    if (target !== null) {
      const threshold = shouldPlay ? 0.13 : 0.001
      if (!v.seeking && Math.abs(v.currentTime - target) > threshold) v.currentTime = target
    } else if (v.currentTime < clip.start || v.currentTime > clip.end) v.currentTime = clip.start
    if (!shouldPlay) v.pause()
    else if (v.paused) {
      const epoch = generation.current
      void v.play().catch((e) => {
        if (epoch === generation.current && e.name !== 'AbortError') {
          notify('play')
          autoplay(false)
        }
      })
    }
  }, [ready, shouldPlay, clip?.start, clip?.end, clip?.speed, target, recording])

  async function choose(file: File) {
    if (locked) return
    const epoch = generation.current
    const gif = /\.gif$/i.test(file.name) || file.type === 'image/gif'
    const controller = new AbortController()
    conversion.current = controller
    setBusy(true)
    notify(null)
    try {
      if (!gif && /^image\//.test(file.type)) return await props.addPhoto(file)
      const media = gif ? await convertGif(file, controller.signal, report) : file
      controller.signal.throwIfAborted()
      const info = await importFile(media)
      if (gif) info.name = file.name.slice(0, 255)
      if (epoch !== generation.current) return
      const previous = current.current.clip
      const retain = previous && status === 'missing' && previous.end <= info.duration
      current.current.onChange(
        retain
          ? { ...previous, ...info }
          : { ...info, start: 0, end: info.duration, speed: 1, loop: true, follow: false },
      )
    } catch (e) {
      if (epoch === generation.current && !controller.signal.aborted)
        notify(
          e instanceof Error && e.message === 'gif-limit'
            ? 'gif-limit'
            : e instanceof Error && e.message === 'storage'
              ? 'storage'
              : 'format',
        )
    } finally {
      if (epoch === generation.current) {
        setBusy(false)
        report(null)
        conversion.current = null
      }
    }
  }
  const hint =
    notice === 'gif-limit'
      ? t(
          'GIF tối đa 64 MB, 60 giây và 3000 khung hình.',
          'GIF limit is 64 MB, 60 seconds and 3000 frames.',
        )
      : notice === 'storage'
        ? t(
            'Không thể lưu video. Kiểm tra dung lượng lưu trữ.',
            'Cannot save video. Check available storage.',
          )
        : notice === 'format' || status === 'error'
          ? t(
              'Không đọc được video. Thử GIF, WebM hoặc MP4, tối đa 4K, 1 giờ, 256 MB.',
              'Cannot decode. Try GIF, WebM or MP4, up to 4K, 1 hour and 256 MB.',
            )
          : notice === 'play'
            ? t('Không phát được video.', 'Playback failed.')
            : typeof notice === 'number'
              ? t('Số video đã dọn: ', 'Unused videos removed: ') + notice
              : status === 'missing'
                ? t(
                    'Không có video trên máy. Chọn lại tệp gốc.',
                    'Video missing locally. Relink the original file.',
                  )
                : busy || status === 'loading'
                  ? t('Đang mở video…', 'Loading video…')
                  : following
                    ? t(
                        'Đồng bộ với thời gian và trạng thái phát của Studio.',
                        'Following Studio time and playback.',
                      )
                    : clip
                      ? t(
                          'Video lưu trên máy. JSON chỉ chứa tham chiếu.',
                          'Video stays local. JSON stores a reference only.',
                        )
                      : t(
                          'Kéo thả vào đây · MP4 / WebM ≤ 256 MB · GIF ≤ 64 MB, 60 giây',
                          'Drop here · MP4 / WebM ≤ 256 MB · GIF ≤ 64 MB, 60 seconds',
                        )
  return (
    <div
      className={'lcd-upload' + (over ? ' drag-over' : '')}
      onDragOver={(e) => {
        e.preventDefault()
        if (!locked) highlight(true)
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) highlight(false)
      }}
      onDrop={(e) => {
        e.preventDefault()
        highlight(false)
        const f = e.dataTransfer.files[0]
        if (f) void choose(f)
      }}
    >
      {progress !== null && (
        <div className="lcd-line">
          <span role="status">
            {t('Đang xử lý GIF', 'Processing GIF')} · {progress}%
          </span>
          <button onClick={() => conversion.current?.abort()}>{t('Hủy', 'Cancel')}</button>
        </div>
      )}
      <fieldset
        className="lcd-video"
        data-video="panel"
        data-status={busy ? 'loading' : status}
        disabled={locked}
      >
        <video data-video="source" ref={source} muted playsInline preload="auto" hidden />
        <input
          data-video="file"
          ref={input}
          hidden
          type="file"
          accept=".mp4,.webm,.gif,image/gif,video/webm,video/mp4"
          onChange={(e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (file) void choose(file)
          }}
        />
        <div className="v-bar">
          <button
            className="lcd-primary"
            data-video="choose"
            type="button"
            onClick={() => input.current?.click()}
          >
            <Film />
            {status === 'missing'
              ? t('Liên kết lại', 'Relink')
              : t('Chọn video / GIF từ máy', 'Add local video / GIF')}
          </button>
          <button type="button" data-lcd="browse" onClick={props.browsePhoto}>
            <Photo />
            {t('Chọn ảnh', 'Add photo')}
          </button>
          <b title={clip?.name}>{clip?.name}</b>
          {clip && (
            <button
              type="button"
              data-video="remove"
              title={t('Gỡ video', 'Detach video')}
              onClick={() => onChange(null)}
            >
              <X />
            </button>
          )}
        </div>
        {clip && ready && (
          <>
            <div className="v-transport">
              <button
                type="button"
                data-video="play"
                title={playing ? t('Tạm dừng', 'Pause') : t('Phát', 'Play')}
                aria-pressed={playing}
                disabled={following}
                onClick={() => {
                  notify(null)
                  if (!playing && source.current!.currentTime >= clip.end - 0.002) seek(clip.start)
                  autoplay(!playing)
                }}
              >
                {playing ? <Pause /> : <Play />}
              </button>
              <input
                aria-label={t('Tua video', 'Seek video')}
                data-video="seek"
                type="range"
                min={clip.start}
                max={clip.end}
                step="0.01"
                value={time}
                disabled={following}
                onChange={(e) => seek(e.target.valueAsNumber)}
              />
              <output>
                {time.toFixed(2)} / {clip.duration.toFixed(2)} s
              </output>
            </div>
            <div className="v-trim">
              <Seconds
                label={t('Đầu (s)', 'In (s)')}
                edge="start"
                clip={clip}
                commit={(c) => {
                  onChange(c)
                  if (!following) source.current!.currentTime = c.start
                }}
              />
              <Seconds label={t('Cuối (s)', 'Out (s)')} edge="end" clip={clip} commit={onChange} />
              <select
                data-video="speed"
                value={clip.speed}
                aria-label={t('Tốc độ', 'Playback speed')}
                onChange={(e) => onChange({ ...clip, speed: +e.target.value })}
              >
                {rates.map((rate) => (
                  <option key={rate} value={rate}>
                    {rate}×
                  </option>
                ))}
              </select>
              <label>
                <input
                  data-video="loop"
                  type="checkbox"
                  checked={clip.loop}
                  onChange={(e) => onChange({ ...clip, loop: e.target.checked })}
                />
                {t('Lặp', 'Loop')}
              </label>
              <label>
                <input
                  data-video="follow"
                  type="checkbox"
                  checked={following}
                  onChange={(e) => {
                    autoplay(false)
                    onChange({ ...clip, follow: e.target.checked })
                  }}
                />
                Studio
              </label>
            </div>
          </>
        )}
        <div className="v-foot">
          <small role="status">{hint}</small>
          <button
            type="button"
            data-video="clean"
            onClick={() => {
              void prune(id)
                .then(notify)
                .catch(() => notify('storage'))
            }}
          >
            {t('Dọn video thừa', 'Clear unused videos')}
          </button>
        </div>
      </fieldset>
    </div>
  )
}
