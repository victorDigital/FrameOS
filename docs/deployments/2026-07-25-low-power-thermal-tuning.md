# Low-power thermal tuning

Date: 2026-07-25  
Host: `frame` (`victor@192.168.0.215`)  
Hardware: Microsoft Surface Laptop 4, AMD Ryzen 5 Microsoft Surface Edition

## Observed baseline

- Ubuntu 24.04.4 LTS, kernel `6.8.0-136-generic`
- AC power connected and battery full
- CPU frequency driver: `acpi-cpufreq`
- Hardware frequency range: 1.4 GHz to 4.01 GHz
- Initial policy: `schedutil`, 1.4 GHz to 2.2 GHz, boost enabled
- Initial firmware platform profile: `balanced`
- Initial display mode: 2256×1504 at 60 Hz, rotated left to 1504×2256
- Active page: `https://framepages.voe.dk/clock`
- Initial sensor readings under sustained clock load: CPU about 70 °C, GPU about 52 °C
- Chromium GPU and renderer processes were the dominant sustained CPU consumers
- No fan RPM or PWM control is exposed through sysfs
- `thermald` exits successfully after reporting that the AMD CPU/platform is unsupported

## Applied profile

- Firmware platform profile: `low-power`
- CPU boost: disabled
- All 12 logical CPU policies: `powersave`, fixed at the supported 1.4 GHz floor
- Internal panel: supported 30.01 Hz mode, with the existing native mode and left rotation retained
- `ha-kiosk-low-power.service` applies the CPU and firmware settings before tty1 kiosk login
- `KIOSK_REFRESH_RATE=30.01` makes the display refresh selection persistent through the existing display setup

The kernel and firmware thermal protections remain enabled. The fan is not disabled or overridden.

## Trial result

After the profile was applied, eight samples over 35 seconds showed:

- CPU: 47.25 °C to 47.75 °C
- GPU: 46 °C to 47 °C
- CPU frequency: approximately 1.4 GHz
- Combined Chromium and Xorg compute: 46.5% of one logical CPU
- Clock page, Xorg session, MQTT bridge, and SSH remained active

Fan inactivity cannot be verified remotely because this Surface exposes no fan tachometer or control. The low-power profile minimizes the conditions that cause the firmware to request fan cooling without weakening the machine's thermal safeguards.

## Reboot verification

- New boot ID confirmed a real reboot
- `ha-kiosk-low-power.service`: enabled, active, successful
- All 12 CPU policies: `powersave`, 1.4 GHz minimum and maximum
- Firmware profile: `low-power`
- CPU boost: disabled
- Display: 2256×1504 at 30.01 Hz, rotated left to 1504×2256
- Post-boot sensors: CPU 42.5 °C, GPU 42 °C, NVMe 41.85 °C
- Chromium target: `https://framepages.voe.dk/gallery`
- Xorg, Chromium, and `ha-kiosk-mqtt.service`: active
- Sleep, suspend, hibernate, and hybrid-sleep targets: masked
- X11 DPMS: disabled
- `victor`: key SSH and passwordless sudo verified
- `kiosk`: no sudo access
- SSH password authentication: disabled
- Root authorized keys: absent or empty
- Deployed files matched the repository copies by SHA-256
