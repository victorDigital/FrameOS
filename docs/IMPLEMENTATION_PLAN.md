# Home Assistant Kiosk Architecture and Execution Plan

## Status and scope

This document is the reusable implementation plan for a new kiosk. The current live deployment was commissioned through the automated kiosk, no-sleep, display-control, MQTT, Home Assistant integration, and branded boot stages on 2026-07-25. Its tested values, deviations, and remaining physical gates are recorded in the [runtime deployment log](deployments/2026-07-25-kiosk-runtime-and-ha.md) and [boot-polish log](deployments/2026-07-25-boot-polish.md).

The source installation guide is coherent at the architectural level, but it is not safe to treat as a universally executable script: several behaviors depend on the GPU, monitor, Ubuntu packaging, Home Assistant installation type, and local security choices. Those dependencies are called out as gates in this plan.

The intended result is a full-screen Home Assistant kiosk on an Ubuntu Server 24.04 LTS x86 host. It has fixed rotation and browser scaling, restarts Chromium after failure, never sleeps or blanks automatically, accepts display, brightness, and browser-navigation commands over MQTT, reports retained operational state and availability to Home Assistant, and recovers after power loss.

Out of scope for the base system:

- A full graphical desktop or display manager.
- Browser Mod or similar Home Assistant browser agents.
- Display hue or color-temperature control.
- Touchscreen setup.
- Automatic screen schedules or a mandatory weekly reboot.
- Home Assistant installation or dashboard design.
- Fleet provisioning, image building, or deployment automation.

## Architecture

### Runtime flow

```text
boot
  → verified GPU driver becomes available in the initramfs
  → Plymouth shows the branded native-resolution boot frame
  → systemd getty on tty1
  → automatic login as kiosk
  → ~/.bash_profile starts startx
  → ~/.xinitrc starts a D-Bus session
  → kiosk session applies display mode and rotation
  → kiosk session disables X11 blanking and starts Openbox/unclutter
  → Chromium immediately opens a local branded loader
  → browser supervisor waits for Home Assistant behind that loader
  → the existing Chromium tab fades into the persisted or default URL
  → Chromium is relaunched whenever it exits

systemd starts the unprivileged MQTT agent independently
  → agent publishes Home Assistant discovery, state, and availability
  → commands apply display control or navigate the existing Chromium tab
```

If the complete X session exits, systemd restarts the tty1 login, which starts a new X session. If the machine loses power, BIOS/UEFI restores AC power and the normal boot flow recreates the kiosk.

### Components and responsibilities

| Component | Responsibility |
| --- | --- |
| Ubuntu Server 24.04 LTS | Minimal supported operating system, networking, SSH, systemd, and updates |
| `kiosk` Linux user | Owns the X session, Chromium profile, X authority, and stored brightness value; has no administrative role |
| Plymouth theme and early KMS | Replaces graphical boot output with a branded frame once the verified GPU driver is available |
| tty1 `getty` override | Automatically logs in the kiosk user |
| Xorg and `startx` | Provides the single local graphical session without a display manager |
| Openbox | Minimal window manager for Chromium |
| `xrandr` | Selects the output, native mode, primary output, and fixed rotation |
| Chromium Snap | Opens the selected HTTP(S) URL in kiosk mode with a dedicated persistent profile |
| Browser supervisor | Shows a local loader while waiting for Home Assistant and relaunches Chromium after any exit |
| Navigation helper | Uses a loopback-only DevTools endpoint to navigate the existing page target and persist the URL |
| `xset`, systemd, logind, and kernel console settings | Disable independent automatic sleep and blanking layers |
| Display-control command | Implements on, off, state, brightness, and backend detection |
| MQTT agent | Publishes discovery, retained state, uptime, browser health, version, and last-will availability; applies per-device commands |
| MQTT broker ACL | Limits the kiosk credential to Home Assistant birth messages, its discovery tree, and its device topic tree |
| Home Assistant entities | Expose display power, brightness, backlight, named screens, arbitrary URL navigation, and diagnostics |

### Configuration inventory

Keep site-specific values in `/etc/ha-kiosk.conf`, owned by root and world-readable only where necessary. The scripts should read this file rather than embedding installation values.

