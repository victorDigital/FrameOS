# Kiosk runtime, MQTT, and Home Assistant deployment — 2026-07-25

Phases 3 through 8 were applied to `frame` at `192.168.0.215` after the Phase 2 baseline. The host boots into a rootless Xorg/Openbox session and opens `http://dashboard.voe.dk:8123/` in Chromium kiosk mode. A dedicated MQTT agent lets Home Assistant control display power, internal backlight brightness, named screens, and arbitrary validated HTTP(S) URLs while reporting retained state, uptime, browser health, version, and availability.

The persistent browser profile loaded the authenticated `Overblik – Home Assistant` dashboard after a session restart. Credentials, cookies, the Chromium profile, and the MQTT password are not stored in this repository.

## Deployed site values

| Item | Deployed value |
| --- | --- |
| Frame host | `frame`, `192.168.0.215` |
| Home Assistant host | `serv1`, `192.168.0.183` |
| Home Assistant runtime | Container, `ghcr.io/home-assistant/home-assistant:stable`, Home Assistant `2026.6.1` |
| MQTT broker | Mosquitto `2.1.2`, `192.168.0.183:1883` |
| MQTT device | `frame_living_room_frame`, base topic `frame/living-room-frame`, agent `1.1.0` |
| Kiosk URL | `http://dashboard.voe.dk:8123/` |
| Named screens | `home`, `media`; arbitrary URLs report as `custom` |
| X output | `eDP` |
| Native mode | `2256x1504` |
| Rotation | `left`, producing a `1504x2256` desktop |
| Browser scale | `2` |
| Brightness backend | `backlight` |
| Backlight device | `amdgpu_bl1`, raw range `0..255` |
| Brightness floor | `5%` |
| Chromium | `/snap/bin/chromium`, revision `3499`, version `150.0.7871.128` |

The kernel connector is named `eDP-1`, but the active XRandR provider exposes it as `eDP`. The deployed configuration uses the observed XRandR name and will fail instead of selecting an unconfigured output.

## Frame changes

The following repository files were installed:

| Repository source | Live path |
| --- | --- |
| `config/ha-kiosk.conf` | `/etc/ha-kiosk.conf` |
| `config/90-ha-kiosk-sleep.conf` | `/etc/systemd/sleep.conf.d/90-ha-kiosk.conf` |
| `config/99-ha-kiosk-backlight.rules` | `/etc/udev/rules.d/99-ha-kiosk-backlight.rules` |
| `config/ha-kiosk-getty.conf` | `/etc/systemd/system/getty@tty1.service.d/override.conf` |
| `config/ha-kiosk-mqtt.conf` | `/etc/ha-kiosk-mqtt.conf` |
| `config/ha-kiosk-screens.json` | `/etc/ha-kiosk-screens.json` |
| `config/ha-kiosk-mqtt.service` | `/etc/systemd/system/ha-kiosk-mqtt.service` |
| `config/kiosk.bash_profile` | `/home/kiosk/.bash_profile` |
| `config/kiosk.xinitrc` | `/home/kiosk/.xinitrc` |
| `scripts/ha-kiosk-apply-display` | `/usr/local/bin/ha-kiosk-apply-display` |
| `scripts/ha-kiosk-browser` | `/usr/local/bin/ha-kiosk-browser` |
| `scripts/ha-kiosk-session` | `/usr/local/bin/ha-kiosk-session` |
| `scripts/ha-kiosk-displayctl` | `/usr/local/bin/ha-kiosk-displayctl` |
| `scripts/ha-kiosk-navigate` | `/usr/local/bin/ha-kiosk-navigate` |
| `scripts/ha-kiosk-mqtt` | `/usr/local/bin/ha-kiosk-mqtt` |

The broker also received `config/mosquitto-pictureframe.acl` as `/mosquitto/config/pictureframe.acl`. The MQTT password was generated outside the repository and installed as `/etc/ha-kiosk-mqtt-password`, owned by `root:kiosk` with mode `0640`.

Checksums of the MQTT configuration, service, agent, browser launcher, navigation helper, display-control script, screens file, site configuration, and broker ACL matched their live destinations after the final reboot.

`python3-paho-mqtt` version `1.6.1-1` and `python3-websocket` version `1.7.0-1` were added from Ubuntu 24.04 repositories for the agent and DevTools transport.

The tty1 getty now automatically logs in the locked-password `kiosk` account. Its `.bash_profile` starts X only on local tty1 when `DISPLAY` is unset. The active session is a local `seat0` session owned by `kiosk`; Xorg, Openbox, unclutter, and Chromium all run as that account.

Snap Chromium required two target-specific adjustments discovered during the live test:

