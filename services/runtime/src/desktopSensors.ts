import { execFile, spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { PackageReader, type CpuReading } from './cpuReader'
import { afterburnerSource } from './afterburner'
import { readLeopard } from './leopardSensors'
import { cpus } from 'node:os'
import path from 'node:path'
import { createInterface } from 'node:readline'

export type Metrics = {
  cpu: number | null
  gpu: number | null
  cpuTemp: number | null
  cpuSource?: string
  cpuReader?: CpuReading['state']
  gpuTemp: number | null
  cpuMHz: number | null
  gpuMHz: number | null
}
export const emptyMetrics: Metrics = {
  cpu: null,
  gpu: null,
  cpuTemp: null,
  gpuTemp: null,
  cpuMHz: null,
  gpuMHz: null,
}

const source = String.raw`
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)

function Read-ForegroundProcess {
  if (-not ('LumaForeground' -as [type])) {
    Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class LumaForeground {
  [DllImport("user32.dll")]
  private static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")]
  private static extern uint GetWindowThreadProcessId(IntPtr hwnd, out uint processId);
  public static int Read() {
    IntPtr window = GetForegroundWindow();
    if (window == IntPtr.Zero) return 0;
    uint processId;
    GetWindowThreadProcessId(window, out processId);
    return unchecked((int)processId);
  }
}
'@
  }
  $id = [LumaForeground]::Read()
  if ($id -gt 0) {
    $process = [System.Diagnostics.Process]::GetProcessById($id)
    try { return $process.ProcessName } finally { $process.Dispose() }
  }
  return ''
}

function Read-GpuLoad {
  # Perf counters split an engine by PID. Add its processes before comparing engines.
  $engines = @{}
  $rows = Get-CimInstance -ClassName Win32_PerfFormattedData_GPUPerformanceCounters_GPUEngine -ErrorAction Stop
  foreach ($row in $rows) {
    if ($row.Name -match 'luid_.+_phys_\d+_eng_\d+_engtype_.+') {
      $key = $Matches[0]
      $engines[$key] = [double]$engines[$key] + [double]$row.UtilizationPercentage
    }
  }
  if ($engines.Count -eq 0) { return $null }
  return ($engines.Values | Measure-Object -Maximum).Maximum
}

function Read-NamedThermalZones {
  $result = @{ cpuTemp = $null; gpuTemp = $null }
  try {
    $rows = Get-CimInstance -Namespace root/wmi -ClassName MSAcpi_ThermalZoneTemperature -ErrorAction Stop
    foreach ($row in $rows) {
      $value = [double]$row.CurrentTemperature / 10 - 273.15
      if ($value -lt -10 -or $value -gt 125) { continue }
      # Ignore system zones with generic IDs such as TZ00. They may measure the chassis.
      $field = $null
      if ($row.InstanceName -match '(?:^|[._\\])(?:CPU|CPUT|CPUZ)(?:\d+)?(?:[._\\]|$)') { $field = 'cpuTemp' }
      if ($row.InstanceName -match '(?:^|[._\\])(?:GPU|GPUT|GPUZ)(?:\d+)?(?:[._\\]|$)') { $field = 'gpuTemp' }
      if ($field -and ($null -eq $result[$field] -or $value -gt $result[$field])) { $result[$field] = $value }
    }
  } catch {}
  return $result
}


function Read-Devices {
  # Only inventory the two known USB hardware IDs. Never open a serial port or USB handle.
  $result = @{ cpu = ''; gpu = ''; ids = @() }
  try { $result.cpu = (Get-CimInstance Win32_Processor | Select-Object -First 1).Name } catch {}
  try {
    $cards = Get-CimInstance Win32_VideoController -Filter 'ConfigManagerErrorCode = 0'
    $result.gpu = ($cards | Sort-Object { $_.Name -notmatch 'NVIDIA' }, { $_.Name -notmatch 'Radeon|Arc' } | Select-Object -First 1).Name
  } catch {}
  try {
    $devices = Get-CimInstance Win32_PnPEntity -Filter "PNPDeviceID LIKE 'USB%VID_1A86%' OR PNPDeviceID LIKE 'USB%VID_87AD%'"
    foreach ($device in $devices) {
      if ($device.Present -and $device.ConfigManagerErrorCode -eq 0) { $result.ids += $device.HardwareID }
    }
  } catch {}
  return $result
}

function Read-Clock {
  if (!$script:baseMHz) { $script:baseMHz = (Get-CimInstance Win32_Processor | Select-Object -First 1).MaxClockSpeed }
  $row = Get-CimInstance Win32_PerfFormattedData_Counters_ProcessorInformation -Filter "Name='_Total'"
  # Estimate active MHz including boost. ProcessorFrequency alone can stay pinned to a P-state.
  if ($row.PercentProcessorPerformance -gt 0 -and $script:baseMHz -gt 0) {
    return [double]$row.PercentProcessorPerformance * $script:baseMHz / 100
  }
  return $row.ProcessorFrequency
}

${afterburnerSource}
function Read-Monitor($result) {
  $haveCPU = $null -ne $result.cpuTemp
  # Reuse an already running hardware monitor, never install or load a kernel driver.
  foreach ($name in 'LibreHardwareMonitor','OpenHardwareMonitor') {
    try {
      $rows = Get-CimInstance -Namespace "root/$name" -ClassName Sensor -Filter "SensorType='Temperature' OR SensorType='Clock'"
      foreach ($row in $rows) {
        $v = $row.Value
        if ($null -eq $v) { continue }
        if ($row.SensorType -eq 'Temperature' -and $v -gt 0 -and $v -le 125) {
          if (!$haveCPU -and $row.Name -match '^CPU Package$|^CPU Core(?:s| #\d+)?$|^Core Max$|^Core \(Tctl/Tdie\)$') {
            if ($null -eq $result.cpuTemp -or $v -gt $result.cpuTemp) { $result.cpuTemp = $v; $result.cpuSource=$name }
          }
          if ($row.Name -eq 'GPU Core' -and $null -eq $result.gpuTemp) { $result.gpuTemp = $v }
        }
        if ($row.SensorType -eq 'Clock' -and $row.Name -eq 'GPU Core' -and $null -eq $result.gpuMHz) { $result.gpuMHz = $v }
      }
    } catch {}
    if ($result.cpuTemp -and $result.gpuTemp -and $result.gpuMHz) { break }
  }
}

function Read-Trcc($result) {
  # TRCCCAP's existing telemetry publisher. No writes, startup, or access to display buffers.
  if (!(Get-Process -Name HWINFO -ErrorAction SilentlyContinue)) { return }
  $map = [IO.MemoryMappedFiles.MemoryMappedFile]::OpenExisting('shareMemory_SysInfo', 'Read')
  try {
    $view = $map.CreateViewAccessor(0,0,'Read')
    try {
      $bytes = New-Object byte[] ([Math]::Min([long]262144,$view.Capacity))
      [void]$view.ReadArray(0,$bytes,0,$bytes.Length)
    } finally { $view.Dispose() }
  } finally { $map.Dispose() }
  # Copy one bounded snapshot. Discard torn JSON if the producer updates during a read.
  $end = [Array]::IndexOf($bytes,[byte]0)
  if ($end -le 0) { return }
  $text = [Text.Encoding]::UTF8.GetString($bytes,0,$end)
  if (!$text.StartsWith('HWi32_GetNumberOfDetectedSensors:')) { return }
  # The feed has no timestamp. Detect a stalled producer using all raw counters, not just temperature.
  $serial = $text.GetHashCode()
  if ($serial -ne $script:trccSerial) {
    $script:trccSerial = $serial
    $script:trccAge = [Diagnostics.Stopwatch]::StartNew()
  } elseif ($script:trccAge.Elapsed.TotalSeconds -ge 15) { return }
  $data = $text.Substring($text.IndexOf('{')) | ConvertFrom-Json
  $clocks = @()
  foreach ($group in $data.PSObject.Properties) {
    if ($group.Name -notmatch '^cpu \[#0\]:') { continue }
    foreach ($row in $group.Value) {
      foreach ($field in $row.PSObject.Properties) {
        if ($field.Value.type -eq 'temperature' -and $field.Name -match '^CPU (Package|\(Tctl/Tdie\)|Die \(average\))$') {
          $v = [double]$field.Value.value
          if ($v -gt 0 -and $v -le 125) { $result.cpuTemp = $v; $result.cpuSource='TRCC' }
        }
        if ($field.Value.type -eq 'clock' -and $field.Name -match '^(?:P-|E-)?Core #?\d+ Clock$') {
          $v = [double]$field.Value.value
          if ($v -gt 0 -and $v -le 12000) { $clocks += $v }
        }
      }
    }
  }
  if ($clocks.Count) { $result.cpuMHz = ($clocks | Measure-Object -Average).Average }
}

while ($null -ne ($line = [Console]::ReadLine())) {
  if ($line -notmatch '^(\d+) (foreground|metrics|metricsGpu|native|nativeGpu|devices)$') { continue }
  $request = [long]$Matches[1]
  $command = $Matches[2]
  $value = $null
  try {
    if ($command -eq 'foreground') {
      $value = Read-ForegroundProcess
    } elseif ($command -eq 'devices') {
      $value = Read-Devices
    } else {
      $value = @{}
      $native = $command -like 'native*'
      if (!$native) {
        $value.leopard = (Get-Process -Name SystemInfos -ErrorAction SilentlyContinue | Select-Object -First 1).Id
        try { Read-Trcc $value } catch {}
        if (!$value.cpuTemp) { try { Read-Afterburner $value } catch {} }
      }
      if (!$value.cpuMHz) { try { $value.cpuMHz = Read-Clock } catch {} }
      if ((!$native -and !$value.cpuTemp) -or $command -like '*Gpu') { try { Read-Monitor $value } catch {} }
      if ((!$native -and !$value.cpuTemp) -or ($command -like '*Gpu' -and !$value.gpuTemp)) {
        $zones = Read-NamedThermalZones
        if (!$value.cpuTemp) { $value.cpuTemp = $zones.cpuTemp; $value.cpuSource='ACPI' }
        if (!$value.gpuTemp) { $value.gpuTemp = $zones.gpuTemp }
      }
      if ($command -like '*Gpu') { try { $value.gpu = Read-GpuLoad } catch {} }
    }
  } catch {}
  [Console]::WriteLine((@{ id = $request; value = $value } | ConvertTo-Json -Compress))
}
`

const command = Buffer.from(source, 'utf16le').toString('base64')

type Request = 'native' | 'nativeGpu' | 'foreground' | 'metrics' | 'metricsGpu' | 'devices'
type Pending = { resolve: (value: unknown) => void; timer: NodeJS.Timeout }

class WindowsMetricsProcess {
  private child: ChildProcessWithoutNullStreams | undefined
  private readonly pending = new Map<number, Pending>()
  private sequence = 0

  private start() {
    const exe = path.join(
      process.env.SystemRoot || 'C:\\Windows',
      'System32',
      'WindowsPowerShell',
      'v1.0',
      'powershell.exe',
    )
    const child = spawn(exe, ['-NoLogo', '-NoProfile', '-NonInteractive', '-EncodedCommand', command], {
      windowsHide: true,
      stdio: 'pipe',
    })
    this.child = child
    child.stderr.resume()
    const fail = () => {
      if (this.child === child) this.stop()
    }
    child.on('error', fail)
    child.stdin.on('error', fail)
    child.on('close', fail)
    createInterface({ input: child.stdout }).on('line', (line) => {
      if (this.child !== child) return
      try {
        const { id, value } = JSON.parse(line.trim())
        const request = this.pending.get(id)
        if (!request) return
        this.pending.delete(id)
        clearTimeout(request.timer)
        request.resolve(value)
      } catch {}
    })
    return child
  }

  query(request: Request): Promise<unknown> {
    if (process.platform !== 'win32') return Promise.resolve(null)
    return new Promise((resolve) => {
      try {
        const child = this.child ?? this.start()
        const id = ++this.sequence
        const timer = setTimeout(() => this.stop(), 8000)
        timer.unref()
        this.pending.set(id, { resolve, timer })
        child.stdin.write(id + ' ' + request + '\n')
      } catch {
        this.stop()
        resolve(null)
      }
    })
  }

  stop() {
    const child = this.child
    this.child = undefined
    if (child) {
      child.stdin.destroy()
      child.kill()
    }
    for (const { timer, resolve } of this.pending.values()) {
      clearTimeout(timer)
      resolve(null)
    }
    this.pending.clear()
  }
}

export function processBaseName(value: unknown): string {
  if (typeof value !== 'string') return ''
  const name = value
    .trim()
    .replace(/\.exe$/i, '')
    .trim()
  if (!name || name.length > 128 || /[\\/\x00-\x1f\x7f]/.test(name)) return ''
  return name.toLocaleLowerCase('en-US')
}

type CpuTimes = { idle: number; total: number }

function cpuTimes(): CpuTimes {
  return cpus().reduce(
    (acc, { times: { idle, irq, nice, sys, user } }) => ({
      idle: acc.idle + idle,
      total: acc.total + idle + irq + nice + sys + user,
    }),
    { idle: 0, total: 0 },
  )
}

export function cpuLoad(previous: CpuTimes, next: CpuTimes) {
  const total = next.total - previous.total
  const idle = next.idle - previous.idle
  return total > 0 && idle >= 0 && idle <= total ? Math.round((100 * (total - idle)) / total) : null
}

export function normalizeMetrics(value: unknown, cpu: number | null): Metrics {
  const input = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>
  const finite = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null)
  const percent = finite(input.gpu)
  function temperature(v: unknown) {
    const t = finite(v)
    return t !== null && t >= -10 && t <= 125 ? Math.round(t * 10) / 10 : null
  }
  function clock(v: unknown) {
    const n = finite(v)
    return n !== null && n > 0 && n <= 12000 ? Math.round(n) : null
  }
  return {
    cpu,
    gpu: percent === null || percent < 0 ? null : Math.round(Math.min(100, percent)),
    cpuTemp: temperature(input.cpuTemp),
    gpuTemp: temperature(input.gpuTemp),
    cpuMHz: clock(input.cpuMHz),
    gpuMHz: clock(input.gpuMHz),
  }
}

