# Windows output and Leopard connection plan

## Tested configuration in 0.11.0

The local Windows controller identified as 1A86:8042 rev 3000 on COM3. The app resolves the port at connection time. The installed lighting profile reports firmware 1.2, with six LED counts of 60/20/120/20/60/88. An exclusive 2,000,000 baud 8N1 session sends the address layout once before its first RGB frame. An RGB frame is 1,113 bytes. The static test changed the lights and the controller returned a five-byte response. A 108-frame chase exercised 12, 18 and 24 FPS targets. Host writes are not proof of per-LED mapping or panel refresh.

The LCD replied with PM 64 and SUB 1. The user confirmed a correctly oriented test image. The sender uses WinUSB with a 64-byte header, 16 KiB bulk writes, 1600 × 720 JPEG frames and a default 180-degree rotation. References include the [bulk transport notes](https://github.com/Lexonight1/thermalright-trcc-linux/blob/main/doc/REFERENCE_TECHNICAL.md) and [device rotation table](https://github.com/Lexonight1/thermalright-trcc-linux/blob/main/src/trcc/core/protocol.py). No vendor utility is killed or restarted. Exit the utility before connecting, stop output and relaunch it to recover vendor control.

## Original virtual design and checklist (0.8.0)

**Original boundary** — Luma operates entirely on virtual devices. Keep simulation as the default. This plan grants no permission to enumerate, open, read or write hardware. Leave the vendor app, motherboard fan curve and PWM cable untouched.

## What the source establishes

The [emulator](../drivers/virtual/src/leopard.ts) accepts a 34-byte layout followed by 849-byte RGB frames. Its five virtual ports hold 60, 20, 120, 20 and 60 addresses. A frame contains an eight-byte header, 280 RGB triples and an XOR byte. At 24 changed frames per second, that is 20,376 bytes/s before transport overhead.

The [session manager](../services/runtime/src/deviceManager.ts) models exclusive ownership, suppresses duplicate frames and keeps only the latest pending change. The [offline checks](../services/runtime/src/preflight.ts) test both ownership orders and a simulated 450 ms timeout. These fixtures cannot establish the real controller's identity, transport, command semantics, throughput, acknowledgements, heartbeat, lock behavior or state after disconnect. In particular, the emulator writes a layout on claim. A physical adapter must never inherit that behavior automatically.

## Go / no-go gates

1. **Offline preparation.** Obtain documentation or user-supplied traces for the exact hub revision. Establish whether the vendor app streams colors or starts onboard effects, whether opening the interface resets it, and whether lighting is independent of motor control. Document volatile LED commands and recovery. Stop if any required command could change PWM, fan mode, firmware or persistent settings.
2. **Identification only, after explicit permission.** Request permission for narrowly scoped discovery. Match the selected hub by verified device and interface identifiers. A remembered COM number is insufficient. Do not open an interface during discovery. Stop on missing, ambiguous or unsupported revisions.
3. **Ownership check, after separate permission to open.** Have the user exit the vendor utility voluntarily. The runtime alone may acquire the confirmed lighting interface, with no writes on open. Require enforceable exclusion across competing control paths. If busy or exclusivity cannot be established, stay in simulation. Never terminate vendor software, take over a lock or retry in the background.
4. **One bounded RGB test, after explicit write permission.** Agree on the affected LEDs, brightness, duration and recovery first. Use only verified temporary RGB commands. Start dim and static. If the protocol requires a full frame, obtain approval for all affected ports. Stop immediately on unexpected fan behavior, invalid response, timeout or ownership loss.
5. **Playback and handoff.** After a successful static test and approval for streaming, verify channel order and mirrored branches. Increase from 12 to 18 to 24 FPS only as sustained throughput permits. On release, failure, sleep or unplug, stop output, discard queued data and close the handle. Require manual reconnection. Verify vendor control returns and cooling remains unchanged before enabling wider testing.

## LCD is a separate milestone

Keep LCD rendering virtual. Determine its interface, pixel format, refresh limits and ownership rules independently. Never send display frames through the RGB protocol. If the LCD shares an interface with the hub, require one runtime owner and verified multiplexing before simultaneous output.

## Offline exercises in 0.8.0

Monitor includes a separate rehearsal state machine. It computes expected payload sizes for a static frame or one second of changing RGB data. It does not claim the simulated hub or issue IPC requests. A simulated loss requires an explicit reset. The main virtual manager remains available for packet capture and fault injection.

For Wonder Vision, LCD Studio prepares a 2400 × 1080 canvas. The two regions are content placement guides on one image. Before implementing output, verify the precise model, supported input formats, rotation, ownership and recovery independently of Leopard. Neither Luma profile JSON nor PNG export implies support for direct import by vendor software.