| Setting | Example only | Required decision |
| --- | --- | --- |
| Home Assistant base URL | `http://192.168.1.20:8123` | Final scheme, host, port, and TLS trust |
| Dashboard URL | `http://192.168.1.20:8123/dashboard-kiosk/home` | Final dashboard path |
| Kiosk address | `192.168.1.50` | DHCP reservation or static network configuration |
| Linux kiosk user | `kiosk` | Confirm account name |
| X display | `:0` | Verify after X starts |
| X output | `HDMI-1` | Discover on target GPU |
| Native mode | `1920x1080` | Discover from monitor |
| Rotation | `right` | Physically verify `normal`, `left`, `right`, or `inverted` |
| Browser scale | `1.25` | Tune on the real display |
| Brightness backend | `backlight`, `ddc`, or `software` | Select only after hardware testing |
| DDC display number | `1` | Discover with `ddcutil detect` |
| Minimum brightness | `5` | Decide whether a nonzero safety floor is desired |
| Chromium executable | `/snap/bin/chromium` | Verify after installation |
| Chromium profile | `/home/kiosk/.config/chromium-ha-kiosk` | Keep dedicated and persistent |
| MQTT broker | `192.168.1.20:1883` | Address, port, authentication, ACL, and optional TLS trust |
| MQTT device/base topic | `kitchen-frame`, `frame/kitchen-frame` | Stable unique identifier and per-device topic tree |
| Named screens file | `/etc/ha-kiosk-screens.json` | Allowlisted names and valid HTTP(S) URLs |

Example addresses and names are placeholders, not deployment commitments.

## Operational behavior

### Display geometry and scaling

The session must apply the selected native mode and rotation before Chromium launches. Rotation belongs to Xorg through `xrandr`; UI scaling belongs to Chromium through `--force-device-scale-factor`. Do not use XRandR output scaling as the normal dashboard scaling mechanism.

The display script must wait for the configured connector to appear, fail clearly if it remains absent, and then:

1. Apply output, native mode, rotation, and primary-output status.
2. Disable the X screen saver and blanking.
3. Disable automatic DPMS.

A renamed connector or disconnected monitor must not silently select another output.

### Browser lifecycle

Chromium uses a dedicated, non-incognito profile so the dedicated Home Assistant user's authentication, cookies, and site permissions survive reboots. The launcher opens Chromium immediately on a local loading surface, keeps that surface visible until the Home Assistant base URL responds, then navigates the same tab to the persisted or default URL. It restarts Chromium only after an actual browser exit.

The MQTT agent validates navigation requests and accepts only HTTP(S) URLs with a host and without embedded credentials or whitespace. A dedicated helper connects to Chromium's loopback-only DevTools endpoint, fades the current page to the kiosk background color, calls `Page.navigate` on the existing page target, fades the new document in, and atomically persists the accepted URL. Chromium, its window, profile, and browser process are reused. Named screens come from a root-owned JSON file; an arbitrary valid URL is reported as `custom`.

The readiness check proves only that an HTTP endpoint responds. It does not prove that authentication, the dashboard path, or all Home Assistant services are ready. Acceptance testing must cover those separately.

The initial Home Assistant login is a one-time local action unless a separate, approved authentication bootstrap is designed. The plan does not store Home Assistant credentials in repository files or shell arguments.

### No automatic sleep or blanking

Power saving must be disabled independently at every layer:

- Mask systemd sleep, suspend, hibernate, hybrid-sleep, and suspend-then-hibernate targets.
- Disable the matching sleep modes in a systemd sleep drop-in.
- Configure logind to ignore idle actions, suspend/hibernate keys, and lid events.
- Add `consoleblank=0` to the existing GRUB kernel command line without discarding other options.
- Run `xset s off`, `xset s noblank`, and `xset -dpms` in the active X session.
- Disable the monitor's own eco, deep-sleep, auto-standby, and no-signal shutdown features where available.

These controls prevent automatic behavior. An explicit Home Assistant screen-off command may temporarily enable DPMS, set all DPMS timers to zero, and force the monitor off. Screen-on wakes the output, reapplies display geometry and the no-sleep settings, and restores stored brightness.

The computer, Xorg, Chromium, and network remain running while the display is intentionally off.

### Brightness

Select a backend using physical tests:

1. `backlight` for an internal panel exposed through Linux backlight controls.
2. `ddc` for an external monitor that supports DDC/CI and VCP code 0x10.
3. `software` only as a fallback, using `xrandr --brightness`.

Auto-detection is convenient for discovery, but a verified installation should pin the selected backend. This avoids behavior changing after a kernel, cable, or monitor change.

