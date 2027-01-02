# Standalone CPU temperature on Windows

**Proposed for 0.13.** A user opens Luma, sees a live CPU temperature on Overview and can place the same reading on a Wonder Vision display. Once set up, this works with Jungle Leopard Display, TRCC, MSI Afterburner, HWiNFO and the LibreHardwareMonitor desktop app all closed.

## Why the vendor approach needs a different library

On the tested PC, the vendor utilities run separate sensor processes backed by HWiNFO. Luma 0.12 reads their published samples without opening a hardware monitoring driver. Closing both utilities can remove the last temperature source. GPU monitoring and CPU utilization can still work independently.

The [HWiNFO SDK](https://www.hwinfo.com/sdk/) provides an embeddable sensor API. The publisher restricts it to eligible businesses with a project specification and excludes open-source projects. [A Pro license does not include the SDK](https://www.hwinfo.com/forum/threads/sdk.10694/). Do not copy, redistribute, load or launch components from vendor installations. Revisit that SDK only for a separately authorized product if the publisher explicitly approves the project and its distribution model.

## Proposed design

1. **Prove CPU-only access first.** Use the [LibreHardwareMonitorLib NuGet package](https://www.nuget.org/packages/LibreHardwareMonitorLib/0.9.6) in a small Windows x64 C# helper bundled with Luma. Pin the tested version and its dependencies. Enable only CPU sensors. Read the Intel CPU Package temperature by sensor type and name. Exclude distance to TjMax, per-core peaks and unnamed ACPI zones. Test the Core i5-14400F first. Validate AMD package readings separately before claiming support.
2. **Make prerequisites explicit.** The [Intel backend in 0.9.6](https://github.com/LibreHardwareMonitor/LibreHardwareMonitor/blob/v0.9.6/LibreHardwareMonitorLib/Hardware/Cpu/IntelCpu.cs) uses PawnIO. Verify the required version, driver status and permissions in a clean Windows environment. If necessary, offer an optional setup step for the [official signed PawnIO driver](https://pawnio.eu/). Explain the change and request consent before any installation. Never silently install a driver, disable Windows protections or elevate Electron. Check [MPL 2.0 and third-party notices](https://github.com/LibreHardwareMonitor/LibreHardwareMonitor#license), source availability and redistribution terms before packaging.
3. **Keep access narrow.** Start a single Luma-owned helper on demand. Try normal permissions first. If the driver requires elevation, evaluate an explicitly installed, signed, least-privileged service with a local read-only interface and a restricted client ACL. Prove that the installed build can restart without repeated elevation prompts. The portable build must still work in preview mode if setup is skipped. No arbitrary commands, register writes, motherboard or fan control, pump control, LED or LCD handles.
4. **Use one sample for both views.** Publish a bounded, versioned message containing a timestamp, source, sensor label, temperature in °C, optional core clock in MHz and status. Poll about once every two seconds, independently of the 24 FPS renderer. Validate in `services/runtime/src/desktopSensors.ts`. Prefer fresh local package samples, then use existing read-only providers. Drop stale readings after 15 seconds. Preserve the existing GPU path. Overview and LCD widgets consume the same snapshot.
5. **Handle faults without interrupting lighting.** Close handles on suspend and quit. Recheck access after resume, back off after failures and keep USB sessions independent of sensor availability. Show the source in the existing CPU info panel. For missing access, explain the next step there. Show a dash for unknown temperatures. Never launch a vendor application.

## Release checks

- First run, declined setup, unavailable driver, missing permission, malformed data, stalled reader, helper crash, sleep and resume all leave the UI responsive. Test fallback and recovery with synthetic samples.
- On the test PC, exit all external sensor apps and verify their publishers have stopped. Start only Luma. Confirm fresh, changing CPU Package readings on Overview and in the LCD preview. Restart Windows and repeat. Compare the same sensor with a trusted reference during a separate check at idle and under ordinary load.
- Verify package signing, uninstall behavior and license notices. Preserve any pre-existing driver installation. Keep LED and LCD outputs disabled during sensor tests. Test physical display output separately when requested.
- Ship standalone monitoring only after the all-apps-closed test passes. A driver or permission requirement is still possible even though the user needs no other desktop app.