const reader = new WindowsMetricsProcess()
const packageReader = new PackageReader()
let previousCpu: CpuTimes | undefined
let foregroundRequest: Promise<string> | null = null
let cachedForeground = { time: 0, name: '' }
let generation = 0

export async function foreground(): Promise<string> {
  if (process.argv.includes('--smoke') || process.platform !== 'win32') return ''
  if (foregroundRequest) return foregroundRequest
  if (Date.now() - cachedForeground.time < 700) return cachedForeground.name
  const version = generation
  const request = reader.query('foreground').then((value) => {
    const name = processBaseName(value)
    if (version === generation) cachedForeground = { time: Date.now(), name }
    return name
  })
  foregroundRequest = request
  try {
    return await request
  } finally {
    if (foregroundRequest === request) foregroundRequest = null
  }
}

export type SystemDevices = { cpu: string; gpu: string; led: string; lcd: string }

export function normalizeDevices(value: unknown): SystemDevices {
  const input = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>
  const name = (value: unknown) =>
    typeof value === 'string'
      ? value
          .replace(/[\x00-\x1f\x7f]/g, '')
          .trim()
          .slice(0, 128)
      : ''
  const ids = new Set(Array.isArray(input.ids) ? input.ids.map((id) => name(id).toUpperCase()) : [])
  return {
    cpu: name(input.cpu),
    gpu: name(input.gpu),
    led: ids.has('USB\\VID_1A86&PID_8042&REV_3000') ? 'Jungle Leopard 8042' : '',
    lcd: ids.has('USB\\VID_87AD&PID_70DB') ? 'Wonder Vision' : '',
  }
}

