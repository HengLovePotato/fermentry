---
status: accepted
date: 2026-12-25
---

# Readiness from recent readings, ABV by the simple formula

## Context and problem statement

The question every brewer asks is "is it done?". For sugar ferments the usual answer is a stable
gravity; for lacto ferments and kombucha it is a pH the brewer chose. We also want ABV and
attenuation. Which rules and formulas should Fermentry use?

## Decision drivers

- Match the rules homebrewers already use, so the app's advice is familiar and checkable.
- Be honest about estimates.
- Keep the maths pure and unit-tested.

## Considered options

1. Stable = the last three gravity readings within 0.001 over at least 48 hours; ABV =
   (OG − FG) × 131.25; pH done when at or below the brewer's target.
2. Fit a curve to the readings and predict the final gravity.
3. Only show numbers, no readiness advice.

## Decision outcome

Chosen option 1, in `src/lib/domain/readings.ts`:

- **Stable:** three most recent gravity readings, spread ≤ 0.001, spanning ≥ 48 hours.
- **At target:** current gravity within 0.002 of the target FG (still waits for stability).
- **Stuck:** stable but above the target FG: the message suggests warming or rousing the yeast.
- **Slowing:** dropping under one gravity point a day.
- **Days to target:** a straight-line estimate from the latest drop rate, labelled as rough in the UI.
- **ABV:** (OG − FG) × 131.25, a common homebrew approximation. OG is the entered OG, or the first
  gravity reading.
- **pH:** reached when the latest pH is at or below the batch's target. Fermentry does not claim a
  pH is safe; the brewer sets the target.
- **Packaging guard:** a batch of a gravity-tracked kind (beer, wine, cider, mead) needs at least one
  gravity reading before it can be packaged, so ABV can be worked out.

### Consequences

- Good: simple, explainable rules with unit tests for each branch.
- Bad: the simple ABV formula reads a little high for very strong ferments (big meads and wines). A
  more exact formula can replace `abv()` without touching callers.
- Bad: the straight-line estimate is optimistic near the end of fermentation, which the UI says.
