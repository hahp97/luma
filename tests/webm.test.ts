import assert from 'node:assert/strict'
import test from 'node:test'
import { WebmTrack } from '../apps/display/src/webm'

function chunk(timestamp: number, type: 'key' | 'delta' = 'key') {
  return {
    type,
    timestamp,
    byteLength: 1,
    copyTo(target: Uint8Array) {
      target[0] = 0x5a
    },
  } as unknown as EncodedVideoChunk
}

test('WebM writer requires a keyframe and strictly increasing time', () => {
  const track = new WebmTrack(2400, 1080, 2000, 24)
  assert.throws(() => track.finish())
  assert.throws(() => track.push(chunk(0, 'delta')))
  track.push(chunk(0))
  assert.throws(() => track.push(chunk(0)))
  assert.throws(() => track.push(chunk(33000000, 'delta')))
})

test('WebM duration, cue index and relative timestamps survive multiple keyframes', async () => {
  const track = new WebmTrack(2400, 1080, 2500, 24)
  track.push(chunk(0))
  track.push(chunk(41667, 'delta'))
  track.push(chunk(2000000))
  track.push(chunk(2041667, 'delta'))
  const blob = track.finish()
  assert.equal(blob.type, 'video/webm')
  const data = Buffer.from(await blob.arrayBuffer())
  assert.equal(data.readUInt32BE(), 0x1a45dfa3)
  assert.equal(data.readDoubleBE(data.indexOf(Buffer.from('448988', 'hex')) + 3), 2500)
  assert.ok(data.includes(Buffer.from('V_VP8')))
  const blocks = data.toString('hex').match(/a38581002a005a/g)
  assert.equal(blocks?.length, 2)
  assert.ok(
    data.indexOf(Buffer.from('1c53bb6b', 'hex')) > data.lastIndexOf(Buffer.from('1f43b675', 'hex')),
  )
})