The control command clamps requested values to the configured minimum and 100, persists the latest value, tolerates a powered-off monitor rejecting a brightness request, and reapplies the stored value on wake. Input must be validated before arithmetic; invalid MQTT payloads must fail instead of being interpreted by the shell.

Software dimming does not change physical backlight power and may reduce contrast. DDC commands can be slow or unavailable immediately after wake.

### Updates and recovery

Ubuntu security updates remain enabled. Automatic rebooting is disabled unless the operator explicitly chooses a maintenance policy. A Chromium Snap update may close the browser; the supervisor should reopen it.

Recovery expectations:

- Chromium exit: launcher retries after a short delay.
- MQTT agent exit: systemd restarts it and the broker last will reports the interruption.
- Home Assistant or broker restart: the agent reconnects and republishes discovery and current state.
- Home Assistant unavailable at browser start: launcher waits and retries.
- X session exit: tty1 login restarts the session.
- Operating-system reboot: normal automatic boot returns to the dashboard.
- AC loss: recovery depends on a tested BIOS/UEFI “restore on AC loss” setting.
- Monitor manually powered off: host and browser continue operating.

A weekly reboot is optional and should be added only after the operator decides that scheduled interruption is desirable.

## Security model

- Retain a separate administrator account for maintenance; do not give the kiosk user sudo access.
- Run Xorg, Openbox, browser, MQTT agent, and display-control commands as the kiosk user.
- Use a dedicated, non-administrator Home Assistant user with access limited to the required dashboard and entities.
- Use a dedicated MQTT credential for the kiosk and an ACL restricted to its discovery and device topic trees.
- Bind Chromium's DevTools endpoint to loopback only; never expose it on the LAN.
- Keep administrative SSH key-only. Do not add a Home Assistant SSH key or direct kiosk-user SSH access when MQTT is the control transport.
- Do not commit broker passwords, cookies, the Chromium profile, Home Assistant credentials, or site-specific secrets.
- Limit network exposure with host firewall rules or network segmentation where appropriate.

The broker must require authentication. The kiosk account needs read access to the Home Assistant birth topic, write access to its own discovery subtree, and read/write access to only its own device topic tree. Command topics must not be retained. State, discovery, and availability should be retained so Home Assistant recovers current state after a restart. Store the broker password in a root-owned file readable by the kiosk service group, not in the repository or systemd unit.

## Execution plan

### Phase 1: Resolve site and hardware facts

1. Record the kiosk and Home Assistant addresses, URL scheme, dashboard path, and certificate/trust requirements.
2. Confirm wired or stable wireless networking and reserve the kiosk address.
3. Confirm BIOS/UEFI supports and is configured for power-on after AC loss.
4. Identify GPU, connector, monitor native mode, physical orientation, and desired rotation.
5. Check monitor firmware settings for DDC/CI and automatic standby.
6. Decide the minimum permitted brightness and whether software dimming is acceptable.
7. Identify the Home Assistant installation type, MQTT integration, broker persistence, and network path between Home Assistant, broker, and kiosk.

Do not proceed to unattended deployment until the decisions in “Open gates” are resolved.

### Phase 2: Establish the minimal host

1. Install Ubuntu Server 24.04 LTS without a desktop environment.
2. Create a normal administrator, enable OpenSSH, update packages, and reboot.
3. Install Xorg, `xinit`, Openbox, X utilities, `unclutter`, D-Bus X support, `curl`, SSH, and only the brightness packages needed for discovery.
4. Install Chromium Snap and verify the actual executable.
5. Load `i2c-dev` persistently only if DDC/CI will be tested or used.
6. Create the unprivileged kiosk user and grant only the verified device-group access needed on the target.

Group membership alone may not grant DDC or backlight write access. Inspect device ownership and udev/logind permissions rather than broadening permissions globally.

### Phase 3: Prove the graphical path manually

1. Start a temporary X session as the kiosk user.
2. Confirm rootless Xorg or Xorg wrapper permissions allow launch from tty1 on this Ubuntu build.
3. Use `xrandr --query` inside the active display to record connector and native mode.
4. Apply the selected mode and rotation manually.
5. Launch the installed Chromium package as the kiosk user and verify Snap confinement permits the custom profile and kiosk URL.
6. Verify the display remains usable after rotation and that browser scaling is visually appropriate.

This phase is a gate. Do not install automatic login until Xorg and Chromium work manually.

### Phase 4: Install local configuration and launchers

Create, review, and install:

