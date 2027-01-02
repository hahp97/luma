import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync, mkdtempSync } from 'node:fs'
import path from 'node:path'

const cache = path.resolve('.tools/sensor13')
const windows = process.env.SystemRoot || 'C:\\Windows'
const system = path.join(windows, 'System32')
const nuget = 'https://api.nuget.org/v3-flatcontainer/'
const lhm = 'https://codeload.github.com/LibreHardwareMonitor/LibreHardwareMonitor/zip/refs/tags/v0.9.6'
const dotnet = 'https://raw.githubusercontent.com/dotnet/runtime/v10.0.3/'
const sha256 = (file) => createHash('sha256').update(readFileSync(file)).digest('hex').toUpperCase()

export function fetchPinned(name, url, hash) {
  mkdirSync(cache, { recursive: true })
  const target = path.join(cache, name)
  if (!existsSync(target)) {
    const tmp = target + '.download'
    execFileSync(
      path.join(system, 'curl.exe'),
      [
        '--fail',
        '--silent',
        '--show-error',
        '--location',
        '--proto',
        '=https',
        '--proto-redir',
        '=https',
        '--retry',
        '2',
        '--max-time',
        '120',
        '-o',
        tmp,
        url,
      ],
      { windowsHide: true, stdio: 'inherit' },
    )
    if (sha256(tmp) !== hash) throw Error('Unexpected download digest: ' + name)
    renameSync(tmp, target)
  }
  if (sha256(target) !== hash) throw Error('Unexpected cached digest: ' + name)
  return target
}
function entry(archive, name) {
  return execFileSync(path.join(system, 'tar.exe'), ['-xOf', archive, name], {
    windowsHide: true,
    maxBuffer: 20 * 1024 * 1024,
  })
}
function packageFile(id, version, hash, alias) {
  const name = id + '.' + version + '.nupkg'
  return fetchPinned(alias || name, nuget + id + '/' + version + '/' + name, hash)
}
export function wixTools() {
  const wix = packageFile(
    'wix',
    '3.14.1',
    '15D50463C73DCE31FBEA5440AC33AF47E92D54D4188166D207E9E39577B8FE0F',
    'wix.nupkg',
  )
  const tools = mkdtempSync(path.resolve('dist/wix-'))
  execFileSync(path.join(system, 'tar.exe'), ['-xf', wix, '-C', tools, 'tools'], { windowsHide: true })
  return path.join(tools, 'tools')
}
export function buildCpu() {
  const dest = path.resolve('services/runtime/sensor')
  mkdirSync(dest, { recursive: true })
  const lib = packageFile(
    'librehardwaremonitorlib',
    '0.9.6',
    '60DB5E0D9135F4658B385CAE139D3B9EAEAC0A8E867D322D20B5DBE4C4039197',
    'lhm.nupkg',
  )
  const source = fetchPinned(
    'source.zip',
    lhm,
    '28100B87FCD7A9A213C58FABE1174E4F3064975B5AB11799224766993CA1FBFC',
  )
  const save = (name, bytes) => writeFileSync(path.join(dest, name), bytes)
  const dll = 'LibreHardwareMonitorLib.dll'
  save(dll, entry(lib, 'runtimes/win-x64/lib/net472/' + dll))
  save('LICENSE-LibreHardwareMonitor.txt', entry(source, 'LibreHardwareMonitor-0.9.6/LICENSE'))
  save(
    'THIRD-PARTY-NOTICES-LibreHardwareMonitor.txt',
    entry(source, 'LibreHardwareMonitor-0.9.6/THIRD-PARTY-NOTICES.txt'),
  )
  save(
    'Source.txt',
    'LibreHardwareMonitorLib 0.9.6, unmodified, MPL 2.0. Source code: https://github.com/LibreHardwareMonitor/LibreHardwareMonitor/tree/v0.9.6\r\n.NET libraries: https://github.com/dotnet/runtime\r\nPawnIO is a separate installation. https://pawnio.eu/\r\n',
  )
  // Only the dependencies of the Intel telemetry code path. No HID or disk providers.
  for (const [name, v, hash] of [
    ['System.Memory', '4.6.3', '26078AEB758C9AE985E8BF851F973026061DA6A5EB4837204D0C2D2204C72955'],
    ['System.Buffers', '4.6.1', 'B00451E91D016FBEC091AD1E361F3A7015E1D91D4047F7E48A74455B2A673D79'],
    [
      'System.Runtime.CompilerServices.Unsafe',
      '6.1.2',
      '5F6A7F53AF3465F92BEB6DA873EBE0E496206C313313B98BADEE4355A6B25937',
    ],
    [
      'System.Numerics.Vectors',
      '4.6.1',
      '2BC500A86DCB02F2032D6D877F9E2D6E9E4A79080E57239B4198679D4031F2C7',
    ],
  ]) {
    const pkg = packageFile(name.toLowerCase(), v, hash)
    save(name + '.dll', entry(pkg, 'lib/net462/' + name + '.dll'))
  }
  save(
    'LICENSE-DotNet.txt',
    readFileSync(
      fetchPinned(
        'dotnet-license.txt',
        dotnet + 'LICENSE.TXT',
        'CFC21F5E8BD655AE997EEC916138B707B1D290B83272C02A95C9F821B8C87310',
      ),
    ),
  )
  save(
    'THIRD-PARTY-NOTICES-DotNet.txt',
    readFileSync(
      fetchPinned(
        'dotnet-notices.txt',
        dotnet + 'THIRD-PARTY-NOTICES.TXT',
        '66F1D4E44973185519BB4AA8A9718EB22FC7AF2CC532E3AE9CFC4C127EE7FC54',
      ),
    ),
  )
  const exe = path.join(dest, 'LumaCpu.exe')
  execFileSync(
    path.join(windows, 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'),
    [
      '/nologo',
      '/optimize+',
      '/platform:x64',
      '/r:System.ServiceProcess.dll',
      '/r:' + path.join(dest, dll),
      '/out:' + exe,
      path.resolve('services/runtime/src/LumaCpu.cs'),
    ],
    { stdio: 'inherit', windowsHide: true },
  )
  execFileSync(exe, ['--self-test'], { stdio: 'inherit', windowsHide: true, timeout: 12000 })
}
