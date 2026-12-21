import { execFileSync } from 'node:child_process'
import { copyFileSync } from 'node:fs'
execFileSync('cargo', ['build', '-p', 'luma-bindings', '--release'], { stdio: 'inherit' })
const lib =
  process.platform === 'win32'
    ? 'luma_bindings.dll'
    : process.platform === 'darwin'
      ? 'libluma_bindings.dylib'
      : 'libluma_bindings.so'
copyFileSync('target/release/' + lib, 'services/runtime/luma.node')