export async function systemDevices(): Promise<SystemDevices> {
  if (process.argv.includes('--smoke')) return normalizeDevices(null)
  return normalizeDevices(await reader.query('devices'))
}

export function parseNvidia(csv: string) {
  const [load, temp, clock] = csv
    .trim()
    .split(/\r?\n/, 1)[0]
    .split(',')
    .map((s) => {
      const token = s.trim()
      return /^\d+(?:\.\d+)?$/.test(token) ? Number(token) : null
    })
  const { gpu, gpuTemp, gpuMHz } = normalizeMetrics({ gpu: load, gpuTemp: temp, gpuMHz: clock }, null)
  return { gpu, gpuTemp, gpuMHz }
}

function nvidiaMetrics(): Promise<ReturnType<typeof parseNvidia>> {
  const exe = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'nvidia-smi.exe')
  return new Promise((resolve) => {
    execFile(
      exe,
      [
        '--query-gpu=utilization.gpu,temperature.gpu,clocks.current.graphics',
        '--format=csv,noheader,nounits',
      ],
      { windowsHide: true, encoding: 'utf8', timeout: 2500, maxBuffer: 8192 },
      (error, stdout) => {
        resolve(parseNvidia(error ? '' : stdout))
      },
    )
  })
}

export function mergeSensors(
  raw: unknown,
  cpu: number | null,
  leopard: Awaited<ReturnType<typeof readLeopard>>,
): Metrics {
  const sample = normalizeMetrics(raw, cpu)
  if (leopard)
    return {
      ...sample,
      cpuTemp: leopard.cpuTemp,
      cpuMHz: leopard.cpuMHz ?? sample.cpuMHz,
      cpuSource: 'Jungle Leopard',
    }
  const source = (raw as { cpuSource?: string } | null)?.cpuSource
  if (
    sample.cpuTemp !== null &&
    source &&
    ['TRCC', 'ACPI', 'MSI Afterburner', 'LibreHardwareMonitor', 'OpenHardwareMonitor'].includes(source)
  )
    sample.cpuSource = source
  return sample
}

