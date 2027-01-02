# CPU temperature on Windows

Luma 0.13 includes a CPU package reader for Intel systems. Overview and LCD widgets use the same sample. The direct reader requires the Luma MSI and the [signed PawnIO driver](https://pawnio.eu/). Neither the LibreHardwareMonitor desktop application nor any vendor monitoring application needs to run for this path.

## Setup and status

1. Close Luma and run **LumaSetup.exe**. On Intel PCs without PawnIO, select **Intel CPU temperature**. This local build is unsigned. Its embedded MSI registers the **Luma CPU temperature** service for manual start.
2. Choose **Install**. If selected and still needed, the bundled official PawnIO installer opens after Luma is installed. Keep the signed edition and its default protections. Restart Windows if requested. If you cancel this step, you can install PawnIO later. Existing driver installations are left alone.
3. Open Luma normally. Select the info icon beside **Overview → CPU temperature**. Look for **Luma · Intel CPU Package**.
4. To preview the same value on a screen, open **LCD screen → Widgets** and add **CPU temperature**. You can leave USB output off.

| Reader status | Next step |
| --- | --- |
| Ready | Confirm that the current source is Luma and the temperature refreshes. |
| Driver missing | Follow the PawnIO link in the info panel. The app automatically retries after a short delay. |
| Setup required | Run the MSI. The portable package does not register a service. |
| Access denied | Use **Repair** in the MSI and check that local policy allows the service to run. |
| Reading unavailable | Check the driver installation and support for the Intel package sensor. |
| Unsupported CPU | Use an existing sensor provider. AMD package readings have not been implemented in this backend. |
| Offline | Luma retries automatically. If the issue persists, close Luma and try **Repair**. |

When the built-in reader has no valid result, Luma checks existing providers. The source name in Overview identifies which provider supplied the number. A dash indicates missing data. A temperature from another provider does not confirm that standalone monitoring works.

## Data flow

- The unelevated Electron main process starts a local client. The client checks for Intel hardware, PawnIO and the registered service before requesting a sample. Monitoring is independent of USB output and the lighting frame rate.
- Windows starts `LumaCpu` on demand under LocalSystem. The [PawnIO device permissions](https://github.com/namazso/PawnIO/blob/master/PawnIO/PawnIO.inf.in) restrict access. The MSI requests only the change-notify privilege and grants interactive users permission to query status, read permissions and start the service. The service exits after about 18 seconds without a connection.
- The service uses the Intel module in [LibreHardwareMonitorLib 0.9.6](https://www.nuget.org/packages/LibreHardwareMonitorLib/0.9.6). It reads the temperature target and package thermal status, checks validity and subtracts the reported distance from the target, following the [Intel package reader](https://github.com/LibreHardwareMonitor/LibreHardwareMonitor/blob/v0.9.6/LibreHardwareMonitorLib/Hardware/Cpu/IntelCpu.cs). It never takes a register address from a client, writes a register or opens a fan, pump or USB controller.
- A local one-way named pipe returns a version, UTC timestamp and one temperature or status. The service caches samples for one second. Luma checks metrics about every 2.5 seconds, limits the client request to four seconds and rejects stale samples at 15 seconds. The client closes when monitoring stops. Failed reads use a retry delay.
- The package includes the unmodified library, its source link, notices and dependencies under `resources/app/services/runtime/sensor`. Build scripts verify pinned SHA-256 hashes. No HWiNFO SDK or vendor executable is redistributed.

## Verification

The automated suite exercises decoding, pipe I/O with synthetic data, stale and malformed samples, process failure, fallback, recovery and the Overview states. `--smoke` uses virtual devices. `--sensors-only` reads the available sources and keeps USB output disabled.

**Hardware validation pending.** On the Core i5-14400F test machine without PawnIO, the app detects the missing driver and can display an existing fallback source. Before distributing a signed build, validate the installed service privileges and its start, idle stop, resume and uninstall behavior. With all external monitoring apps closed, verify fresh package readings in both views and repeat after reboot. Compare the same sensor with a trusted reference in a separate session. Confirm that uninstalling Luma preserves PawnIO and user data.