- `/etc/ha-kiosk.conf`
- `/usr/local/bin/ha-kiosk-apply-display`
- `/usr/local/bin/ha-kiosk-browser`
- `/usr/local/bin/ha-kiosk-navigate`
- `/usr/local/bin/ha-kiosk-session`
- `/home/kiosk/.xinitrc`
- the dedicated Chromium profile directory

Scripts should use strict shell behavior where compatible, quote configuration values, validate numeric inputs, log failures to stderr or the journal, and use absolute executable paths verified on the host.

Test each layer manually in order: display script, Chromium invocation, browser restart loop, then complete session.

### Phase 5: Select and authorize display control

1. Test `brightnessctl` against a real internal backlight device, if present.
2. Test DDC discovery, VCP 0x10 read, and a reversible brightness change on the physical monitor.
3. Test software dimming only if physical control is unavailable.
4. Pin the selected backend and DDC display number.
5. Install the display-control command and state directory owned by the kiosk user.
6. Verify on, off, wake, brightness persistence, and behavior while the screen is off.
7. Confirm the display-control command can be invoked by the unprivileged kiosk account that will run the MQTT agent.

Do not claim brightness support based only on successful detection; observe the physical display.

### Phase 6: Enable boot automation

1. Configure `.bash_profile` to run `startx` only for the local tty1 session and only when `DISPLAY` is unset.
2. Add a systemd drop-in for tty1 automatic login as the kiosk user.
3. Reload systemd and reboot.
4. Confirm that the dashboard returns without a keyboard or mouse.
5. If a branded boot surface is required, install a target-tested Plymouth theme, include only the verified GPU driver needed for early KMS, and retain the final frame through the tty handoff.
6. Start Chromium on a local loader before probing Home Assistant, then navigate that same tab to the target URL.
7. Deliberately terminate Chromium and the complete X session separately to validate both recovery paths.

If shell startup behavior proves brittle, replace the login-shell chain with a dedicated systemd service after explicitly designing its tty, user, environment, restart, and X authority behavior. Do not mix both supervisors.

Do not move Plymouth earlier than the distribution's normal initramfs stage without target-specific physical testing. On the live Surface hardware, an experimental pre-udev start selected the Ubuntu fallback theme and exposed a brief login console; reverting to the standard hook restored the accepted VOE sequence.

### Phase 7: Disable all automatic power saving

1. Add the systemd sleep drop-in and mask every relevant sleep target.
2. Add the logind drop-in.
3. Merge `consoleblank=0` into the existing GRUB command line and run `update-grub`.
4. Ensure the X display script disables screen saver, blanking, and automatic DPMS after every start and wake.
5. Disable independent monitor firmware timers.
6. Reboot and verify every layer rather than relying on configuration-file presence.

### Phase 8: Connect Home Assistant

1. Confirm the MQTT broker requires authentication and persists its password and ACL files.
2. Create a dedicated random kiosk credential without storing it in this repository.
3. Grant only Home Assistant birth-topic read access, device discovery write access, and read/write access to the kiosk's per-device topic tree.
4. Install the MQTT agent configuration, named-screens JSON, password file, script, and hardened systemd service.
5. Enable the service and verify connection, retained discovery, retained state, uptime, browser health, and last-will availability.
6. Test display off/on, brightness, a named screen, an arbitrary valid URL, and rejection of an unsafe URL through the actual broker. Confirm navigation keeps the same Chromium PID and page target.
7. Restart Home Assistant and the kiosk independently to verify discovery and state recovery.
8. Remove any superseded command-line integration, SSH private key, forced kiosk key, and duplicate Home Assistant entities.
9. Add dashboard controls or automations using the discovered switch, number, light, select, and text entities.

Entity names such as “Kitchen Kiosk” are examples. Final entity IDs and labels are a site decision.

### Phase 9: Burn-in and handoff

Run the kiosk through at least one representative unattended period. Include network loss, Home Assistant restart, Chromium termination, X termination, monitor off/on, host reboot, and a controlled AC-loss test. Record the installed values, brightness backend, recovery access, and known hardware limitations for the operator.

## Validation and acceptance criteria

### Boot and display

- Boot reaches the intended dashboard without local input.
- The branded frame appears during the accepted graphical boot stage.
- The local browser loader appears before any Home Assistant network wait and fades into the target page.
- The configured connector uses its native mode and correct rotation.
- Chromium scaling is legible and does not clip required controls.
- Only the intended kiosk surface is visible.
- The dedicated profile retains the Home Assistant session after reboot.

### Recovery