export function applyPackage(sample: Metrics, reading: CpuReading): Metrics {
  if (reading.state !== 'ready') return { ...sample, cpuReader: reading.state }
  return {
    ...sample,
    cpuTemp: reading.temperature,
    cpuSource: 'Luma · Intel CPU Package',
    cpuReader: 'ready',
  }
}

export async function systemMetrics(): Promise<Metrics> {
  if (process.argv.includes('--smoke')) return { ...emptyMetrics }
  const version = generation
  const now = cpuTimes()
  const cpu = previousCpu ? cpuLoad(previousCpu, now) : null
  previousCpu = now
  if (process.platform !== 'win32') return normalizeMetrics(null, cpu)
  const [nvidia, local] = await Promise.all([nvidiaMetrics(), packageReader.sample()])
  if (generation !== version) return { ...emptyMetrics }
  const needsFallback = Object.values(nvidia).some((v) => v === null)
  const raw = await reader.query(
    local.state === 'ready'
      ? needsFallback
        ? 'nativeGpu'
        : 'native'
      : needsFallback
        ? 'metricsGpu'
        : 'metrics',
  )
  const leopard = await readLeopard((raw as { leopard?: unknown } | null)?.leopard)
  if (generation !== version) return { ...emptyMetrics }
  const sample = applyPackage(mergeSensors(raw, cpu, leopard), local)
  return {
    ...sample,
    gpu: nvidia.gpu ?? sample.gpu,
    gpuMHz: nvidia.gpuMHz ?? sample.gpuMHz,
    gpuTemp: nvidia.gpuTemp ?? sample.gpuTemp,
  }
}

export function stopWindowsMetrics(): void {
  generation++
  reader.stop()
  packageReader.stop()
  cachedForeground = { name: '', time: 0 }
  foregroundRequest = null
  previousCpu = undefined
}
