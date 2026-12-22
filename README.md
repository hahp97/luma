# Luma

**A desktop lighting studio for addressable RGB layouts.** Build a fan from individual lighting zones, arrange devices on a shared canvas, and animate the result with a Rust rendering engine.

**Version 0.5.0 · Virtual devices only · Vietnamese interface**

Luma runs locally. It does not enumerate USB devices, open serial ports, adjust physical fans, or communicate with vendor software. The Leopard profile models five virtual ports with 280 RGB addresses. Its behavior has not been verified on a physical controller.

![Fan Collection comparing Chase Alt at 24 and 60 FPS in Studio](docs/fan-collection.png)

## Quick start

Use Node.js 22.12+ or 24+, pnpm 10.32.1, and stable Rust with a platform linker. On Windows, the MSVC toolchain requires the Visual Studio C++ Build Tools. The GNU toolchain requires compatible binutils.

```sh
git clone https://github.com/hahp97/luma.git
cd luma
pnpm install --frozen-lockfile
pnpm dev
```

After the first build, run `pnpm start` to open Designer or `pnpm start --app=studio` to launch Studio directly. The optional Windows launcher `luma.cmd` uses the local toolchain under `.tools` when available. The repository excludes that toolchain and all generated binaries.

## Try a scene

1. Open **Studio → Fan Collection**. Choose **Chase Alt** and compare the same animation at 24 FPS and a second sample rate. This four-second preview uses a reference ring of 24 LEDs. It leaves the live scene untouched.
2. Select **Áp dụng** to play the preset on your layout. Use the layer inspector to adjust color, speed, direction, blend mode, and target. Choose an individual LED, zone, fan, group, or the entire layout.
3. Open **Hub ảo** from Designer. Select **Chuyển sang chờ → Nhận quyền LED** to start an exclusive session with the emulator. Compare the incoming strips with your layout.
4. Use **Nhả quyền** or close Monitor to end the session. Studio can continue playing in another open window.

## Workspaces

| Workspace | Purpose |
| --- | --- |
| Designer | Create reusable fan templates, map zones, and position devices on the Field canvas. |
| Studio | Browse 42 presets, compose up to 16 layers from 23 effects, and preview simulated PC power events. |
| Monitor | Inspect RGB frames, traffic, dropped updates, and connection state. Simulate an occupied port, bad packet, timeout, or disconnect. |
| RGB | Assign colors directly to virtual ports and individual LEDs. |
| Fan | Explore independent, shared, and first-channel PWM models. The values are simulated duty cycles. |
| Display | Preview text on a simulated display. |
| Hub | Open the other workspaces in separate windows sharing one runtime. |

### Mapping and calibration

In **Thiết bị**, enable only the zones you need. Set LED counts, draw custom paths, reverse the order, or share addresses between zones. Add a template to **Ánh sáng** and assign a port and starting address. Each fan must fit within one port.

In **Tín hiệu**, test the order with **Nháy thử**. A serial chain consumes consecutive addresses. Parallel and mirrored branches reuse their source addresses, with the latter reading them in reverse. Shared addresses always receive the same color. A probe temporarily overrides Field previews, Studio playback, and manual RGB output, in that order.

| Field shortcut | Action |
| --- | --- |
| V / B | Select or paint LEDs |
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

The default output limit is **24 FPS**. Monitor also offers 12, 18, 30, 42, and 60 FPS. Only changed frames are transmitted. A static scene can show zero outgoing FPS while its colors remain visible. The runtime keeps only the latest pending frame and releases ownership on failure. Reconnection always requires a manual claim.

The emulator accepts a 34-byte layout followed by 849-byte RGB frames. It has no PWM or firmware commands. The device model and timing limits are simulation assumptions.

## Development

| Command | Purpose |
| --- | --- |
| `pnpm check` | Type-check the workspace |
| `pnpm build` | Build the Rust bindings, Electron runtime, and React interface |
| `pnpm test` | Run Rust and Node tests after building |
| `pnpm smoke` | Exercise seven hidden Electron windows using isolated storage |
| `pnpm verify` | Run type checks, build, tests, and smoke checks |
| `pnpm bench` | Measure worker throughput, frame intervals, process memory, and CPU usage |

Close running Luma windows before rebuilding on Windows so the native module can be replaced. User data lives in `.cache/local`. Smoke tests use `.cache/smoke` and write screenshots to `.cache/checks`.

Electron owns the shared device state and IPC. React renders the workspaces. A worker calls the Rust engine through N-API. See the [architecture notes](docs/architecture.md) and [commit conventions](CONTRIBUTING.md) for project details.
