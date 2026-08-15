# Spotify visualizer design QA

## Experience

- Route: `/media`
- Preview: `/media?preview=playing`
- Composition: full-width vinyl at the top, track and artist below, pure black background
- Motion: continuous 12-second physically rendered record rotation, stopped record while paused, reduced-motion fallback
- Material: textured GLB record with its original PBR maps, viewed through a slightly offset perspective camera with 4x multisampling, 1.25x supersampling, FXAA, and SMAA to suppress groove shimmer
- Lighting library: Moon Lab, Glasshouse Interior, University Workshop, and Modern Bathroom form the complete production random pool with approved orientations
- Lighting tuner: `/media?lighting=1` exposes the four production HDRIs with live azimuth and elevation controls and reproducible URL state
- Reveal and transitions: the vinyl remains hidden until the GLB, HDRI, and initial artwork are ready; it then fades and deblurs into place, later artwork crossfades in the existing Three.js scene, and track metadata transitions with restrained movement and blur
- Environment rotation: the next HDRI is fetched and decoded off-thread after 12 minutes, prewarmed on the GPU during idle time, and crossfaded on the first track change after 15 minutes; a two-minute fallback prevents an indefinitely static environment
- Playback motion: play and pause ease the angular velocity, with a subtle damped settle when rotation stops
- Controls: no progress indicator, playback buttons, pointer-dependent UI, or scrolling

## Responsive verification

| Viewport                  | Evidence                           | Result |
| ------------------------- | ---------------------------------- | ------ |
| 752 × 1128 frame portrait | `design-qa/spotify-portrait.png`   | Passed |
| 390 × 844 narrow portrait | `design-qa/spotify-narrow.png`     | Passed |
| 1024 × 1024 square        | `design-qa/spotify-square.png`     | Passed |
| 1920 × 720 ultrawide      | `design-qa/spotify-ultrawide.png`  | Passed |
| 752 × 1128 long title     | `design-qa/spotify-long-title.png` | Passed |

The record and metadata remain fully contained without document overflow. The frame portrait keeps a 34-pixel top inset, renders the record at 712 pixels wide, and leaves a deliberate black separation before the metadata. The long-title fixture remains above the artist line and inside the viewport.

Paused and idle previews contain no buttons, inputs, or progress elements. Paused playback preserves the current artwork and text while stopping the record. Idle playback shows a restrained waiting state.

The lighting controls are intentionally opt-in. They are absent from the normal kiosk route and use native labelled controls when enabled for visual development.

## Data and resilience

- Spotify client secret and refresh token are imported only through SvelteKit's private server environment.
- The browser calls the same-origin `/api/spotify/current` endpoint and receives only mapped display metadata.
- Missing credentials return a cache-disabled `503` response without exposing server values.
- Access tokens are reused until shortly before expiry, then refreshed server-side.
- A rejected access token is refreshed once; `429` responses preserve Spotify's retry interval.
- Changed album art is preloaded before the visible track state is replaced.
- The visualizer retains the last good track during transient failures and reconnects automatically.

## Project verification

- `bun run format`
- `bun run check`
- `bun run lint`
- `bun run build`
- `git diff --check`

All checks passed with zero Svelte errors or warnings.
