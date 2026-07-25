# Pictureframe UI

This workspace is for standalone web pages designed to be rendered full-screen on the picture frame. It exists for experiences that are too specialized, visual, or technically involved to build comfortably inside Home Assistant.

Experiences include:

- An analog clock designed as a full-screen visual object.
- A digital-art gallery with its own presentation, transitions, and media handling.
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

The analog clock is implemented at `/clock`. It is a full-screen live clock with a black and graphite face, a rectangular perimeter, responsive numerals and ticks, and fixed-width hands whose lengths adapt to their angle and the current viewport.

The clock is designed to remain balanced across portrait, landscape, square, unusually tall, and ultrawide displays. The default page remains the SvelteKit placeholder, and no hosting destination has been selected.

The gallery is implemented at `/gallery`. It loads a random public-domain modern painting from the Art Institute of Chicago on page load and replaces it every 30 minutes, uses the museum's IIIF image service for high-resolution delivery, and presents the current time, date, work title, date, and artist as an unobtrusive full-screen composition.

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
bun run lint
bun run build
bun run preview
```

## Deployment boundary

Hosting is intentionally unresolved. When a page has been deployed to a reachable HTTP(S) URL, it can be added as a named screen in the kiosk configuration or opened through Home Assistant's arbitrary-URL entity. Choosing and operating that hosting environment is separate from developing the pages in this folder.
