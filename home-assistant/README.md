# Home Assistant MQTT connection

The kiosk publishes Home Assistant MQTT discovery, retained state, and a retained last-will availability status. It subscribes only to its per-device command topics. The live device uses:

```text
Device identifier: frame_living_room_frame
Base topic: frame/living-room-frame
Discovery prefix: homeassistant
```

The broker credential is stored only in `/etc/ha-kiosk-mqtt-password` on the frame. `config/mosquitto-pictureframe.acl` limits that account to Home Assistant birth messages, this device's discovery records, and this device's topic tree.

## Discovered entities

The live entity IDs are:

- `select.picture_frame_living_room_frame_current_screen`
- `text.picture_frame_living_room_frame_url`
- `sensor.picture_frame_living_room_frame_active_screen`
- `sensor.picture_frame_living_room_frame_version`
- `sensor.picture_frame_living_room_frame_uptime`
- `binary_sensor.picture_frame_living_room_frame_kiosk_running`
- `number.picture_frame_living_room_frame_brightness`
- `switch.picture_frame_living_room_frame_display`
- `light.picture_frame_living_room_frame_backlight`

The agent republishes discovery and state when Home Assistant announces that MQTT is online. Its last will changes the entities to unavailable if the agent, host, or network connection fails.

## Screen and URL automations

Named screens are defined in `/etc/ha-kiosk-screens.json` on the frame. The live configuration currently provides `home` and `media`; Home Assistant also exposes `custom` while an arbitrary URL is active. After editing that file, restart `ha-kiosk-mqtt.service` to refresh the select options.

Select the configured home screen:

```yaml
actions:
  - action: select.select_option
    target:
      entity_id: select.picture_frame_living_room_frame_current_screen
    data:
      option: home
```

Select the now-playing dashboard by changing `option` to `media`.

Open another Home Assistant dashboard or any HTTP(S) link:

```yaml
actions:
  - action: text.set_value
    target:
      entity_id: text.picture_frame_living_room_frame_url
    data:
      value: http://dashboard.voe.dk:8123/dashboard-example/home
```

The agent accepts only HTTP(S) URLs with a host, rejects embedded credentials and whitespace, persists the selected URL, and navigates the existing Chromium tab through its loopback-only DevTools endpoint. Chromium, its window, and its authenticated profile remain open. A 180 ms fade-through-dark transition masks the document swap. Select `home` to return to `http://dashboard.voe.dk:8123/`.

The equivalent direct MQTT action is:

```yaml
actions:
  - action: mqtt.publish
    data:
      topic: frame/living-room-frame/cmd/url
      payload: http://dashboard.voe.dk:8123/dashboard-example/home
      qos: 1
      retain: false
```

Use the discovered switch, number, or light entities for display power and brightness automations. Command topics must not be retained; the agent publishes authoritative retained state after applying a command.
