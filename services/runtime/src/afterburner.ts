// Layout from the MSI Afterburner SDK, MAHMSharedMemory.h v2 (monitoring only).
// Read the aggregate CPU temperature in Celsius. Per-core and GPU rows are separate sources.
export const afterburnerSource = String.raw`
function Get-MahmTemperature($view) {
  if ($view.Capacity -lt 32 -or $view.ReadUInt32(0) -ne 0x4D41484D -or $view.ReadUInt32(4) -lt 0x20000) {return}
  $header = [long]$view.ReadUInt32(8)
  $count = [long]$view.ReadUInt32(12)
  $stride = [long]$view.ReadUInt32(16)
  $stamp = $view.ReadInt32(20)
  $age = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds() - $stamp
  if ($header -lt 32 -or $count -gt 4096 -or $stride -lt 1324 -or $header+$count*$stride -gt $view.Capacity -or $age -lt -2 -or $age -ge 15) {return}
  for ($i=0; $i -lt $count; $i++) {
    $offset = $header+$i*$stride
    if ($view.ReadUInt32($offset+1320) -ne 0x80) {continue}
    $name = New-Object byte[] 260
    [void]$view.ReadArray($offset,$name,0,260)
    if ([Text.Encoding]::ASCII.GetString($name).Split([char]0)[0] -ne 'CPU temperature') {continue}
    $value = $view.ReadSingle($offset+1300)
    if ($value -gt 0 -and $value -le 125 -and $view.ReadInt32(20) -eq $stamp) {return $value}
  }
}
function Read-Afterburner($result) {
  if (!(Get-Process -Name MSIAfterburner -ErrorAction SilentlyContinue)) {return}
  $map = [IO.MemoryMappedFiles.MemoryMappedFile]::OpenExisting('MAHMSharedMemory', 'Read')
  try {
    $view = $map.CreateViewAccessor(0,0,'Read')
    try { $temp = Get-MahmTemperature $view } finally { $view.Dispose() }
  } finally { $map.Dispose() }
  if ($null -ne $temp) {
    $result.cpuTemp = $temp
    $result.cpuSource = 'MSI Afterburner'
  }
}
`
