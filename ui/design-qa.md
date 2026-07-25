# Clock design QA

## Comparison target

- Selected visual truth: `/Users/vidigi/.codex/generated_images/019f994f-0c24-7b93-9ddc-ccc77188dd0b/call_GD4zrlZ5X53y3hXyvLCS0y3R.png`
- Implementation: `http://localhost:5173/clock?preview=10:08:36`
- Primary device screenshot: `/Users/vidigi/github/pictureframe-next/ui/design-qa/engraved-rail-portrait.png`
- Same-aspect implementation screenshot: `/Users/vidigi/github/pictureframe-next/ui/design-qa/engraved-rail-ultrawide.png`
- Full-view comparison: `/Users/vidigi/github/pictureframe-next/ui/design-qa/engraved-rail-comparison.png`
- Focused perimeter comparison: `/Users/vidigi/github/pictureframe-next/ui/design-qa/engraved-rail-perimeter-comparison.png`
- Responsive evidence: `/Users/vidigi/github/pictureframe-next/ui/design-qa/engraved-rail-responsive-contact-sheet.png`
- Entry-animation evidence: `/Users/vidigi/github/pictureframe-next/ui/design-qa/entry-animation-contact-sheet.png`
- Reduced-motion evidence: `/Users/vidigi/github/pictureframe-next/ui/design-qa/entry-reduced-motion.png`
- State: frozen at 10:08:36; the date complication uses the current local date.

## Capture normalization

- Selected source pixels: 2048 × 768.
- Source normalized to 1920 × 720, preserving its exact 8:3 aspect ratio.
- Same-aspect implementation CSS viewport and screenshot: 1920 × 720 at device pixel ratio 1.
- Primary rotated-laptop CSS viewport and screenshot: 752 × 1128 at device pixel ratio 1. This represents the deployed 1504 × 2256 portrait desktop at the configured 2x Chromium scaling.
- The full-view comparison places the normalized source and same-aspect implementation side by side.
- The focused comparison uses equal 1920 × 240 crops of the top perimeter, keeping the rail, numerals, tick gap, typography, and rounded corners legible.

## Findings

- Fonts and typography: all dial text uses the bundled Instrument Serif 400 web font. Numeral scale, optical centering, and warm-ivory hierarchy are consistent across layouts. The smaller date and month labels use the same face at reduced opacity.
- Spacing and layout rhythm: numerals interrupt one rounded perimeter rail instead of competing with a second marker system. Each minute tick sits fully inside the dial with a responsive gap from the rail. The 2:3 portrait composition has balanced top, side, corner, and bottom spacing with no overlap or clipping.
- Colors and visual tokens: the implementation preserves the selected graphite center, black edges, warm ivory rail and markings, ivory fixed-width hands, and restrained red second hand.
- Image quality and asset fidelity: the existing matte-black background asset remains sharp and cover-cropped without distortion. No selected visual asset was replaced by a placeholder.
- Copy and content: all twelve hour numerals are present and correctly ordered. The current abbreviated month and day are split around 6 as a quiet perimeter complication, an intentional extension requested after the selected image.
- Interaction and accessibility: live local time and date update continuously. `?preview=10:08:36` provides a deterministic hand state. The accessible clock label includes the rendered time, day, and month.

## Comparison history

1. The previous dial placed numerals inside an independent minute scale, producing two unrelated perimeter systems.
2. The selected engraved-rail direction moved numerals onto the rail, cut clean gaps around their measured glyph bounds, and tied the minute marks to the same rounded-rectangle geometry.
3. The first implementation centered ticks across the rail. The ticks were moved fully inside the dial.
4. The rail and ticks were initially too light relative to the selected source. Both weights were increased together.
5. The ticks initially touched the rail after moving inward. A responsive 3–9 px visual gap now separates each tick cap from the rail.
6. The hour and minute counter-tails were reduced beneath the center pin, removing the visible crossing without changing their fixed-width geometry.
7. The final full-view and focused comparisons show no remaining actionable P0, P1, or P2 mismatch. The date complication is the only intentional source extension.

## Responsive verification

- 752 × 1128 deployed portrait target
- 1024 × 1024 square
- 1536 × 1024 landscape
- 1920 × 720 ultrawide source-match viewport
- 390 × 844 narrow portrait

Every layout derives the rail, rounded corners, numeral positions, tick lengths, tick gap, date complication, hand endpoints, and stroke widths from the live viewport. No tested viewport has document overflow.

## Entry-animation verification

- 0 ms: fully black first frame.
- 850 ms: graphite atmosphere, rail, and inner tick rhythm begin to surface.
- 2000 ms: numerals have settled into the rail and the ivory hands have extended from the center pin.
- 3100 ms: the red second hand and split date complication are present while final contrast continues to settle.
- 4150 ms: the face has reached its complete resting state.
- Svelte `Tween` drives the deterministic 4000 ms canvas timeline. Svelte fade transitions reveal the background atmosphere and dismiss the black curtain.
- `prefers-reduced-motion: reduce` bypasses the four-second choreography, removes the curtain within the first post-load frame, and renders the resting face immediately.

## Runtime verification

- Primary behavior tested: live rendering, deterministic preview state, four-second page-load entrance, date and month rendering, resize-driven redraw, and accessible labeling.
- Browser console errors and warnings: none.
- Page title: `Clock`.
- Page overflow: none at all five tested sizes.
- Static validation: formatting, Svelte diagnostics, lint, and production build all pass.

## Follow-up polish

- P3: the selected generated source uses a slightly heavier hour hand. The implementation keeps the current hand weight because the current refinement request was scoped to the perimeter and the existing hands remain clear on the primary portrait display.

final result: passed
