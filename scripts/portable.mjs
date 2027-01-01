import { createRequire } from 'node:module'
import { execFileSync } from 'node:child_process'
import {
  cpSync,
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  writeFileSync,
  readFileSync,
  renameSync,
} from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

if (process.platform !== 'win32' || process.arch !== 'x64') throw Error('Build on Windows x64.')
const require = createRequire(import.meta.url)
const root = fileURLToPath(new URL('../', import.meta.url))
const { version, main } = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'))
if (!/^\d+\.\d+\.\d+(?:-[a-z0-9.]+)?$/.test(version)) throw Error('Invalid package version')
const name = 'Luma-' + version + '-win-x64'
const output = path.join(root, 'dist')
mkdirSync(output, { recursive: true })
const staging = mkdtempSync(path.join(output, 'package-'))
const dir = path.join(staging, name)
const app = path.join(dir, 'resources', 'app')
const runtime = path.dirname(require('electron'))
cpSync(runtime, dir, { recursive: true, filter: (file) => path.basename(file) !== 'default_app.asar' })
renameSync(path.join(dir, 'electron.exe'), path.join(dir, 'Luma.exe'))
mkdirSync(app, { recursive: true })
writeFileSync(
  path.join(app, 'package.json'),
  JSON.stringify({ name: 'luma', productName: 'Luma', version, main }),
)
// Copy only the production bundles, native module and public sample files.
for (const item of [
  'apps/hub/dist',
  'services/runtime/dist/main.cjs',
  'services/runtime/dist/preload.cjs',
  'services/runtime/dist/effectWorker.cjs',
  'services/runtime/luma.node',
  'docs/first-light.luma-scene.json',
  'docs/Afterglow.luma-scene.json',
  'docs/Midnight.luma-lcd.json',
  'docs/Wonder-Vision.luma-lcd.json',
]) {
  cpSync(path.join(root, item), path.join(app, item), { recursive: true })
}
const samples = path.join(dir, 'Samples')
mkdirSync(samples)
for (const file of [
  'first-light.luma-scene.json',
  'Afterglow.luma-scene.json',
  'Midnight.luma-lcd.json',
  'Wonder-Vision.luma-lcd.json',
  'Midnight-Run.relay.json',
  'Chase-Alt.leopard.json',
])
  copyFileSync(path.join(root, 'docs', file), path.join(samples, file))
for (const dep of ['react', 'react-dom', 'lucide-react', 'scheduler']) {
  const from =
    dep === 'scheduler'
      ? path.dirname(require.resolve(dep, { paths: [require.resolve('react-dom')] }))
      : path.join(root, 'node_modules', dep)
  copyFileSync(path.join(from, 'LICENSE'), path.join(dir, 'LICENSE-' + dep + '.txt'))
}
writeFileSync(
  path.join(dir, 'START-HERE.txt'),
  [
    'Luma ' + version + ' | Windows x64 | Virtual devices only',
    'Extract the entire folder to a writable location, then open Luma.exe.',
    'Click English in the sidebar to switch languages. Select Tieng Viet to switch back.',
    'For a 2400 x 1080 virtual canvas, click Wonder Vision in LCD Studio. Use Split or Swap sides.',
    'Open LCD Studio > Import and choose Samples/Midnight.luma-lcd.json.',
    'Open Studio > Cảnh > Nhập JSON and choose Samples/Afterglow.luma-scene.json.',
    'Select Horizon > Designer and click the middle diamond to edit the eight-second palette.',
    'Settings and scenes are stored in the Data folder next to Luma.exe.',
    'Keep this folder private. Share the original ZIP or exported JSON instead.',
  ].join('\r\n'),
)
const zip = name + '.zip'
execFileSync('tar.exe', ['-a', '-cf', zip, name], { cwd: staging, windowsHide: true })
renameSync(path.join(staging, zip), path.join(output, zip))
console.log(path.join(output, zip))
