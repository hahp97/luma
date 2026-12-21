import { send, DisplayPreview, type PanelProps } from '../../../packages/ui/src'
export default function Display({ s }: PanelProps) {
  return (
    <section>
      <div className="row">
        <h3>Màn hình ảo · 16∶9</h3>
        <input
          aria-label="Nội dung màn hình"
          type="text"
          maxLength={24}
          value={s.caption}
          onChange={(e) => send({ op: 'caption', value: e.target.value })}
        />
      </div>
      <DisplayPreview s={s} />
      <p>Màu chữ lấy từ LED đầu tiên ở cổng 1. Mở RGB để đổi màu.</p>
    </section>
  )
}
