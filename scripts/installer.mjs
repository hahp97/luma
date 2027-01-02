import { execFileSync } from 'node:child_process'
import { readdirSync, writeFileSync, existsSync, renameSync } from 'node:fs'
import { createHash } from 'node:crypto'
import path from 'node:path'
import { wixTools } from './windows-deps.mjs'

const xml = (s) =>
  s.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const key = (s) => 'L' + createHash('sha256').update(s.toLowerCase()).digest('hex').slice(0, 28)
const helper = 'resources/app/services/runtime/sensor/LumaCpu.exe'

// Standard MSI service lifecycle. Only local interactive users can query/start
// this service. The packaged executable accepts no external service parameters.
const service = `
<ServiceInstall Id="CpuService" Name="LumaCpu" DisplayName="Luma CPU temperature"
 Description="Publishes one Intel CPU temperature reading at a time to local sessions. Stops when idle."
 Type="ownProcess" Start="demand" ErrorControl="normal" Vital="yes" Arguments="--service">
  <PermissionEx Sddl="D:P(A;;GA;;;SY)(A;;GA;;;BA)(A;;LCRPRC;;;IU)" />
  <ServiceConfig OnInstall="yes" OnReinstall="yes">
    <RequiredPrivilege>SeChangeNotifyPrivilege</RequiredPrivilege>
  </ServiceConfig>
</ServiceInstall>
<ServiceControl Id="RemoveCpuService" Name="LumaCpu" Stop="both" Remove="uninstall" Wait="yes"/>`
const shortcuts = `
<Shortcut Id="StartLuma" Directory="ProgramMenuFolder" Name="Luma" WorkingDirectory="LumaDir"
 Advertise="yes" Icon="LumaIcon.exe" IconIndex="0" />
`
const preferences = `
<Component Id="DesktopLink" Win64="yes" Guid="*">
  <Shortcut Id="DesktopLuma" Directory="DesktopFolder" Name="Luma" WorkingDirectory="LumaDir"
    Target="[LumaDir]Luma.exe" Icon="LumaIcon.exe" IconIndex="0" />
  <RegistryValue Root="HKCU" Key="Software\\Luma\\Setup" Name="DesktopIcon" Type="integer" Value="1" KeyPath="yes" />
</Component>
<Component Id="LaunchAtLogin" Win64="yes" Guid="*">
  <RegistryValue Root="HKCU" Key="Software\\Microsoft\\Windows\\CurrentVersion\\Run" Name="Luma"
    Type="string" Value="&quot;[LumaDir]Luma.exe&quot; --luma-login" KeyPath="yes" />
</Component>`

function files(root, relative = '') {
  return readdirSync(path.join(root, relative), { withFileTypes: true })
    .map((item) => {
      const filename = path.posix.join(relative, item.name)
      const id = key(filename)
      if (item.isDirectory())
        return `<Directory Id="D${id}" Name="${xml(item.name)}">${files(root, filename)}</Directory>`
      if (!item.isFile()) throw Error('Unexpected package entry ' + filename)
      const file = filename === 'Luma.exe' ? 'LumaExe' : 'F' + id
      return `<Component Id="C${id}" Win64="yes" Guid="*">
      <File Id="${file}" Source="${xml(path.resolve(root, filename))}" KeyPath="yes">${file === 'LumaExe' ? shortcuts : ''}</File>
      ${filename === helper ? service : ''}
    </Component>`
    })
    .join('\n')
}

