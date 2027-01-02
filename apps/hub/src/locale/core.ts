import { editorEnglish } from '../editorEnglish'
import { studioEnglish } from '../studioEnglish'
const english: Record<string, string> = {
  ...editorEnglish,
  ...studioEnglish,
  'Tạo mẫu quạt và bố trí LED': 'Design fans and arrange LEDs',
  'Tô màu từng bóng': 'Paint individual LEDs',
  'Thiết kế màn hình LCD ảo': 'Design virtual LCD screens',
  'Quyền điều khiển, FPS và nhật ký hub ảo': 'Sessions, frame rate and virtual hub logs',
  'Thử các chế độ PWM': 'Simulate fan control modes',
  'Phối lớp và hiệu ứng LED': 'Compose layered LED effects',
  '5 cổng LED · 280 bóng · 10 đầu quạt': '5 LED ports · 280 LEDs · 10 fan headers',
  'Mở RGB': 'Open RGB',
  'Ứng dụng': 'Apps',
  'Tổng quan': 'Overview',
  'Quản lý hub ảo': 'Virtual hub manager',
  'Đang tải mô phỏng…': 'Loading simulation…',
  'Đang tải…': 'Loading…',
  'Thiết bị ảo': 'Virtual device',
  'Chỉ mô phỏng · Không kết nối phần cứng': 'Simulation only · No hardware connection',
  'PWM độc lập': 'Independent PWM',
  'PWM chung': 'Shared PWM',
  'Chỉ cổng 1': 'Port 1 only',
  'Mức PWM giả lập': 'Simulated fan duty',
  'Mỗi cổng có một tín hiệu riêng.': 'Each port has an independent signal.',
  'Cổng 1 thay đổi cả nhóm vì dùng chung một tín hiệu.':
    'Port 1 controls the group through a shared signal.',
  'Các cổng 2–10 nằm ngoài quyền điều khiển của ứng dụng.': 'Ports 2–10 are outside app control.',
  'PWM là mức điều khiển. Tốc độ quay thực tế còn tùy từng quạt.':
    'PWM is a duty cycle. Actual RPM varies by fan.',
  'Tô từng bóng': 'Paint individual LEDs',
  'Tô cả cổng': 'Fill port',
  Cổng: 'Port',
  'Độ sáng': 'Brightness',
  'Độ sáng LED': 'LED brightness',
  'Màn hình': 'LCD Studio',
  'Hub ảo': 'Virtual hub',
  'Cài đặt': 'Settings',
  'Thiết bị': 'Devices',
  'Ánh sáng': 'Lighting',
  'Tín hiệu': 'Routing',
  'Tản nhiệt': 'Cooling',
  'Thư viện': 'Library',
  'Chưa kết nối phần cứng': 'Hardware disconnected',
  'Mô phỏng': 'Simulation',
  'Cài đặt · Luma v': 'Settings · Luma v',
}
const exact = new Map(Object.entries(english).map(([k, v]) => [k.trim().replace(/\s+/g, ' '), v.trim()]))
// Long labels take precedence over short words in generated status strings.
const phrases = [...exact.keys()]
  .filter((k) => /[^\x00-\x7f]/.test(k) && k.length > 1 && !(k.startsWith('· ') && exact.has(k.slice(2))))
  .sort((a, b) => b.length - a.length)
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const pattern = new RegExp('(?<![\\p{L}])(?:' + phrases.map(escape).join('|') + ')(?![\\p{L}])', 'gu')
const cache = new Map<string, string>()
export function englishText(raw: string) {
  const trimmed = raw.trim()
  if (!trimmed) return raw
  const fixed = exact.get(trimmed)
  if (fixed !== undefined) return raw.replace(trimmed, () => fixed)
  if (!/[^\x00-\x7f]/.test(raw)) return raw
  const hit = cache.get(raw)
  if (hit !== undefined) return hit
  const translated = raw.replace(pattern, (k) => exact.get(k) ?? k)
  if (cache.size > 2048) cache.clear()
  cache.set(raw, translated)
  return translated
}
