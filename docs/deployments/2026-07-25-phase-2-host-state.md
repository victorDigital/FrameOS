# Phase 2 live host state — 2026-07-25

Phase 2 was applied to `frame` at `192.168.0.215` and verified over the existing administrator SSH path. The host is ready for Phase 3 manual graphical-path testing, with the console session, Snap confinement, and device-access checks listed below still intentionally unresolved.

## Host baseline

| Item | Observed state |
| --- | --- |
| Hardware | Microsoft Surface Laptop 4 |
| Operating system | Ubuntu 24.04.4 LTS |
| Kernel | `6.8.0-136-generic` on x86-64 |
| GPU | AMD Renoir Radeon RX Vega 6 using `amdgpu` |
| Connected display | `eDP-1`, EDID present, `2256x1504` advertised as the highest mode |
| Other display connectors | `DP-1`, `DP-2`, and `DP-3` disconnected |
| Internal backlight | `amdgpu_bl1`, range `0..255`, observed at `255` |
| Administrator | `victor`, passwordless sudo retained |
| SSH | Existing key-only access from the Mac |

Before the deployment, no Xorg server, `xinit`, Openbox, X11 utilities, `unclutter`, `dbus-x11`, Chromium Snap, DDC tools, or `kiosk` account were present. `curl`, OpenSSH client/server, `snapd`, `pciutils`, and `usbutils` were already installed.

## Changes applied

APT metadata was refreshed without performing a general operating-system upgrade:

```sh
sudo apt-get update
```

The concrete Xorg components needed by this AMD host were installed instead of the broader `xorg` metapackage, which would have added unrelated terminal and desktop packages:

```sh
sudo env DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
  xserver-xorg-core \
  xserver-xorg-input-libinput \
  xserver-xorg-video-amdgpu \
  xserver-xorg-legacy \
  xinit \
  openbox \
  x11-xserver-utils \
  x11-utils \
  unclutter \
  dbus-x11 \
  curl \
  openssh-client \
  openssh-server \
  brightnessctl \
  brightness-udev
```

APT installed 119 new packages, used approximately 322 MB, upgraded no existing packages, and reported that no service restart or reboot was required.

Chromium was installed from the stable Snap channel:

```sh
sudo snap install chromium
```

The locked-password kiosk account was created with a home directory and no sudo or device-group membership:

```sh
sudo adduser --disabled-password --gecos '' kiosk
```

Ubuntu's `adduser` defaults placed the account in its primary `kiosk` group and the generic `users` group. It is not a member of `sudo`, `adm`, `video`, `render`, `input`, or `i2c`.

## Installed runtime verification

| Component | Verified result |
| --- | --- |
| Xorg server | `/usr/bin/Xorg`; X.Org Server `1.21.1.11`, package `2:21.1.12-1ubuntu1.6` |
| Xorg AMD driver | `xserver-xorg-video-amdgpu` `23.0.0-1ubuntu0.24.04.1` |
| Xorg input | `xserver-xorg-input-libinput` `1.4.0-1ubuntu24.04.1` |
| Xorg wrapper | `/usr/lib/xorg/Xorg.wrap`; `allowed_users=console` |
| X session tools | `/usr/bin/startx`, `/usr/bin/xrandr`, `/usr/bin/xset`, `/usr/bin/xdpyinfo`, `/usr/bin/xprop` |
| Window manager | `/usr/bin/openbox`, version `3.6.1` |
| Cursor hiding | `/usr/bin/unclutter` |
| D-Bus X support | `/usr/bin/dbus-launch`, D-Bus `1.14.10` |
| Backlight discovery | `/usr/bin/brightnessctl`, version `0.5` |
| Chromium Snap | `/snap/bin/chromium`, revision `3499`, stable version `150.0.7871.128` |
| Chromium executable behavior | `/snap/bin/chromium` is the normal Snap launcher symlink to `/usr/bin/snap`; `chromium --version` reports `Chromium 150.0.7871.128 snap` |

The Chromium `x11`, `opengl`, `desktop`, `desktop-legacy`, `home`, `network`, and related standard plugs are connected. A non-graphical attempt to invoke Chromium as `kiosk` through `sudo` from `victor`'s SSH session was rejected because that process remained in `victor`'s systemd session cgroup. This is not an installation failure; Chromium must be tested from a real PAM/logind session owned by `kiosk` during Phase 3.

## Kiosk account and device access

