import { Strip, type PanelProps } from '../../../packages/ui/src'
export default function Monitor({ s }: PanelProps) {
  return (
    <section>
      <div className="row">
        <h3>Dữ liệu mô phỏng</h3>
        <b>Lần cập nhật {s.revision}</b>
      </div>
      {s.frame.map((row, p) => (
        <div className="row channel" key={p}>
          ARGB 0{p + 1}
          <Strip row={row} />
          <b>{row.length} LED</b>
        </div>
      ))}
      <p>PWM · {s.duties.map((v) => (v === null ? '—' : v + '%')).join('  /  ')}</p>
      <p>Không thu thập thông số máy hay đọc cảm biến.</p>
    </section>
  )
}