- The X session uses the standard systemd user D-Bus at `/run/user/1001/bus`. A private `dbus-run-session` bus prevented Snap from creating its tagged cgroup.
- The browser profile is `/home/kiosk/snap/chromium/common/ha-kiosk-profile`. Strict Snap confinement rejected the generic `/home/kiosk/.config` profile path.

The browser supervisor launches Chromium immediately on a local branded loading surface with `--force-dark-mode` and `--force-device-scale-factor=2`. While that surface remains visible it waits for the Home Assistant base URL, then uses `ha-kiosk-navigate` to fade the same tab into the persisted or default URL. Chromium exposes DevTools only on `127.0.0.1:9222`; later navigation also reuses the existing page target with `Page.navigate`, persists the accepted URL, and applies a 680 ms fade-through-dark transition on both documents.

## Display control and MQTT least privilege

The internal panel exposes a native Linux backlight, so DDC was not selected. `i2c-dev`, `ddcutil`, I²C permissions, and speculative `video`, `render`, `input`, or `i2c` group memberships were not added.

The backlight udev rule is pinned to `amdgpu_bl1`. It makes only that device's `brightness` attribute group-writable by the dedicated `kiosk` group:

```text
root:kiosk 0664 /sys/class/backlight/amdgpu_bl1/brightness
```

`ha-kiosk-displayctl` implements `on`, `off`, `state`, `backend`, and validated integer brightness requests. Browser navigation is isolated in the unprivileged `ha-kiosk-navigate` helper. Brightness values are clamped to `5..100`, persisted under `/home/kiosk/.local/state/ha-kiosk`, and restored after wake. A reversible MQTT test changed the kernel backlight to 80%, confirmed retained state `80`, powered the panel off and on, restored 80%, and finally restored 100%.

The kiosk agent runs as `kiosk` under a hardened systemd service. It has no sudo access and reads its password from a separate root-owned file. Its ACL permits:

- Read access to `homeassistant/status`.
- Write access to `homeassistant/+/frame_living_room_frame/+/config`.
- Read/write access to `frame/living-room-frame/#`.

It cannot use the broker's other topic trees through this credential. The existing broker account named `frame` remains because the live Home Assistant MQTT integration actively uses it; it is not the retired kiosk agent credential.

The temporary SSH command transport was fully retired after MQTT validation. `/home/kiosk/.ssh/authorized_keys`, `/usr/local/bin/ha-kiosk-ssh`, `/config/.ssh/pictureframe_ed25519`, and `/config/.ssh/known_hosts` were removed. The sole kiosk authorized key fingerprint matched the temporary Home Assistant key before removal. Administrative key-only SSH for `victor` was not changed.

## No-sleep persistence

All automatic power-saving layers are disabled:

- `sleep.target`, `suspend.target`, `hibernate.target`, `hybrid-sleep.target`, and `suspend-then-hibernate.target` are masked.
- The systemd sleep drop-in disables suspend and hibernation modes.
- The existing logind drop-in ignores idle, lid, suspend-key, and hibernate-key actions.
- `consoleblank=0` was merged into `GRUB_CMDLINE_LINUX_DEFAULT`, followed by `update-grub`.
- The live post-reboot kernel command line contains `consoleblank=0`.
- The X session reports screen-saver timeout `0`, blanking disabled, and DPMS disabled while the display is on.

An explicit off command enables DPMS only to force the panel off. The on command wakes it, reapplies mode and rotation, disables automatic DPMS again, and restores stored brightness.

## MQTT and Home Assistant changes

The verified Home Assistant server is `serv1` at `192.168.0.183`. It runs Home Assistant Container `2026.6.1`; `/config` is a persistent read-write bind mount.

Mosquitto runs in a separate persistent container at `192.168.0.183:1883`. A dedicated `pictureframe-next` user was added to its password file. The existing configuration and password file were backed up as:

- `/mosquitto/config/mosquitto.conf.pre-pictureframe-next-20260725`
- `/mosquitto/config/passwordfile.pre-pictureframe-next-20260725`

The broker ACL and password files are owned by `mosquitto:mosquitto` with mode `0600`. A configuration reload accepted the new credential without ACL-denial or authentication errors.

The retired MQTT device `Picture Frame – living-room-frame` version `0.0.33` was replaced in place by reusing its stable device identifier and supported entity unique IDs. Home Assistant now reports manufacturer `Pictureframe Next`, model `minimal-xorg-kiosk`, and agent version `1.1.0`. Obsolete update, authentication, and button discovery records were cleared.

The resulting live entities are:

- `select.picture_frame_living_room_frame_current_screen`
- `text.picture_frame_living_room_frame_url`
- `sensor.picture_frame_living_room_frame_active_screen`
- `sensor.picture_frame_living_room_frame_version`
- `sensor.picture_frame_living_room_frame_uptime`
- `binary_sensor.picture_frame_living_room_frame_kiosk_running`
- `number.picture_frame_living_room_frame_brightness`
- `switch.picture_frame_living_room_frame_display`
- `light.picture_frame_living_room_frame_backlight`