The account is `uid=1001(kiosk)`, has `/home/kiosk`, uses `/bin/bash`, and has a locked password. Its home is mode `0750`, it has no `authorized_keys`, and it cannot run sudo non-interactively.

No speculative device groups were granted:

- `/dev/dri/card1` is owned by `root:video` with mode `0660` plus an ACL.
- `/dev/dri/renderD128` is owned by `root:render` with mode `0660` plus an ACL.
- The non-console `kiosk` process did not have read access to either DRM node.
- `brightnessctl` can read `amdgpu_bl1` as `kiosk`, but `kiosk` cannot currently write its brightness.
- `brightness-udev` installs a rule that grants group write to `video` when the backlight device is added. The account was not added to `video`; whether the active local seat receives sufficient DRM access and whether `video` is required for the chosen brightness backend remain physical-session tests.

The system exposes root-only `/dev/i2c-*` nodes, but `i2c_dev` was not shown as loaded and no `i2c-dev` persistence entry exists. The connected panel is internal `eDP-1`, a native Linux backlight is present, and no external DP monitor is connected. Therefore:

- `i2c-dev` was not loaded or persisted.
- `ddcutil` and `i2c-tools` were not installed.
- No I²C permissions or groups were changed.

DDC discovery should be reconsidered only if an external monitor is connected and DDC/CI testing becomes part of the selected display-control backend.

## Recovery and security verification

Multiple new SSH connections succeeded after the package, Snap, and user changes. Normal SSH selected `/Users/vidigi/.ssh/id_ed25519` and authenticated with public key.

Effective SSH settings remained:

```text
pubkeyauthentication yes
passwordauthentication no
kbdinteractiveauthentication no
permitrootlogin without-password
```

`ssh.socket` is enabled and active, `ssh.service` is active through socket activation, and passwordless sudo for `victor` still works. Direct root SSH was not enabled or configured; `/root/.ssh/authorized_keys` is absent.

`dpkg --audit` returned no issues, `apt-get check` passed, no systemd units were failed, and `/var/run/reboot-required` was absent. APT reported 32 packages as upgradable; they were intentionally not upgraded because Phase 2 required metadata refresh and dependency installation, not an unbounded system upgrade.

## Current no-sleep state

The following state existed before Phase 2 and remained effective afterward:

- `sleep.target`, `suspend.target`, `hibernate.target`, `hybrid-sleep.target`, and `suspend-then-hibernate.target` are masked and inactive.
- `/etc/systemd/logind.conf.d/10-pictureframe-no-sleep.conf` makes logind ignore idle, lid, suspend-key, and hibernate-key actions.
- The live kernel reports `consoleblank=0`.

The active kernel command line does not explicitly contain `consoleblank=0`, and no X session exists yet, so X11 screen-saver and DPMS state cannot be checked. Persisted kernel-command-line handling and the X11 no-blanking layer remain Phase 7 work.

## Boundaries preserved

- No tty1 auto-login or getty override was created.
- No `.bash_profile`, `.xinitrc`, Openbox configuration, Chromium launcher, browser supervisor, or display-control script was created.
- No `/etc/ha-kiosk.conf` or Home Assistant credential was created.
- No display mode, rotation, scale factor, brightness value, or DDC display number was guessed or configured.
- No display manager was installed.
- No Xorg, Openbox, or Chromium process is running.
- No Home Assistant SSH key or forced-command policy was configured.
- No boot automation or reboot was performed.

The host's default systemd target currently reports `graphical.target`, but no display manager or graphical-session automation is installed, so it does not launch a GUI.

## Phase 3 manual test gates

Phase 3 can now begin at the physical machine:

1. Create a real local PAM/logind session owned by the locked `kiosk` account from an administrator-controlled tty, without enabling auto-login.
2. Run `startx` from that console session and verify the `allowed_users=console` wrapper permits rootless Xorg.
3. Confirm the active-seat DRM ACLs are sufficient without adding `video` or `render`.
4. Run `xrandr --query` inside X and confirm `eDP-1`, its preferred native mode, and the physically correct rotation.
5. Launch `/snap/bin/chromium` as the real `kiosk` session and verify X11/OpenGL confinement plus a dedicated profile under `/home/kiosk`.
6. Test browser scaling visually before choosing any site-specific value.

Backlight write access and the final brightness authorization remain Phase 5 work. Automatic login, launchers, and boot recovery remain blocked until the complete Phase 3 graphical path succeeds.