- Chromium reopens after being terminated.
- The MQTT agent restarts after being terminated and republishes online state.
- Agent loss changes MQTT availability to offline; reconnect restores it to online.
- A terminated X session is recreated.
- The browser waits and later opens normally when Home Assistant is initially unavailable.
- A reboot returns to the dashboard.
- A controlled AC loss returns to the dashboard after power is restored.

### Power behavior

- `xset q` shows a zero screen-saver timeout and automatic DPMS disabled while on.
- All sleep-related systemd targets report `masked`.
- logind does not suspend on idle, lid, suspend key, or hibernate key.
- The Linux console does not blank.
- The physical monitor does not invoke its own automatic standby during the burn-in period.
- An intentional off command turns off only the monitor; SSH and Chromium remain alive.
- An on command wakes the monitor, restores geometry, disables automatic DPMS again, and restores brightness.

### Brightness and state

- The pinned backend changes physical brightness when `backlight` or `ddc` is selected.
- Software fallback is documented as image dimming, not physical backlight control.
- Values below the minimum and above 100 are clamped.
- Invalid values fail safely.
- The last accepted value is restored after wake and reboot as designed.
- State reporting is compared with physical behavior; `unknown` or inaccurate GPU reporting is documented rather than treated as failure of power control.

### Security and operations

- The kiosk user cannot use sudo.
- The kiosk MQTT credential cannot read or write another device's topic tree.
- Home Assistant has no SSH private key or direct kiosk-user login solely for display control.
- Administrative SSH remains key-only and separate from the kiosk service.
- No secrets or mutable browser profile data are stored in this repository.
- The administrator can still recover the host over SSH.
- Automatic security updates do not trigger unapproved reboots.

## Open gates and concrete gaps

These decisions or tests are required for each new host. The live frame's resolved values and remaining physical gates are in its deployment log.

1. **Target hardware:** connector name, native mode, rotation, GPU driver, and physical monitor model are unknown.
2. **Xorg launch:** verify unprivileged `startx` from tty1 under the installed Ubuntu/Xorg wrapper configuration.
3. **Chromium packaging:** verify the Snap executable, confinement, flags, profile persistence, and update behavior on Ubuntu Server 24.04.
4. **Brightness backend:** DDC/CI, VCP 0x10, internal backlight, and device permissions are hardware-specific. Choose and pin a tested backend.
5. **Display power semantics:** DPMS wake/off and reported state vary by GPU and monitor. Physical testing is authoritative.
6. **MQTT least privilege:** require broker authentication, issue a dedicated credential, and verify an ACL scoped to only the device's discovery and topic trees.
7. **Home Assistant runtime:** confirm installation type, MQTT integration, broker persistence, discovery prefix, and network reachability.
8. **Transport security:** decide whether plain LAN HTTP is acceptable or configure a trusted HTTPS endpoint. Do not bypass certificate validation silently.
9. **Authentication lifecycle:** decide who performs the initial dashboard login and how expired sessions are recovered.
10. **Network policy:** decide DHCP reservation/static addressing, firewall rules, DNS naming, and segmentation.
11. **Monitor firmware:** confirm DDC/CI and disable independent eco/standby timers.
12. **Maintenance policy:** decide whether to add a periodic reboot; it is not part of the base commitment.
13. **Observability:** MQTT availability, uptime, and kiosk-health state are provided; decide whether Home Assistant should alert on them.

## Internal consistency notes

The architecture is internally consistent when intentional monitor-off behavior is distinguished from automatic power saving: automatic DPMS remains disabled, while the control command enables DPMS only long enough to force an explicit off or wake.

The guide correctly separates native output rotation from browser UI scaling and correctly distinguishes real backlight control from software dimming.

The following details need adjustment during implementation:

- Configuration-file comments are harmless to shell sourcing, but site values must be shell-safe and validated.
- Arithmetic brightness handling requires numeric validation before comparisons.
- Auto brightness detection should be replaced by a pinned backend after commissioning.
- A successful base-URL readiness probe does not guarantee dashboard readiness.
- `xset` monitor state can be inaccurate, so Home Assistant's switch state may be advisory.
- `i2c`, `video`, and `input` group membership should be granted only when required; it is not a substitute for checking actual device permissions.
- MQTT command topics must be device-scoped, non-retained, validated, and followed by authoritative state publication.
- Snap Chromium outside a standard desktop session is plausible but must be proven on the target build.

Once the open gates are resolved and all acceptance tests pass, the design is complete enough to operate as a single-purpose kiosk.
