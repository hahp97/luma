import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  maxSeconds,
  parseClip,
  rates,
  studioTime,
  trim,
  type Clip,
} from '../apps/display/src/videoModel'
import { defaults, encodeProfile, decodeProfile } from '../apps/display/src/lcd'
const clip: Clip = {
  id: 'b9e84a75-39ad-4192-9973-e0472814696a',
  name: 'Ánh sáng.webm',
  duration: 22.5,
  start: 1.25,
  end: 9.5,
  speed: 1.5,
  loop: true,
  follow: true,
}

test('LCD video profiles retain editing metadata while omitting bytes, file paths and URLs', () => {
  assert.equal(parseClip(undefined), null)
  assert.equal(parseClip(null), null)
  const raw = {
    ...clip,
    path: 'C:/private/movie.webm',
    src: 'https://invalid.invalid/movie',
    blob: 'data:video/webm;base64,...',
  }
  assert.deepEqual(parseClip(raw), clip)
  const encoded = encodeProfile({ ...defaults, clip: raw })
  assert.equal(encoded.includes('private'), false)
  assert.equal(encoded.includes('base64'), false)
  assert.deepEqual(decodeProfile(encoded).clip, clip)
})
test('Reject malformed media references, invalid trims, duration and rates', () => {
  for (const invalid of [
    { id: 'file://test' },
    { id: '' },
    { name: '../hi.webm' },
    { name: ' ' },
    { duration: Infinity },
    { duration: maxSeconds + 1 },
    { start: -1 },
    { start: 9.49 },
    { end: 23 },
    { end: NaN },
    { loop: 1 },
    { follow: null },
    { speed: 0 },
    { speed: 32 },
  ]) {
    assert.throws(() => parseClip({ ...clip, ...invalid }))
  }
  for (const speed of rates) assert.deepEqual(parseClip({ ...clip, speed }), { ...clip, speed })
})
test('Clip edits clamp to source duration and retain at least 100ms', () => {
  assert.equal(trim(clip, 'start', -1).start, 0)
  assert.equal(trim(clip, 'start', 25).start, 9.4)
  assert.equal(trim(clip, 'end', 25).end, 22.5)
  assert.equal(trim(clip, 'end', 0).end, 1.35)
  assert.equal(trim(clip, 'end', NaN), clip)
  assert.deepEqual(parseClip(trim(clip, 'start', 25)), { ...clip, start: 9.4 })
})
test('Studio maps scene time to speed-adjusted trim, wraps looping video and holds non-looping end', () => {
  assert.equal(studioTime(clip, 0), 1.25)
  assert.equal(studioTime({ ...clip, start: 0, end: 0.1, speed: 1 }, 0.3), 0)
  assert.equal(studioTime(clip, 2), 4.25)
  assert.equal(studioTime(clip, 5.5), 1.25)
  assert.equal(studioTime(clip, 7.5), 4.25)
  assert.equal(studioTime({ ...clip, loop: false }, 7.5), 9.5)
})
