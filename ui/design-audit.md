# Clock design audit

## Audit scope

- Surface: full-screen `/clock` route.
- Evidence: `/Users/vidigi/github/pictureframe-next/ui/design-audit/01-clock-before-polish.png`.
- User goal: a timeless ambient clock whose motion and geometry feel considered at any size.
- Accessibility target: readable time, no interaction dependency, resilient resizing, and reduced-motion support.

## Step 1 — Ambient clock

Health: good foundation with clear opportunities for motion and finishing polish.

### Strengths

- The black and graphite face, ivory hands, red second hand, and serif numerals form a coherent visual hierarchy.
- Numerals now occupy the hour-marker positions, leaving a clean rhythm of minor ticks between them.
- The responsive rectangular geometry reads correctly at the captured landscape viewport.
- The updating accessible label exposes the exact time without requiring the canvas to be interpreted.

### UX risks

- Hand positions follow their target angles directly. They are smooth while frames arrive consistently, but a delayed frame or resumed tab can produce a mechanical snap rather than a graceful catch-up.
- The hour and minute hands stop at the center pin. Short counter-tails would give the hands more visual mass and make their rotation through the pivot feel continuous.
- The current corner radius still reads slightly utilitarian beside the organic serif numerals and rounded hand caps.

### Accessibility risks

- The screenshot confirms strong large-scale contrast, but it cannot establish contrast ratios for the finest minute ticks.
- Continuous motion is appropriate for the clock, and reduced-motion behavior exists in code; screenshot evidence alone cannot verify that preference state.

### Recommendations

1. Add frame-rate-independent angular damping with shortest-path rotation and no overshoot.
2. Reset smoothing after long pauses so the display remains accurate instead of visibly catching up from stale time.
3. Extend the hour and minute hands slightly behind the pivot while keeping their widths constant and their caps round.
4. Increase the dial corner radius modestly to better connect the frame, typography, and hand language.
5. Keep the current restrained palette and spacing; additional decoration would weaken the design.

## Evidence limits

This is a single-state visual audit. Long-duration accuracy, display persistence, and reduced-motion behavior require runtime verification in addition to the captured screenshot.
