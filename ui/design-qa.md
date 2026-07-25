# Clock design QA

## Comparison target

- Source visual truth: `/Users/vidigi/.codex/generated_images/019f994f-0c24-7b93-9ddc-ccc77188dd0b/call_xCoJc4nU4FHA5x0rGlWJd6d3.png`
- Implementation: `http://localhost:5173/clock?preview=10:08:36`
- Implementation screenshot: `/Users/vidigi/github/pictureframe-next/ui/design-qa/implementation-portrait.png`
- Combined comparison: `/Users/vidigi/github/pictureframe-next/ui/design-qa/comparison-portrait.png`
- Responsive evidence: `/Users/vidigi/github/pictureframe-next/ui/design-qa/responsive-contact-sheet.png`
- Rounded-corner annotation evidence: `/Users/vidigi/github/pictureframe-next/ui/design-qa/annotation-corner-fix-browser.png`
- State: frozen at 10:08:36 for a like-for-like hand-position comparison

## Capture normalization

- Source pixels: 1024 × 1536.
- Implementation CSS viewport: 1024 × 1536.
- Implementation canvas pixels: 1024 × 1536.
- Density: compared at 1:1 pixels with no downsampling.
- The implementation evidence combines the browser-rendered transparent canvas frame with the exact deployed background asset using its CSS `cover` crop. Browser inspection confirmed the main and canvas both measured 1024 × 1536 CSS pixels with no page overflow.
- The full-view comparison places the source and implementation side by side at equal size.
- No focused crop was necessary because the full-size comparison keeps the numerals, perimeter ticks, center pin, hand widths, and background texture clearly readable.

## Findings

- Fonts and typography: the larger second-pass numerals now carry the source hierarchy while retaining a thin, timeless system-sans treatment. The generated source's inconsistent warped glyphs were not reproduced; consistent readable numerals are an acceptable P3 variation.
- Spacing and layout rhythm: the rounded rectangular perimeter, centered pivot, numeral inset, and tick rhythm remain balanced at portrait, square, landscape, narrow portrait, and ultrawide sizes.
- Colors and visual tokens: the implementation matches the source's black edges, restrained graphite center, warm ivory markings, and muted red second hand.
- Image quality and asset fidelity: the generated matte-black texture is sharp, centered, and uses a cover crop at every aspect ratio. There are no placeholders or stretched source screenshots.
- Copy and content: all twelve hour numerals are present and correctly ordered. There is no extraneous UI copy.
- Interaction and accessibility: the default route uses live local time with smooth hand movement; `?preview=10:08:36` provides a deterministic comparison state. The clock exposes an updating accessible time label.

## Comparison history

1. First pass: P2 — numerals were visibly smaller and lighter than the approved source.
2. Fix: increased the responsive numeral scale from 7.2% to 9% of the shortest viewport side while preserving minimum and maximum bounds.
3. Second pass: the revised 1024 × 1536 comparison has no actionable P0, P1, or P2 mismatch. The fixed-width hands intentionally replace the source's tapered treatment per the user's direction.
4. Browser annotation: P2 — diagonal tick marks could cross the rounded perimeter because their endpoints used an ordinary rectangular intersection.
5. Fix: tick endpoints now intersect the actual rounded rectangle before applying their inward spacing. Post-fix browser and responsive captures show all tick caps contained by the border.

## Responsive verification

- 1024 × 1536 portrait
- 1024 × 1024 square
- 1536 × 1024 landscape
- 390 × 844 narrow portrait
- 1920 × 720 ultrawide

At every size, the dial and typography derive from the live viewport. Each hand intersects a viewport-derived inner rectangle, so its length changes with angle while its stroke width remains constant from pivot to endpoint.

## Runtime verification

- Primary behavior tested: live time rendering, deterministic preview state, and resize-driven redraw.
- Browser console errors and warnings: none.
- Page title: `Clock`.
- Page overflow: none.

## Follow-up polish

- P3: a bundled display font could push the numerals closer to the mockup's contour typography if that becomes preferable to the current restrained system-sans face.

final result: passed
