# Luma

**One desktop app for addressable RGB lighting and LCD displays.** Build fans and cable covers from lighting zones, arrange them on a canvas and animate them with the Rust renderer. Switch tabs to edit a screen while your lighting plays.

**Version 0.13.1 · Windows x64 installer · Optional USB output · English and Vietnamese**

Luma starts in preview mode. LED and LCD outputs are independent and must be started manually. The Fan module only simulates fan curves. The physical bridge sends RGB or LCD frames and has no PWM, pump, firmware or fan-speed commands.

![Luma overview in preview mode](docs/overview.png)

## Install Luma on Windows

[**Download LumaSetup.exe for Windows x64**](https://github.com/hahp97/luma/releases/download/v0.13.1/LumaSetup.exe)

The installer includes Luma and the optional signed [PawnIO 2.2.0 installer](https://github.com/namazso/PawnIO.Setup/releases/tag/2.2.0). Both can be installed offline. The Luma installer is unsigned. See [Build from source](#build-from-source) to create it.

1. On Windows 10 or 11 x64 with .NET Framework 4.7.2 or later, quit Luma and double-click **LumaSetup.exe**. Choose whether to create a desktop shortcut and launch Luma at sign-in.
2. To read Intel CPU temperature without another monitoring app, select **Intel CPU temperature**. Setup skips the driver if it detects an existing installation or an unsupported processor.
3. Choose **Install** and approve the Windows prompt. Luma installs first, including its on-demand CPU service. If you opted in, confirm the official signed edition in the PawnIO window. Keep signature checks enabled. Canceling this step leaves Luma available for LED and LCD editing.
4. Open **Overview → CPU temperature → ⓘ**. **Luma · Intel CPU Package** indicates a direct reading. See [hardware validation status](docs/standalone-cpu-temperature.md#verification).

![Luma Setup with optional Intel temperature monitoring](docs/luma-setup.png)

Remove Luma through **Settings → Apps**. Uninstalling Luma leaves PawnIO and your personal data in place.

## Find a control

| Tab | What you can do |
| --- | --- |
| Overview | See recognized devices, CPU and GPU names, temperature, clock speed and load. |
| LED layout | Place fans and cable covers, select LEDs and preview colors. |
| Effects | Set LED brightness, pick a preset or edit layers, keyframes and scenes. |
| LCD screen | Drop a local file, choose a layout and add live readings. |
| Connections | Start or stop the hub, choose an FPS target and map the sixth port. Expand Advanced for virtual diagnostics. |
| Customize | Build a device, map its LED order and reuse templates. |

**Effects → LED brightness** sets all six ports from 0 to 100%, including hand-painted colors on port 6. The preview updates as you drag. The same slider controls live LEDs while connected. LCD brightness is independent.

When you start Luma, the first LED connection uses at most 5% unless you move the slider in Effects. Check the percentage on **Send to LEDs** before connecting. A failed connection leaves the preview unchanged.

![Brightness at the top of the Effects panel](docs/effects-brightness.png)

## Windows hardware output

Close the corresponding vendor utility from the tray before connecting. Stop output before restarting vendor software. Sessions end on suspend, screen lock, disconnect or application exit. A window hidden in the tray may continue output.

- **Connections → Send to LEDs** opens one Jungle Leopard 1A86:8042 rev 3000 controller. This build requires the installed Jungle Leopard Display profile for the tested 1.2 controller with 60, 20, 120, 20, 60 and 88 LEDs. Start at 5%. Ports 1–5 take the current lighting frame, including previews. Port 6 mirrors a selected source strip scaled to 88 LEDs or accepts manual colors. This separate port is outside the five-port layout editor. Stop may leave the last color visible. The virtual receivers A/B do not open real ports.
- **LCD screen → Send to LCD** targets one WinUSB 87AD:70DB device with PM 64 and SUB 1. It fits the canvas into a 1600 × 720 JPEG stream with 180° rotation by default. Playback continues when you change tabs. Stop active outputs from the sidebar. The FPS selector limits output. Actual throughput depends on rendering and USB latency.
- See the [verified setup and limitations](docs/leopard-connection-plan.md). The Windows build uses the system .NET Framework 4.x C# compiler and a separate USB bridge. The archive includes this helper.

## Desktop and workspace profiles

Use the tray menu to opt into launch at login, close to tray or minimize to tray. **Quit Luma** stops background operation. In **Settings**, save, restore, export or import a workspace containing your layout, scene, brightness, LCD profiles and scene links. Rules can switch profiles at a local time, on a virtual PC event or when a named app gains focus. Rules run while Luma is open, including when minimized. They do not start USB sessions. An active output will reflect changes to the scene. Keep original video files for relinking.

**Sensor availability.** Windows identifies the CPU, GPU and supported USB profiles. USB names in Overview indicate a matching hardware ID. A separate check runs before each physical session. Luma reads NVIDIA data with `nvidia-smi` when available. Click the info icon next to CPU temperature to see its source. Luma can read existing Jungle Leopard Display and TRCC sensor feeds, MSI Afterburner monitoring data, LibreHardwareMonitor or OpenHardwareMonitor via WMI, and explicitly named thermal zones. CPU clock is the mean of reported core clocks or an estimate from Windows performance counters. A dash indicates an unavailable reading.

**Using the LCD with CPU temperature.** Overview and the LCD widget share one temperature sample. Luma prefers a fresh Intel package reading, falling back to existing sources if necessary. Exit TRCC before starting direct LCD playback. Exit Jungle Leopard Display before enabling LED output. Leave both outputs off when testing the sensor. See [CPU temperature setup and verification](docs/standalone-cpu-temperature.md) for the current hardware validation status.

![Afterglow playing across ten virtual fans in Luma Studio](docs/afterglow.png)

## LCD Studio

Open **LCD screen** in the sidebar and import [Midnight](docs/Midnight.luma-lcd.json). Use **Layout** to choose a dashboard, clock, text or photo layout. Try the eight canvas sizes from 240 × 240 to 2400 × 1080 and rotate the canvas to check portrait layouts. The clock follows local time. Automated smoke tests use synthetic metrics.

![Midnight dashboard in LCD Studio](docs/lcd-studio.png)

Open **Widgets** and choose text, a clock or a CPU or GPU reading. Use **Add layer** to insert another. Select a layer on the display or in the list. The highlighted row and the outlined item on the display refer to the same layer.

**Edit layer** changes the selected layer's content, size, color and backdrop. Drag it in the preview or expand **Position** for fine adjustments and grid snapping. **Adjust** contains framing, accent sync and scene links.

![Editing a text layer above a clock in LCD Studio](docs/lcd-layers.png)

- Adjust brightness and accent color, or sync the accent with the virtual lighting.
- Load a local PNG, JPEG or WebP image and choose how it fits the screen.
- Save up to 12 named profiles within local storage limits. A JSON export includes the profile's embedded picture. Review it before sharing.
- Export a PNG at the chosen pixel dimensions. The PNG export is independent of USB streaming.

### Edit a video and follow a lighting scene

1. Select **Add local video / GIF** or drop a file on the upload area. Try [Orbit](docs/Orbit.webm). Supported MP4 and WebM files can be 0.1 seconds to one hour long, up to 256 MiB and 8,294,400 pixels per frame. Luma converts animated GIFs to a silent local WebM in real time. GIFs support up to 64 MiB, 60 seconds, 3,000 frames and a 4,096-pixel maximum edge within the same pixel budget. Transparent areas use black. Conversion can slightly change frame timing.
2. Scrub the preview, set **In** and **Out** in seconds, choose 0.5× to 2× and toggle **Loop**. Adjust **Fill** or **Fit**, zoom and the X/Y framing controls. Choose **Video** for the clip alone or select a layout to draw a dashboard, text or clock over it.
3. For a live accent, enable **Sync LED** in an overlay layout, then select a virtual port and LED. Save a named profile. In the Studio section of the LCD controls, link this profile to the current scene. Restarting the LCD editor, switching to that scene or starting playback recalls the saved profile. Save any changes before these actions. Links use scene names, so give different scenes distinct names.
4. Turn on **Studio** by the video timeline to follow scene playback and seeking. Switch between **Effects** and **LCD screen** without opening a new window. The video keeps its playhead and trim settings.
5. Choose **WebM** to encode one silent pass of the trimmed composition at 24 FPS. Export uses a dedicated decoder and a VP8 encoder. Rendering time depends on the machine and canvas size. Clips can run up to five minutes after speed adjustment, with a 384 MiB encoded data limit. Wait for the save prompt before closing Luma. **Export PNG** captures the displayed frame.

![Wonder Vision with a video background and a two-panel overlay](docs/wonder-video.png)

Luma stores a local copy of imported video in IndexedDB. A profile JSON includes a clip ID, file name and edit settings. To use it on another computer, transfer the original video separately and use **Relink**. **Clear unused videos** removes copies unreferenced by saved profiles or the current draft. Keep the original file if you intend to use an exported JSON again.

### Thermalright Wonder Vision

Choose **LCD screen → Wonder Vision** to adapt the current draft, or import [Wonder Vision](docs/Wonder-Vision.luma-lcd.json) for a clean start. The preset uses the 2400 × 1080 resolution listed by Thermalright for the [360 UB](https://www.thermalright.com/product/wonder-vision-360-ub-argb-white/) and [360 Turbo](https://www.thermalright.com/product/wonder-vision-360-turbo-argb-black/).

![Dual panel canvas with simulated CPU readings and a local clock](docs/wonder-vision.png)

**Dual panel** places CPU readings on one side and a clock on the other. Adjust **Split** between 35% and 65% to keep content clear of the bend. The midpoint is a starting value, not a measured hardware boundary. **Swap sides** reverses the panels. Rotation stacks them vertically. Export a full-resolution PNG or a reusable Luma JSON profile. LCD preview resolution and USB transport resolution are independent.

### Rehearse a Leopard connection

In **Connections → Advanced → Leopard connection rehearsal**, select a scenario. The known profile steps through identification, exclusive ownership, a static color at 5% and 12, 18 and 24 FPS. Try a busy vendor utility, an ambiguous device, an unknown revision or an unavailable lock to see why a session would stop. Simulate a lost connection to test manual recovery. The exercise calculates byte counts independently of the running virtual hub.

Use the separate USB controls above for physical output.

## First launch

The installer places Luma and the **Samples** directory in **%ProgramFiles%\\Luma**. Settings and scenes are stored in **%APPDATA%\\Luma** for each Windows user.

The interface starts in Vietnamese. Select **English** in the sidebar to switch all tabs. Select **Tiếng Việt** to switch back. Luma remembers the choice locally. The Vietnamese menu names below follow the default language.

Open **Hiệu ứng → Cảnh → Nhập JSON**, select **Samples/Afterglow.luma-scene.json**, then **Mở cảnh**. Select the **Horizon** layer, open **Designer** and select the middle diamond to edit the warm palette at eight seconds. Use **Lưu** to save the scene locally.

The optional portable build stores data next to the executable in **Data**. The development workspace also has a separate profile. Use JSON export and import to move scenes between profiles. Luma does not migrate local data automatically.

## Build from source

Use Node.js 22.12+ or 24+, pnpm 10.32.1, and stable Rust with a platform linker. On Windows, the MSVC toolchain requires the Visual Studio C++ Build Tools. The GNU toolchain requires compatible binutils.

```sh
git clone https://github.com/hahp97/luma.git
cd luma
pnpm install --frozen-lockfile
pnpm dev
```

On Windows x64, run `pnpm installer` to create `dist/LumaSetup.exe`. The build needs the .NET Framework compiler, Windows PowerShell, `curl.exe`, `tar.exe` and Windows Installer. The first build fetches pinned libraries, notices, WiX 3.14.1 and the [original PawnIO installer](https://github.com/a1ive/nwinfo/issues/86). It checks SHA-256 digests and verifies the PawnIO Authenticode signature and signer before embedding the unmodified installer.

The build checks the embedded files and renders both languages for four detection states without launching either installer. Run `./tests/setup-options.ps1` in PowerShell to check the Windows Installer feature selections. Use `pnpm msi` for the app-only MSI or `pnpm portable` for the ZIP without service installation.

After the first build, run `pnpm start` to open Overview or `pnpm start --app=studio` to launch Studio directly. The optional Windows launcher `luma.cmd` uses the local toolchain under `.tools` when available. The repository excludes that toolchain and all generated binaries.

## Try a scene

![Fan Collection comparing Chase Alt at 24 and 60 FPS in Studio](docs/fan-collection.png)

1. Open **Effects → Fan Collection**. Choose **Chase Alt** and compare the same animation at 24 FPS and a second sample rate. This four-second preview uses a reference ring of 24 LEDs. It leaves the live scene untouched.
2. Select **Áp dụng** to play the preset on your layout. Use the layer inspector to adjust color, speed, direction, blend mode, and target. Choose an individual LED, zone, fan, group, or the entire layout.
3. Open **Kết nối → Nâng cao**. Select **Chuyển sang chờ → Nhận quyền LED** to start an exclusive session with the emulator. Compare the incoming strips with your layout.
4. Select **Nhả quyền** to end the simulated session. Studio can continue to play while you edit another tab.

## Effect Designer

![Editing a gradient keyframe over a second layer in Studio](docs/effect-designer.png)

Open **Effects → Designer**. Try [Afterglow](docs/Afterglow.luma-scene.json) from the scene library or build your own scene.

1. Select **Lớp gradient** to add a moving color layer over the current scene. It inherits the selected layer's target and path. Adjust its opacity and blend mode in the inspector.
2. Choose a palette or click the strip to insert a stop. Drag an interior stop or move it with the arrow keys. Select its color chip to recolor it. Each gradient supports 2–12 stops including the endpoints.
3. Seek to a time and select **Thêm mốc**. Choose a second time, add another keyframe and change its palette. Select a diamond to edit that keyframe. While playing, the strip edits the layer's base palette. Timeline controls still handle speed, opacity, delays and virtual power events.
4. Use **Chạy màu** to scroll the gradient along the layer's path. Choose Crossfade, Fade or Wipe to transition between keyframes. Save the scene or export it as JSON to keep the layers and keyframes together.

On an existing effect the gradient supplies the first color at each LED. Effects that generate their own colors may ignore it. For a pure gradient, use the dedicated gradient layer.

## Power cable covers

![Designer preview of a four-lane power cable cover](docs/cable-shape.png)

Open **Tạo thiết bị → Dây nguồn** and choose a starting layout. The connector name is a label for the cable. It does not determine the LED count. Luma never accesses the graphics card.

| Template | Lanes × LEDs | Independent addresses |
| --- | --- | --- |
| Main 24p | 4 × 15 | 60 |
| VGA 8p | 2 × 10 | 20 |
| VGA 16p | 3 × 16 | 48 |

With ten stock fans, the Main 24p and VGA 8p covers fill all 280 virtual addresses. Use **Chiều dài** to adjust the span. Choose **Uốn dây** to drag the two handles vertically or move them with the arrow keys. **Khôi phục đường cong** returns to the bend slider. Geometry changes preserve address order.

1. Open **Tạo thiết bị → Dây nguồn**. Set 1–12 lanes, 4–60 LEDs per lane, and the bend. The animated preview demonstrates a meteor trail. Switch to **LED View** to inspect address order.
2. Choose forward or serpentine wiring for separately addressed lanes. Parallel wiring mirrors the first lane, so a 4 × 15 cover consumes 15 addresses instead of 60. The phase offset applies only to independent lanes.
3. Choose **Thêm vào sơ đồ**. A cover must fit on one virtual port. If the layout shows a warning, assign a free range in **Thứ tự LED**. The default 60-address cover fits the stock layout.
4. Open **Effects → Fan Collection → Cables**. Apply **Meteor Rain**, **Ember Comet**, **Ion Express**, **Prism Stream**, **Stardust**, **Electric Current**, **Twin Surge**, or **Waterfall**. Switching cable presets replaces the cable preset layer and keeps the rest of the scene. You can also target individual lanes or LEDs.

![Meteor Rain layered over a ten-fan virtual layout in Studio](docs/cable-studio.png)

### Fan-to-cable effects

![Relay effect preview in Studio](docs/relay.png)

Open **Effects → Fan Collection → Relay** to try **Relay Comet**, **Return Pulse**, or **Circuit Storm**. These are full scenes. To keep your existing layers, set **Đường chạy → Quạt → Dây nguồn** on a path-based effect such as Meteor. By default, the route visits selected fan addresses first, then selected cable addresses. Each group follows port and address order. Turn the direction to 180° to reverse the motion. With only one group present, the effect runs on that group alone.

### Custom Relay routes

![Studio showing the numbered route through fans and power cable covers](docs/relay-route.png)

1. Select a Relay layer and open **Xếp thứ tự Relay** on the canvas. The numbered badges show the device order before the layer's direction is applied. Mirrored branches share a single stop with their source.
2. Click a device to bring it to the front. Use the arrows to move individual stops or sort by horizontal or vertical position. Select **⇄** to reverse the LED sequence on one device.
3. Select **Xong** and save the scene. Scene files and collection packs include the route for each layer. A custom route also sets the order for staggered timeline starts. The reset button restores the default order.

Routes use device IDs from the current layout. Missing or out-of-scope devices are skipped. Any newly eligible devices follow the saved stops in default order. Editing a route replaces its list with the devices currently in scope. Changing the route leaves virtual port assignments and address ranges intact.

### Reusable routes

![Reviewing a saved Relay route in Luma Studio](docs/route-library.png)

Open **Xếp thứ tự Relay → Tuyến đã lưu** on a Relay layer. Name the current route and select **Lưu tuyến**. The local library holds up to 24 named routes. Open another Relay scene and select a saved route to review its device assignments.

- Luma matches device IDs and types. For a different layout, select a fan or power cable cover of the same type in each row. Choose **Bỏ qua** to release an assignment before reusing it. The summary shows how many devices have a different LED count.
- **Áp dụng tuyến** changes the active layer's order and per-device direction. Unassigned devices in scope follow the matched devices in their current order. Colors, timing and port assignments stay intact. Use scene undo to revert the change.
- Export a saved route as JSON or try [Midnight Run](docs/Midnight-Run.relay.json) with **Nhập tuyến JSON**. This example uses placeholder IDs, so assign at least one row before applying. Imported previews leave the scene untouched. Save the applied route under a new name to keep it in the library.

In Monitor, **Kiểm tra giao thức** runs seven checks on disposable receivers. These cover packet fixtures, invalid input, both ownership orders, the 24 FPS limit, duplicate suppression, and timeout recovery. Passing these checks validates the emulator only. Hardware timing, wiring and vendor lock behavior remain unverified.

## Packet Lab

![Packet Lab highlighting the RGB bytes for LED 6 on port 3](docs/packet-lab.png)

To try the inspector without a session, open **Monitor → Packet Lab → Nhập JSON** and load the [Chase Alt sample](docs/Chase-Alt.leopard.json).

Play a scene and claim a virtual receiver in Monitor. Open **Packet Lab** to freeze a copy of the last 240 accepted frames on the selected hub. The live scene continues independently. Use the refresh button to take a new snapshot. A new claim starts a new recording on that receiver.

- Scrub the timeline or replay it at the recorded cadence. Average FPS uses the intervals between accepted frames. A static scene may have just one frame.
- Select an LED on any strip to highlight its three RGB bytes. LED labels start at 1 and byte offsets start at 0. The final byte is the XOR checksum.
- Use **Xuất JSON** to save a snapshot or **Nhập JSON** to inspect a Luma capture up to 512 KiB. Imported packets are validated in an isolated emulator. Playback never writes to a running hub.

This tool tests the simulated packet format. It cannot establish physical device compatibility, firmware behavior, or safe hardware timing.

## Lighting Designer

![LED layout in the main window](docs/led-layout.png)

**Fan Builder.** In **Tạo thiết bị**, choose a square or circular frame, 5–13 blades, and a hub radius. The **Ảnh** option restores the fixed reference photo. These appearance settings travel with fan templates. Changing the shell preserves LED addresses. Drag fans in **Sơ đồ LED** to snap to nearby edges and centers. Hold Alt during a drag to bypass snapping.

![Fan Builder with nine blades, illuminated rails and an infinity mirror](docs/fan-builder.png)

**Per-fan lighting.** In Studio, choose **Phạm vi → Vùng từng quạt** to target one zone on one fan. Use **Vùng** for that zone across all fans. Linked and mirrored branches still share the same underlying color.

### Build a timeline

1. Select a layer and click **Timeline** beside the transport controls. Click a track to pause and seek.
2. Select **+ Thêm mốc** to capture the current layer settings. Edit the two colors, opacity, and speed beside the timestamp. Click a diamond to revisit a keyframe. Each track supports 32 keyframes.
3. Choose **Crossfade** for a continuous blend, **Fade** for a dip to black on an isolated layer, or **Wipe** for a reveal in LED order. Set **Trễ** for a layer delay and **Lệch/quạt** for an offset between fans in address order. Both are measured in seconds.
4. Use **Luôn phát** for a repeating layer or assign a simulated PC event. Event-specific layers play alongside the base layers and replace the default transition for that event. Set the scene duration before adding delays. A keyframe delayed past the end of the loop will not play.

Try [First Light](docs/first-light.luma-scene.json) with the default layout. In **Hiệu ứng → Cảnh → Nhập JSON**, open the file and select **Mở cảnh**. Click **Bật PC** to see a five-second sequence with staggered hub lights, moving trails, and mirror highlights. **Tắt PC** fades the scene to black. These buttons operate inside Luma only.

### Compare two virtual hubs

In **Connections → Advanced**, claim **A** and **B** separately. Both receivers mirror the same five-strip stream. Each has independent ownership, frame limit, packet log, faults, latency, and bandwidth. For a quick comparison, leave A at 24 FPS, set B to 50 ms and 16 KiB/s, and play an animated scene. Disconnect B to check that A keeps receiving frames. The simulator applies latency and serialization time per RGB packet, with one in flight and one pending update per hub. This is a simulation, not a measurement of a physical controller.

![Virtual hubs A and B in Monitor with a 50 ms delay on hub B](docs/dual-hubs.png)

## Workspaces

| Workspace | Purpose |
| --- | --- |
| Device builder and LED layout | Create reusable fan templates, map zones, and position devices on the Field canvas. |
| Effects | Browse 53 presets, compose up to 16 layers from 25 effects, and preview simulated PC power events. |
| Connections → Advanced | Inspect RGB frames, traffic, dropped updates, and connection state. Simulate an occupied port, bad packet, timeout, or disconnect. |
| RGB | Assign colors directly to virtual ports and individual LEDs. |
| Settings → Fan simulator | Explore independent, shared, and first-channel PWM models. The values are simulated duty cycles. |
| LCD screen | Edit video and GIFs, connect lighting scenes and design virtual displays. Export WebM, JSON or PNG. |
| Overview | View hardware names, system readings and your LCD preview. |

### Mapping and calibration

In **Tạo thiết bị**, enable only the zones you need. Set LED counts, draw custom paths, reverse the order, or share addresses between zones. Add a template to **Sơ đồ LED** and assign a port and starting address. Each fan must fit within one port.

In **Thứ tự LED**, test the order with **Nháy thử**. A serial chain consumes consecutive addresses. Parallel and mirrored branches reuse their source addresses, with the latter reading them in reverse. Shared addresses always receive the same color. A probe temporarily overrides Field previews, Studio playback, and manual RGB output, in that order.

| Field shortcut | Action |
| --- | --- |
| V / B | Select or paint LEDs |
| Arrow keys / Shift + arrow keys | Move selected devices by 1 or 10 units |
| R / F | Rotate or flip |
| Space + drag / wheel | Pan or zoom |
| Ctrl + D / Ctrl + C / Ctrl + V | Duplicate, copy, paste |
| Ctrl + G / Ctrl + Shift + G | Group or ungroup |
| Ctrl + Z / Ctrl + Y | Undo or redo |
| Ctrl + S | Save the layout |

### Effects and sharing

Hover over a tile to preview motion. Star a preset to keep it in **★**. The **1D** filter follows LED order and **2D** uses canvas coordinates. **Fans**, **Strips**, and **Ambience** group related looks. The infinity effect simulates depth along a path. It cannot separate physical LEDs that share an address.

Save a scene with **Lưu**. Open **Cảnh** to export the current scene or a collection of up to 24 saved scenes with an optional author. **Nhập JSON** accepts both formats. Collection imports skip duplicate names and leave playback unchanged. Check layer targets after moving scenes between layouts. Fan templates use a separate format.

Audio, screen ambience, startup, shutdown, sleep, and wake use synthetic data or simulated events. Luma does not record audio, capture your screen, or change system power settings.

### Virtual output

The default output limit is **24 FPS** per hub. The shared source runs at the highest active limit. Monitor also offers 12, 18, 30, 42, and 60 FPS. Only changed frames are transmitted. A static scene can show zero outgoing FPS while its colors remain visible. Each receiver keeps the newest pending frame and releases its own session on failure. Reconnection always requires a manual claim.

The emulator accepts a 34-byte layout followed by 849-byte RGB frames. It has no PWM or firmware commands. The device model and timing limits are simulation assumptions.

## Development

| Command | Purpose |
| --- | --- |
| `pnpm check` | Type-check the workspace |
| `pnpm build` | Build the Rust bindings, Electron runtime, and React interface |
| `pnpm test` | Run Rust and Node tests after building |
| `pnpm smoke` | Run isolated Electron tests for all modules and verify single-window navigation |
| `pnpm smoke --shell-only` | Test brightness, GIF playback, tab state and compact navigation with USB disabled |
| `pnpm exec electron . --sensors-only` | Read the local Windows inventory and metrics with USB output disabled. Screenshots stay in `.cache/checks`. |
| `pnpm smoke --lcd-only` | Test scene links, video editing, persistence and rendered exports in two virtual windows |
| `pnpm verify` | Run type checks, build, tests, and smoke checks |
| `pnpm installer` | Build the offline Windows x64 setup with an optional signed PawnIO installer |
| `pnpm msi` | Build the Luma MSI with the on-demand CPU service and no driver |
| `pnpm portable` | Build a Windows x64 ZIP from the local workspace |
| `pnpm bench` | Measure worker throughput, frame intervals, process memory, CPU usage, and virtual bandwidth limits at 8–64 KiB/s |

Close running Luma windows before rebuilding on Windows so the native module can be replaced. User data lives in `.cache/local`. Smoke tests use `.cache/smoke` and write screenshots to `.cache/checks`.

Electron owns the shared device state and IPC. React renders the workspaces. A worker calls the Rust engine through N-API. See the [architecture notes](docs/architecture.md) and [commit conventions](CONTRIBUTING.md) for project details.
