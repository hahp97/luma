import assert from 'node:assert/strict'
import { test } from 'node:test'
import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { afterburnerSource } from '../services/runtime/src/afterburner'

// An anonymous, in-memory fixture keeps the test independent of installed monitoring tools.
test(
  'MAHM v2 validates source, size, age and missing values before publishing CPU temperature',
  { skip: process.platform !== 'win32' },
  () => {
    const script =
      "$ErrorActionPreference='Stop'\n$ProgressPreference='SilentlyContinue'\n" +
      afterburnerSource +
      String.raw`
  $map=[IO.MemoryMappedFiles.MemoryMappedFile]::CreateNew([System.Management.Automation.Language.NullString]::Value,2680)
  $v=$map.CreateViewAccessor()
  try {
    $now=[int][DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
    function expect($want){
      $read=Get-MahmTemperature $v
      if ($read -ne $want) {throw "Expected $want got $read"}
    }
    $v.Write(0,0x4D41484D)
    $v.Write(4,0x20000)
    $v.Write(8,32)
    $v.Write(12,2)
    $v.Write(16,1324)
    $v.Write(20,$now)
    $v.WriteArray(32,[Text.Encoding]::ASCII.GetBytes('CPU1 temperature'),0,16)
    $v.Write(1332,[single]99)
    $v.Write(1352,128)
    $v.WriteArray(1356,[Text.Encoding]::ASCII.GetBytes('CPU temperature'),0,15)
    $v.Write(2656,[single]49.5)
    $v.Write(2676,128)
    expect 49.5
    $v.Write(20,($now - 25))
    expect $null
    $v.Write(20,$now)
    $v.Write(2676,144)
    expect $null
    $v.Write(2676,128)
    $v.Write(2656,[single]::MaxValue)
    expect $null
    $v.Write(2656,[single]50)
    $v.Write(12,10)
    expect $null
    $v.Write(12,2)
    $v.Write(0,0xDEAD)
    expect $null
    'OK'
  } finally {$v.Dispose();$map.Dispose()}
`
    const result = execFileSync(
      path.join(process.env.SystemRoot!, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'),
      [
        '-NoLogo',
        '-NonInteractive',
        '-NoProfile',
        '-EncodedCommand',
        Buffer.from(script, 'utf16le').toString('base64'),
      ],
      { encoding: 'utf8', windowsHide: true, timeout: 15000, stdio: 'pipe' },
    )
    assert.equal(result.trim(), 'OK')
  },
)
