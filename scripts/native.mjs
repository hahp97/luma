import { execFileSync } from 'node:child_process'
import { buildCpu } from './windows-deps.mjs'
import { copyFileSync } from 'node:fs'
execFileSync('cargo', ['build', '-p', 'luma-bindings', '--release'], { stdio: 'inherit' })
const lib =
  process.platform === 'win32'
    ? 'luma_bindings.dll'
    : process.platform === 'darwin'
      ? 'libluma_bindings.dylib'
      : 'libluma_bindings.so'
copyFileSync('target/release/' + lib, 'services/runtime/luma.node')
if (process.platform === 'win32') {
  buildCpu()
  execFileSync(
    process.env.SystemRoot + '/Microsoft.NET/Framework64/v4.0.30319/csc.exe',
    [
      '/nologo',
      '/optimize+',
      '/r:System.Management.dll',
      String.raw`/out:services\runtime\LumaOutput.exe`,
      String.raw`services\runtime\src\LumaOutput.cs`,
    ],
    { stdio: 'inherit', windowsHide: true },
  )
}
