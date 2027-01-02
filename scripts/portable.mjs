import { createInstaller } from './installer.mjs'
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
const installer = process.argv.includes('--installer')
const name = 'Luma-' + version + '-win-x64'
const output = path.join(root, 'dist')
mkdirSync(output, { recursive: true })
const staging = mkdtempSync(path.join(output, 'package-'))
const dir = path.join(staging, name)
const app = path.join(dir, 'resources', 'app')
const runtime = path.dirname(require('electron'))
cpSync(runtime, dir, { recursive: true, filter: (file) => path.basename(file) !== 'default_app.asar' })
renameSync(path.join(dir, 'electron.exe'), path.join(dir, 'Luma.exe'))
const iconBuilder = path.join(staging, 'LumaIcon.exe')
execFileSync(
  process.env.SystemRoot + '/Microsoft.NET/Framework64/v4.0.30319/csc.exe',
  ['/nologo', '/optimize+', '/out:' + iconBuilder, path.join(root, 'scripts', 'LumaIcon.cs')],
  { stdio: 'inherit', windowsHide: true },
)
execFileSync(iconBuilder, [path.join(dir, 'Luma.exe'), path.join(root, 'assets', 'luma.ico')], {
  stdio: 'inherit',
  windowsHide: true,
})
mkdirSync(app, { recursive: true })
if (installer) writeFileSync(path.join(app, 'installed.flag'), version)
writeFileSync(
  path.join(app, 'package.json'),
  JSON.stringify({ name: 'luma', productName: 'Luma', version, main }),
)
// Copy only the production bundles, native module and public sample files.
for (const item of [
  'apps/hub/dist',
  'assets/luma.ico',
  'assets/luma.png',
  'services/runtime/dist/main.cjs',
  'services/runtime/dist/preload.cjs',
  'services/runtime/dist/effectWorker.cjs',
  'services/runtime/luma.node',
  'services/runtime/LumaOutput.exe',
  ...[
    'LumaCpu.exe',
    'LibreHardwareMonitorLib.dll',
    'System.Buffers.dll',
    'System.Memory.dll',
    'System.Numerics.Vectors.dll',
    'System.Runtime.CompilerServices.Unsafe.dll',
    'LICENSE-LibreHardwareMonitor.txt',
    'THIRD-PARTY-NOTICES-LibreHardwareMonitor.txt',
    'LICENSE-DotNet.txt',
    'THIRD-PARTY-NOTICES-DotNet.txt',
    'Source.txt',
  ].map((name) => 'services/runtime/sensor/' + name),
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
  'Orbit.webm',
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
    'Luma ' + version + ' | Windows x64 | USB outputs off at launch',
    'Exit Jungle Leopard Display and TRCC before enabling the corresponding output.',
    'Connections > Send to LEDs shows the starting level. No physical PWM or pump commands.',
    'LCD display > Send to LCD targets Wonder Vision 87AD:70DB PM64 SUB1. Switch tabs freely.',
    'Stop both outputs before opening vendor software. Closing to tray may keep streaming.',
    installer
      ? 'Launch Luma from the Start menu.'
      : 'Extract the entire folder to a writable location, then open Luma.exe.',
    'Click English in the sidebar to switch languages. Select Tieng Viet to switch back.',
    'Open LCD display > Add local video / GIF and choose Samples/Orbit.webm. Use In and Out to trim.',
    'Choose a layout to overlay video, save the profile and link it to a Studio scene.',
    'For a 2400 x 1080 virtual canvas, click Wonder Vision in LCD Studio. Use Split or Swap sides.',
    'Effects > LED brightness adjusts all six ports. USB starts at up to 5% unless you move the slider.',
    'Overview > CPU temperature > Info shows the current sensor source. A dash means no reading.',
    'Intel CPU package temperature requires the Luma MSI and the official signed PawnIO driver from https://pawnio.eu/.',
    'The installer registers Luma CPU on demand. It does not install a driver. Other sensors remain available.',
    'Open LCD display > Import and choose Samples/Midnight.luma-lcd.json.',
    'Open Effects > Cảnh > Nhập JSON and choose Samples/Afterglow.luma-scene.json.',
    'Select Horizon > Designer and click the middle diamond to edit the eight-second palette.',
    installer
      ? 'Settings and scenes are in %APPDATA%/Luma.'
      : 'Settings and scenes are stored in the Data folder next to Luma.exe.',
    'Keep this folder private. Share the original package or exported JSON instead.',
  ].join('\r\n'),
)
if (installer) createInstaller(dir, output, version)
else {
  const zip = name + '.zip'
  execFileSync('tar.exe', ['-a', '-cf', zip, name], { cwd: staging, windowsHide: true })
  renameSync(path.join(staging, zip), path.join(output, zip))
  console.log(path.join(output, zip))
}
