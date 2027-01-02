import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fetchPinned } from './windows-deps.mjs'

if (process.platform !== 'win32' || process.arch !== 'x64') throw Error('Build on Windows x64.')
const { version } = JSON.parse(readFileSync('package.json', 'utf8'))
if (!/^\d+\.\d+\.\d+$/.test(version)) throw Error('Use a stable, three-part MSI version.')
const msi = path.resolve('dist/Luma-Setup-' + version + '-x64.msi')
const driverHash = '1F519A22E47187F70A1379A48CA604981C4FCF694F4E65B734AAA74A9FBA3032'
// The author's distribution terms apply to the original installer as a whole.
// https://github.com/namazso/PawnIO.Setup/releases/tag/2.2.0
const driver = fetchPinned(
  'PawnIO_setup-2.2.0.exe',
  'https://github.com/namazso/PawnIO.Setup/releases/download/2.2.0/PawnIO_setup.exe',
  driverHash,
)
const system = process.env.SystemRoot
const run = (file, args, options = {}) =>
  execFileSync(file, args, { stdio: 'inherit', windowsHide: true, ...options })
run(
  path.join(system, 'System32/WindowsPowerShell/v1.0/powershell.exe'),
  [
    '-NoProfile',
    '-NonInteractive',
    '-Command',
    "$ErrorActionPreference = 'Stop'; Import-Module ($PSHOME + '/Modules/Microsoft.PowerShell.Security/Microsoft.PowerShell.Security.psd1'); $s = Get-AuthenticodeSignature -LiteralPath $env:LUMA_SETUP_PAWN; if ($s.Status -ne 'Valid' -or $s.SignerCertificate.Thumbprint -ne 'F380DCC9F706E2756A5047B832FFE719E1BC35F5') {throw 'Invalid PawnIO signature'}",
  ],
  { env: { ...process.env, LUMA_SETUP_PAWN: driver } },
)

const staging = mkdtempSync(path.resolve('dist/setup-'))
const exe = path.join(staging, 'LumaSetup.exe')
const metadata = path.join(staging, 'Version.cs')
const msiHash = createHash('sha256').update(readFileSync(msi)).digest('hex').toUpperCase()
writeFileSync(
  metadata,
  [
    'using System.Reflection;',
    '[assembly: AssemblyTitle("Luma Setup")]',
    '[assembly: AssemblyProduct("Luma")]',
    '[assembly: AssemblyCompany("Huy Nguyen")]',
    '[assembly: AssemblyVersion("' + version + '.0")]',
    'static class Bundle {',
    ' public const string Version = "' + version + '";',
    ' public const string MsiHash = "' + msiHash + '";',
    ' public const string DriverHash = "' + driverHash + '";',
    '}',
  ].join('\n'),
)
const framework = path.join(system, 'Microsoft.NET/Framework64/v4.0.30319')
run(path.join(framework, 'csc.exe'), [
  '/nologo',
  '/target:winexe',
  '/platform:x64',
  '/optimize+',
  '/codepage:65001',
  '/win32icon:' + path.resolve('assets/luma.ico'),
  '/out:' + exe,
  '/r:System.Xaml.dll',
  ...['PresentationCore', 'PresentationFramework', 'WindowsBase'].map(
    (a) => '/r:' + path.join(framework, 'WPF', a + '.dll'),
  ),
  '/resource:' + msi + ',Luma.msi',
  '/resource:' + driver + ',PawnIO_setup.exe',
  '/resource:' + path.resolve('scripts/setup/Setup.xaml') + ',Setup.xaml',
  metadata,
  path.resolve('scripts/setup/Setup.cs'),
])
// Check the actual embedded resources and render the wizard without launching either installer.
run(exe, ['--self-test'], { cwd: staging, timeout: 30000 })
const output = path.resolve('dist/LumaSetup.exe')
renameSync(exe, output)
console.log('Bundle payloads and setup tests OK. Previews:', staging)
console.log(output)
