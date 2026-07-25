# Gallery design QA

## Source

- Collection: Art Institute of Chicago public API
- Selection: public-domain paintings classified as modern and contemporary art
- Delivery: the API-provided IIIF base URL with 1686-pixel-wide images
- Loading: one search request on page load and every 30 minutes, followed by preloading the selected image
- Variety: the eight most recent artwork IDs are excluded when possible within the browser session

## Responsive verification

| Viewport                  | Evidence                          | Result |
| ------------------------- | --------------------------------- | ------ |
| 752 × 1128 frame portrait | `design-qa/gallery-portrait.png`  | Passed |
| 390 × 844 narrow portrait | `design-qa/gallery-narrow.png`    | Passed |
| 1024 × 1024 square        | `design-qa/gallery-square.png`    | Passed |
| 1920 × 720 ultrawide      | `design-qa/gallery-ultrawide.png` | Passed |

The full artwork remains visible with `object-fit: contain`, while a blurred copy provides an ambient edge treatment. Time, localized date, title, artwork date, artist, and source remain legible without page overflow at every tested viewport.

Reload testing selected a different artwork while retaining the same page and layout. The selected image completed at 1686 pixels wide, `aria-busy` returned to `false`, and the browser console contained no warnings or errors.

## Project verification

- `bun run format`
- `bun run check`
- `bun run lint`
- `bun run build`

All checks passed with zero Svelte errors or warnings.
