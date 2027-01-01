import test from 'node:test'
import assert from 'node:assert/strict'
import { englishText } from '../apps/hub/src/locale/core'
test('English UI preserves whitespace, numbers and color codes', () => {
  assert.equal(englishText(' Ánh sáng '), ' Lighting ')
  assert.equal(englishText('Quạt 1 · Quạt tùy chỉnh'), 'Fan 1 · Custom fan')
  assert.equal(englishText('Lưu bố trí'), 'Save layout')
  assert.equal(englishText('24 FPS · #00ff22'), '24 FPS · #00ff22')
  assert.equal(englishText('Cổng 3 · 120 LED'), 'Port 3 · 120 LED')
})
