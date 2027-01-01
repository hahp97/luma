import { useReducer } from 'react'
import { useLanguage } from '../../hub/src/locale/language'
import { initialDrill, output, rehearse, type Scenario } from './drill'
import './rehearsal.css'

export default function Rehearsal() {
  const en = useLanguage() === 'en'
  const t = (vi: string, enLabel: string) => (en ? enLabel : vi)
  const [state, dispatch] = useReducer(rehearse, initialDrill)
  const { stage, scenario } = state
  const { held, fps, frames, bytes } = output(stage)
  const cases: Record<Scenario, string> = {
    verified: t('Đúng mẫu', 'Known profile'),
    unknown: t('Sai phiên bản', 'Unknown revision'),
    ambiguous: t('Hai hub trùng khớp', 'Two matches'),
    vendor: t('App hãng giữ cổng', 'Vendor busy'),
    unlocked: t('Thiếu khóa độc quyền', 'No exclusive lock'),
  }
  const next = {
    idle: t('Xác minh mẫu', 'Identify'),
    identified: t('Thử giữ cổng', 'Try exclusive claim'),
    claimed: t('Thử màu tĩnh 5%', 'Test static RGB at 5%'),
    static: '12 FPS',
    '12': '18 FPS',
    '18': '24 FPS',
    '24': '',
    lost: '',
    stopped: '',
    blocked: '',
  }[stage]
  const status = {
    idle: t('Chọn tình huống để bắt đầu.', 'Select a scenario to start.'),
    identified: t('Một hồ sơ phù hợp. Chưa mở cổng.', 'One match. Interface closed.'),
    claimed: t('Đã giữ độc quyền. Chưa gửi dữ liệu.', 'Exclusive lock held. No writes.'),
    static: t('Một khung RGB tĩnh ở độ sáng 5%.', 'One static RGB frame at 5% brightness.'),
    blocked: t('Đã chặn', 'Blocked') + ' · ' + cases[scenario],
    lost: t(
      'Mất kết nối. Đã bỏ hàng đợi, không tự kết nối lại.',
      'Link lost. Queue cleared. Manual restart required.',
    ),
    stopped: t('Đã dừng và nhả quyền.', 'Stopped and released.'),
  } as Partial<Record<typeof stage, string>>
  return (
    <details
      className="lab-panel rehearsal"
      data-stage={stage}
      onToggle={(e) => {
        if (!e.currentTarget.open) dispatch('reset')
      }}
    >
      <summary>
        {t('Diễn tập kết nối Leopard', 'Leopard connection rehearsal')}{' '}
        <small> · {t('Ngoại tuyến', 'Offline')}</small>
      </summary>
      <div className="drill-options">
        {(Object.keys(cases) as Scenario[]).map((k) => (
          <button
            type="button"
            key={k}
            data-drill={k}
            disabled={stage !== 'idle'}
            aria-pressed={scenario === k}
            onClick={() => dispatch(k)}
          >
            {cases[k]}
          </button>
        ))}
      </div>
      <div className="drill-status" role="status">
        <span>{status[stage] ?? fps + ' FPS · 1 s'}</span>
        <b>
          {frames} {t('khung', frames === 1 ? 'frame' : 'frames')} ·{' '}
          {bytes.toLocaleString(en ? 'en' : 'vi')} B
        </b>
      </div>
      <div className="drill-options">
        {next && (
          <button type="button" className="lab-main" data-drill="next" onClick={() => dispatch('next')}>
            {next}
          </button>
        )}
        {held && (
          <button type="button" data-drill="loss" onClick={() => dispatch('loss')}>
            {t('Giả lập mất kết nối', 'Simulate link loss')}
          </button>
        )}
        {held || stage === 'identified' ? (
          <button type="button" data-drill="stop" onClick={() => dispatch('stop')}>
            {t('Dừng diễn tập', 'Stop rehearsal')}
          </button>
        ) : (
          stage !== 'idle' && (
            <button type="button" data-drill="reset" onClick={() => dispatch('reset')}>
              {t('Làm lại', 'Restart')}
            </button>
          )
        )}
      </div>
      <small>
        {t(
          'Ước tính mỗi bước theo khung RGB 849 byte. Diễn tập độc lập với hub A/B, không gửi lệnh.',
          'Per-step estimate using 849-byte RGB frames. Independent of hubs A/B. No commands sent.',
        )}
      </small>
    </details>
  )
}