The temporary `/config/packages/pictureframe.yaml` command-line integration was moved to `/config/pictureframe-rollback/pictureframe-command-line-pre-mqtt-20260725.yaml.disabled`. Home Assistant's configuration checker passed before restart. Its four duplicate entity-registry records were removed from an offline, backed-up registry, and the restarted container returned HTTP `200` with only the MQTT frame entities present. The registry backup is `/config/pictureframe-rollback/core.entity_registry.pre-pictureframe-mqtt-20260725`.

## Acceptance results

| Test | Result |
| --- | --- |
| Rootless Xorg from tty1 | Passed |
| Native mode and counterclockwise rotation | `eDP`, `1504x2256`, `left` |
| Fullscreen Chromium window | Authenticated Home Assistant view, fullscreen state present |
| Authenticated dashboard session | `Overblik – Home Assistant` loaded from the persistent profile after session restart |
| Requested browser appearance | Chromium process contains `--force-dark-mode` and `--force-device-scale-factor=2` |
| Chromium termination recovery | Passed; a new Chromium process and fullscreen window appeared |
| Complete X-session recovery | Passed; new Xorg and Chromium processes appeared with rotation restored |
| Normal reboot recovery | Passed; SSH, tty1, Xorg, Openbox, Chromium, rotation, and no-blanking returned |
| Home Assistant HTTP readiness | HTTP `200`, `text/html` |
| MQTT arbitrary URL | `https://example.com/` navigated in place and persisted |
| In-place navigation | Pre-reboot cross-origin tests retained PID `3547`; post-reboot `home` → `media` → arbitrary URL → named screen tests retained PID `1847` |
| Navigation transition | Fade-out and fade-in markers both executed; each fade now lasts 680 ms to mask more of the destination render |
| Unsafe URL rejection | `file:///etc/passwd` rejected; browser and stored URL remained unchanged |
| MQTT named screen | `home` restored `http://dashboard.voe.dk:8123/` |
| MQTT display off/on/state | Retained and observed X11 states changed `off`, then `on` |
| MQTT brightness | Retained state and `amdgpu_bl1` changed to 80%, wake restored it, then reset to 100% |
| Malformed brightness payloads | Fractional, non-finite, boolean, and oversized values were rejected without changing state or stopping the agent |
| MQTT availability | Graceful stop published `offline`; start published `online` |
| MQTT process recovery | `SIGKILL` changed PID and systemd restart count; service reconnected |
| MQTT ACL isolation | Dedicated credential could neither publish to nor receive from a topic outside its allowed trees |
| Home Assistant restart recovery | Discovery and frame entity registry returned without the command-line duplicates |
| Administrator recovery | Key-only SSH and passwordless sudo for `victor` passed after reboot |
| Kiosk privilege isolation | No sudo; groups remain `kiosk` and `users` |

Post-reboot XRandR reported:

```text
eDP connected primary 1504x2256+0+0 left
```

The active Chromium command contained the expected URL, `--kiosk`, X11 Ozone backend, the Snap-common profile, forced dark mode, and scale factor `2`.

After the final normal reboot, retained MQTT state reported:

```text
availability=online
active_screen=media
url=http://dashboard.voe.dk:8123/kiosk-now-playing/playing
version=1.1.0
uptime=72
kiosk_running=true
brightness=37
display_power=on
```

Chromium's process command retains its startup URL because in-place navigation does not relaunch it. The authoritative live page is the DevTools page-target URL and the MQTT `url` state.

## Remaining gates

- Confirm that the authenticated Chromium profile belongs to a dedicated non-administrator Home Assistant user; the account role was not inspected.
- Visually confirm that 2x scaling does not clip required dashboard controls.
- Physically confirm the brightness change and display power behavior; the remote tests verified kernel backlight values and X11 state transitions.
- Disable any panel firmware eco or automatic standby options if the hardware exposes them.
- Confirm the network reservation for `192.168.0.215`. The deployed URL uses unencrypted HTTP exactly as supplied.
- Test BIOS/UEFI restore-after-AC-loss behavior with a controlled power-loss cycle.
- Run a representative unattended burn-in including network and broker loss. Home Assistant restart, agent failure, Chromium failure, X-session failure, and host reboot were already tested.
- Decide whether Home Assistant should alert when MQTT availability is offline or `kiosk_running` is false.
- Decide whether the pre-existing ACPI firmware messages and missing optional `pam_lastlog.so` warning merit separate maintenance. Neither blocked the kiosk session.