export function createInstaller(dir, output, version) {
  const tools = wixTools()
  const build = path.dirname(tools)
  const name = 'Luma-Setup-' + version + '-x64'
  if (!existsSync(path.join(dir, helper))) throw Error('Missing CPU helper')
  const notes = path.join(build, 'installation.rtf')
  writeFileSync(
    notes,
    String.raw`{\rtf1\ansi\deff0{\fonttbl{\f0 Segoe UI;}}\f0\fs20
\b Luma for Windows x64\b0\par
Install Luma for all users and add a Start menu shortcut. Close Luma before upgrading. Your work stays in your Windows profile.\par\par
\b CPU temperature\b0\par
Setup registers a local on-demand service for Intel CPU temperature. It stops when idle. The MSI does not install a driver. LumaSetup.exe offers the optional signed PawnIO installer separately.\par\par
\b Device control\b0\par
LED and LCD outputs are off at launch. Luma sends no fan-speed, PWM or pump commands. Exit the corresponding vendor app before enabling USB output.\par\par
The app includes third-party software. License notices are included in the installation directory.}`,
  )
  const components = files(dir)
  const definition = `<?xml version="1.0" encoding="utf-8"?>
<Wix xmlns="http://schemas.microsoft.com/wix/2006/wi">
<Product Id="*" UpgradeCode="870BAAFD-5F58-45A7-AE65-0E1E648C4A93" Name="Luma" Manufacturer="Huy Nguyen" Language="1033" Version="${version}">
 <Package InstallerVersion="500" Compressed="yes" InstallScope="perMachine" Platform="x64" Description="Luma LED and LCD Studio"/>
 <MajorUpgrade Schedule="afterInstallInitialize" DowngradeErrorMessage="A newer version of Luma is installed."/>
 <MediaTemplate EmbedCab="yes" CompressionLevel="mszip" />
 <Property Id="LUMA_WINDOWS"><RegistrySearch Id="WinBuild" Root="HKLM" Key="SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion" Name="CurrentBuildNumber" Type="raw" Win64="yes"/></Property>
 <Condition Message="Luma needs 64-bit Windows 10 or later.">Installed OR (VersionNT64 AND 10240 &lt;= LUMA_WINDOWS)</Condition>
 <Property Id="LUMA_NET"><RegistrySearch Id="NetRelease" Root="HKLM" Key="SOFTWARE\\Microsoft\\NET Framework Setup\\NDP\\v4\\Full" Name="Release" Type="raw" Win64="yes"/></Property>
 <Condition Message="Luma needs .NET Framework 4.7.2 or later.">Installed OR LUMA_NET &gt;= "#461808"</Condition>
 <Property Id="ARPPRODUCTICON" Value="LumaIcon.exe" />
 <Property Id="ARPURLINFOABOUT" Value="https://github.com/hahp97/luma" />
 <Icon Id="LumaIcon.exe" SourceFile="${xml(path.resolve('assets/luma.ico'))}" />
 <Directory Id="TARGETDIR" Name="SourceDir">
   <Directory Id="ProgramFiles64Folder">
     <Directory Id="LumaDir" Name="Luma">${components}${preferences}</Directory>
   </Directory>
   <Directory Id="ProgramMenuFolder" />
   <Directory Id="DesktopFolder" />
 </Directory>
 <Feature Id="LumaDesktop" Title="Luma" Level="1">
   ${[...components.matchAll(/<Component Id="(\w+)"/g)].map((m) => '<ComponentRef Id="' + m[1] + '"/>').join('\n')}
 </Feature>
 <Feature Id="DesktopIcon" Title="Desktop shortcut" Level="1"><ComponentRef Id="DesktopLink"/></Feature>
 <Feature Id="Login" Title="Launch at login" Level="200"><ComponentRef Id="LaunchAtLogin"/></Feature>
 <UIRef Id="WixUI_Minimal"/>
 <WixVariable Id="WixUILicenseRtf" Value="${xml(notes)}"/>
</Product>
</Wix>`
  const file = path.join(build, name)
  writeFileSync(file + '.wxs', definition)
  function run(tool, args) {
    execFileSync(path.join(tools, tool + '.exe'), ['-nologo', ...args], {
      stdio: 'inherit',
      windowsHide: true,
      cwd: build,
    })
  }
  run('candle', ['-arch', 'x64', '-out', file + '.wixobj', file + '.wxs'])
  run('light', [
    '-ext',
    path.join(tools, 'WixUIExtension.dll'),
    '-cultures:en-us',
    '-out',
    file + '.msi',
    file + '.wixobj',
  ])
  const final = path.join(output, name + '.msi')
  renameSync(file + '.msi', final)
  console.log(final)
}
