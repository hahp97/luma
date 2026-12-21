import { Strip, send, type PanelProps } from '../../../packages/ui/src'
export default function Studio({ s }: PanelProps) {
  return (
    <section>
      <div className="row">
        <h3>Chạy màu vòng lặp</h3>
        <button className="active" onClick={() => send({ op: 'animate', value: !s.animate })}>
          {s.animate ? 'Tạm dừng' : 'Phát hiệu ứng'}
        </button>
      </div>
      {s.frame.map((row, p) => (
        <div className="row channel" key={p}>
          Cổng {p + 1}
          <Strip row={row} />
        </div>
      ))}
      <p>Mỗi nhịp, Rust dịch một bóng trên từng cổng. Hiệu ứng thay đổi đồng thời trong các cửa sổ.</p>
    </section>
  )
}
