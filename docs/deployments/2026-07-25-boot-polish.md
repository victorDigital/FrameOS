# Branded boot and loading experience — 2026-07-25

The live `frame` host now presents a coordinated black VOE boot and loading path before returning to its authenticated Home Assistant page. The supplied logo remains unchanged in the repository as a base64-encoded PNG source; no profile data, credentials, cookies, or secrets are stored here.

## Final visual path

```text
native firmware screen
  → VOE Plymouth frame
  → retained black graphical handoff
  → animated VOE Chromium loader
  → fade into the persisted Home Assistant URL
```

The operator accepted the firmware-to-Plymouth timing after the visible VOE frame was restored. An experimental pre-udev Plymouth start was fully removed because this Surface displayed Ubuntu's fallback purple spinner and a brief login console. The final initramfs uses Ubuntu's standard `init-premount/plymouth` hook.

## Deployed files

| Repository source | Live path |
| --- | --- |
| `config/plymouth/voe-kiosk.plymouth` | `/usr/share/plymouth/themes/voe-kiosk/voe-kiosk.plymouth` |
| `config/plymouth/voe-kiosk.script` | `/usr/share/plymouth/themes/voe-kiosk/voe-kiosk.script` |
| `assets/voe-boot-frame.png.b64` | decoded to `/usr/share/plymouth/themes/voe-kiosk/voe-boot-frame.png` |
| `config/plymouthd.conf` | `/etc/plymouth/plymouthd.conf` |
| `config/ha-kiosk-plymouth-quit.conf` | `/etc/systemd/system/plymouth-quit.service.d/ha-kiosk.conf` |
| `config/90-ha-kiosk-grub.cfg` | `/etc/default/grub.d/90-ha-kiosk.cfg` |
| `config/initramfs-modules` | `/etc/initramfs-tools/modules` |
| `config/ha-kiosk-getty.conf` | `/etc/systemd/system/getty@tty1.service.d/override.conf` |
| `config/kiosk.hushlogin` | `/home/kiosk/.hushlogin` |
| `config/kiosk.bash_profile` | `/home/kiosk/.bash_profile` |
| `config/ha-kiosk-splash.html` | `/home/kiosk/snap/chromium/common/ha-kiosk-assets/splash.html` |
| `assets/voe-logo.png.b64` | decoded to `/home/kiosk/snap/chromium/common/ha-kiosk-assets/voe-logo.png` |
| `scripts/ha-kiosk-session` | `/usr/local/bin/ha-kiosk-session` |
| `scripts/ha-kiosk-browser` | `/usr/local/bin/ha-kiosk-browser` |

The Plymouth asset is an opaque native `2256x1504` black frame with the supplied logo pre-rotated for the mounted panel and composited at 100 physical pixels wide. Its SHA-256 is `2896cc141028aa47def349df9b3b147c1cfcb61c2a855a86d4e1b3624b5d68fc`. The Chromium loader uses the original transparent `559x295` PNG at 100 CSS pixels wide with a subtle atmosphere, entrance animation, breathing mark, and spinner.

The host loads `amdgpu` from the initramfs so Plymouth has the verified Renoir renderer at the distribution's normal splash stage. `quiet splash`, reduced kernel and systemd verbosity, a hidden cursor, and retained Plymouth output keep normal console messages out of the accepted graphical handoff. The kiosk account has `.hushlogin`, tty1 suppresses the issue text, and all `startx` output goes to the journal.

`plymouth-label` and `fonts-ubuntu` were installed, and the existing Plymouth packages were updated from `24.004.60-1ubuntu7.1` to `24.004.60-1ubuntu7.2`. No desktop environment or display manager was added.

## Browser behavior

Chromium launches immediately at:

```text
file:///home/kiosk/snap/chromium/common/ha-kiosk-assets/splash.html
```

The browser supervisor probes Home Assistant while that local page remains visible. Once ready, `ha-kiosk-navigate` fades the existing page target into the persisted HTTP(S) URL. The Chromium process, window, authenticated profile, and DevTools target are reused.

## Validation

The accepted reboot returned with:

| Check | Result |
| --- | --- |
| Physical VOE Plymouth frame | Passed and confirmed by the operator |
| Experimental early Plymouth override | Absent from host and initramfs |
| Plymouth theme | `/usr/share/plymouth/themes/voe-kiosk/voe-kiosk.plymouth` |
| Chromium startup surface | Local VOE loader in the process command |
| Same-tab initial navigation | Live DevTools target returned to `http://dashboard.voe.dk:8123/kiosk-now-playing/playing?kiosk` |
| Rotation and mode | `eDP`, `left`, `1504x2256` logical desktop |
| Browser appearance | Dark mode, scale factor `2`, 100 px loader logo |
| Brightness state | Preserved at `100` |
| No automatic blanking | X screen-saver timeout `0`; DPMS disabled |
| Services | tty1 getty, Plymouth, and MQTT active; no failed units |
| Recovery access | Administrator public-key SSH works; password SSH remains disabled |
| Kiosk isolation | `kiosk` still has no sudo access |

The firmware phase remains vendor-controlled and may show the machine's native image before Linux and Plymouth can draw. Extending VOE branding into that phase would require a separate firmware or bootloader-specific design and was not retained after the operator accepted the later VOE appearance.
