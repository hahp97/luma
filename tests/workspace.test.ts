import assert from 'node:assert/strict'
import { test } from 'node:test'
import { initial, cable, append, makeFan, route } from '../apps/hub/src/editor/model'
import { presets } from '../packages/device-sdk/src/studio'
import type { Snapshot } from '../packages/device-sdk/src'
import { defaults } from '../apps/display/src/lcd'
import {
  captureWorkspace,
  validateWorkspace,
  writeWorkspace,
  trigger,
  matches,
} from '../apps/hub/src/workspaceModel'
import { restoreWorkspace } from '../apps/hub/src/workspaceStore'
function store(fail = Infinity) {
  const data = new Map<string, string>()
  return {
    getItem: (k: string) => data.get(k) ?? null,
    removeItem: (k: string) => data.delete(k),
    setItem: (k: string, v: string) => {
      if (--fail === 0) throw Error('quota')
      data.set(k, v)
    },
    key: (i: number) => [...data.keys()][i] ?? null,
    get length() {
      return data.size
    },
    clear: () => data.clear(),
  } as Storage
}
const snapshot = {
  kind: 'virtual',
  caption: 'LUMA',
  brightness: 72,
  studio: { config: presets[0], playing: false, active: false },
} as Snapshot

test('Workspace preserves cable wiring, mirrored LED branches, saved scenes and LCD links, not automation', () => {
  const scene = initial(),
    t = cable()
  scene.templates.push(t)
  const routed = route(
    scene,
    scene.fans.slice(0, 2).map((f) => f.id),
    'mirror',
    0,
    0,
  )
  const source = append(routed, [makeFan(t.id, 30, 50)])
  const saved = store()
  saved.setItem('luma.workspace.1', JSON.stringify(source))
  saved.setItem('luma.studio.scenes.1', JSON.stringify([{ id: 'a', config: presets[0] }]))
  saved.setItem('luma.lcd.profiles.1', JSON.stringify([defaults]))
  saved.setItem('luma.lcd.scenes.1', JSON.stringify([[presets[0].name, defaults.name]]))
  saved.setItem('luma.language.1', 'en')
  const backup = captureWorkspace(snapshot, 'Example', saved)
  assert.equal(backup.scene.fans[1].mirrored, true)
  assert.equal(backup.scene.templates.at(-1)?.cable?.wiring, 'forward')
  assert.equal(backup.saved[0].config.name, presets[0].name)
  assert.equal(backup.links[0][1], defaults.name)
  assert.equal(backup.language, 'en')
  const restored = store()
  writeWorkspace(validateWorkspace({ ...backup, rule: { kind: 'app', value: 'test' } }), restored)
  assert.deepEqual(captureWorkspace(snapshot, 'Example', restored), backup)
  assert.equal(restored.length, 8)
})
test('Invalid wiring, remote LCD media and invalid scenes fail validation', () => {
  const p = captureWorkspace(snapshot, 'Test', store())
  for (const invalid of [
    { config: {} },
    { brightness: 101 },
    { links: [[null, null]] },
    { language: 'other' },
    { draft: { ...defaults, photo: 'https://example.invalid' } },
    { scene: { ...p.scene, fans: p.scene.fans.map((f) => ({ ...f, start: 0 })) } },
    { scene: { ...p.scene, fans: [{ ...p.scene.fans[0], source: 'missing' }] } },
  ])
    assert.throws(() => validateWorkspace({ ...p, ...invalid }))
})
test('Workspace write rolls back quota errors, including previously absent entries', () => {
  const s = store(4)
  const p = captureWorkspace(snapshot, 'Test', s)
  s.setItem('luma.language.1', 'en')
  assert.throws(() => writeWorkspace(p, s))
  assert.equal(s.length, 1)
  assert.equal(s.getItem('luma.language.1'), 'en')
})
test('Restore replays previous virtual state after failed Studio transfer', async () => {
  const localStorage = store()
  const ops: string[] = []
  const window = {
    luma: {
      read: async () => snapshot,
      send: async (c: { op: string; value?: unknown; action?: string }) => {
        ops.push(c.op + ':' + (typeof c.value === 'number' ? c.value : (c.action ?? '')))
        if (ops.length === 3) throw Error('Mock Studio failure')
      },
    },
  }
  Object.assign(globalThis, { window, localStorage })
  try {
    await assert.rejects(
      restoreWorkspace({ ...captureWorkspace(snapshot, 'Test', localStorage), brightness: 55 }),
      /Mock Studio failure/,
    )
    assert.deepEqual(ops, [
      'layout:',
      'brightness:55',
      'studio:',
      'layout:',
      'brightness:72',
      'studio:',
      'transport:stop',
    ])
    assert.equal(localStorage.length, 0)
  } finally {
    Reflect.deleteProperty(globalThis, 'window')
    Reflect.deleteProperty(globalThis, 'localStorage')
  }
})
test('Local automation matches only the selected minute, PC event or exact process', () => {
  const date = new Date(2030, 1, 2, 6, 8)
  assert.ok(matches(trigger('time', '06:08'), date, 'off', ''))
  assert.ok(!matches(trigger('time', '06:09'), date, 'off', ''))
  assert.ok(matches(trigger('app', 'GAME.exe'), date, 'off', 'Game'))
  assert.ok(!matches(trigger('app', 'GAME'), date, 'off', 'game-helper'))
  assert.ok(matches(trigger('event', 'wake'), date, 'wake', ''))
  for (const [kind, value] of [
    ['event', 'exit'],
    ['time', '25:90'],
    ['app', 'C:/foo.exe'],
    ['app', '*'],
    ['run', 'program'],
  ])
    assert.throws(() => trigger(kind, value))
})
