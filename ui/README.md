# Pictureframe UI

This workspace is for standalone web pages designed to be rendered full-screen on the picture frame. It exists for experiences that are too specialized, visual, or technically involved to build comfortably inside Home Assistant.

Experiences include:

- An annual-calendar digital clock designed for full-screen ambient presentation.
- A digital-art gallery with its own presentation, transitions, and media handling.
- A live Spotify vinyl visualizer driven by server-side playback data.
- Other ambient or information-focused pages that benefit from a dedicated web application.

## Relationship to the kiosk

This application is not the kiosk operating system, the Home Assistant integration, or a replacement for the normal Home Assistant dashboard.

The intended flow is:

```text
develop a page in ui/
  → deploy it to a separate web host
  → register or send its HTTP(S) URL through Home Assistant
  → the existing Chromium instance navigates to it on the frame
```

The kiosk host does not serve this project. Host control, MQTT discovery, screen power, brightness, URL validation, browser supervision, and page switching remain implemented by the repository-level kiosk scripts.

## Current status

The annual-calendar clock is implemented at `/clock`. It uses a flat black background, locally bundled Geist 400 typography, and a small lower-left 24-hour `HH:mm` readout with the current year below. Twelve month columns contain exactly one dot per calendar day, including February 29 in leap years. Every column starts on the same day-1 baseline, the calendar's top margin matches its side margins, shorter months stop earlier, and the month initials share a baseline below the full 31-row field. Past days are warm ivory, today alone is muted burnt orange, and future days are dim graphite. Saturdays and Sundays use slightly dimmer shades based on their actual local weekdays; today's orange takes precedence.

The clock uses the browser's local time and calendar, updates at minute boundaries, and refreshes immediately on visibility, focus, or page restoration. It provides a screen-reader description without live announcements. The layout remains balanced across portrait, landscape, square, narrow, and ultrawide displays without scrolling. The default page remains the SvelteKit placeholder, and no hosting destination has been selected.

For a deterministic visual preview, use `/clock?preview=2026-09-30T17:20`. A time-only preview such as `/clock?preview=17:20` uses today's local date. Invalid preview values fall back to the live clock; ordinary `/clock` always uses live local time.

The gallery is implemented at `/gallery`. It loads a random public-domain modern painting from the Art Institute of Chicago on page load and replaces it every 30 minutes, uses the museum's IIIF image service for high-resolution delivery, and presents the current time, date, work title, date, and artist as an unobtrusive full-screen composition.

The Spotify visualizer is implemented at `/media`. It presents the currently playing song as a full-screen spinning vinyl record with the album artwork as its label and the track and artist below it. Three.js renders the textured GLB record while preserving its original base-color, normal, metallic/roughness, and ambient-occlusion maps. Production randomly selects among four approved HDRIs, each with its own calibrated azimuth and elevation. It has no playback controls or progress indicator. The record stops unobtrusively when playback pauses, polls more slowly when idle, preloads changed artwork, and reconnects automatically after transient API failures or rate limiting.

Add `lighting=1` to the media URL to open the lighting tuner, for example `/media?lighting=1`. The tuner can switch among the four production HDRIs and adjust their azimuth and elevation without reloading the page. The current environment and orientation are stored in the URL so a combination can be copied exactly. Every installed environment is part of the normal `/media` random rotation.

## Spotify setup

The currently-playing endpoint contains private user data, so Spotify's client-credentials flow is insufficient. The hosted SvelteKit server uses the Authorization Code flow and keeps the client secret and refresh token out of the browser.

Copy `.env.example` to `.env` and set:

```dotenv
SPOTIFY_CLIENT_ID=your_client_id
SPOTIFY_CLIENT_SECRET=your_client_secret
SPOTIFY_REFRESH_TOKEN=generated_refresh_token
SPOTIFY_REDIRECT_URI=http://127.0.0.1:5174/callback
SPOTIFY_MARKET=DK
```

Create an app in the [Spotify Developer Dashboard](https://developer.spotify.com/dashboard), add `http://127.0.0.1:5174/callback` as an exact redirect URI, set the client ID and secret locally, and run:

```sh
bun run spotify:authorize
```

The command opens Spotify's authorization page, requests only `user-read-currently-playing`, and prints the `SPOTIFY_REFRESH_TOKEN` value after approval. Add that value to the local `.env` and to the hosting provider's server-side environment. Never commit `.env` or place these values in public environment variables.

Spotify access tokens are refreshed automatically. Spotify currently gives refresh tokens a six-month lifetime, so rerun `bun run spotify:authorize` when authorization expires. Development-mode Spotify apps require the account owner to have Premium and limit access to allowlisted users.

The server endpoint is `/api/spotify/current`. It returns only the current track's safe display fields, never caches responses, retries one expired access token, and forwards rate-limit backoff to the visualizer. The optional `SPOTIFY_MARKET` is used only as an API fallback; the authorized account's country takes precedence.

For visual development without Spotify credentials, use `/media?preview=playing`. The preview also accepts `long`, `paused`, or `idle`.

## Display assumptions

Pages should be designed for unattended, full-screen presentation:

- Treat the current portrait frame as the primary target while remaining responsive.
- The deployed frame currently exposes a `1504x2256` logical X desktop with Chromium scaling set to `2`.
- Avoid layouts that depend on browser chrome, scrolling, hover, a visible pointer, or routine user input.
- Provide deliberate loading, empty, offline, and recovery states.
- Keep long-running animation and media playback smooth and stable.
- Do not embed Home Assistant, MQTT, or hosting credentials in client-side code.

These are current deployment facts, not permission to hard-code one physical resolution throughout the application.

## Local development

The scaffold uses SvelteKit, TypeScript, Tailwind CSS, the Node adapter, and Bun.

```sh
cd ui
bun install
bun run dev
```

Useful checks:

```sh
bun run check
bun run test:clock
bun run lint
bun run build
bun run preview
```

## Deployment boundary

Hosting is intentionally unresolved. When a page has been deployed to a reachable HTTP(S) URL, it can be added as a named screen in the kiosk configuration or opened through Home Assistant's arbitrary-URL entity. Choosing and operating that hosting environment is separate from developing the pages in this folder.
