# Calibration log

A running record of what we measured on the real Etch A Sketch and what we
changed because of it. Newest entry at the bottom. Values are in **machine
units** (what the app calls "mm"), not real millimetres, unless marked.

## Current settings

| Setting | Value | Set on | Why |
| --- | --- | --- | --- |
| Screen size | 385 x 250 units | 2026-12-04 | Calibrated by hand in the app (preset "pocket 2") |
| Backlash X (left knob) | 10.5 units | 2026-12-04 | 12 over-corrected by about 1.5, see entry 4 |
| Backlash Y (right knob) | 7 units | 2026-12-04 | Measured step 6.9 units (entry 2); confirmed in entry 4 |
| Drawing speed | 500 | default | |
| Swap motors | off | set by hand in the app | |

Saved by the server in `frontend/.etch-machine.json` (git-ignored).

## How we measure

```
 phone camera (adb) --> photo of the toy --> crop + rotate --> measure-grid.ts
                                                                    |
   Backlash tab: "Draw the test"  <-- change X / Y numbers <--------+
```

The Backlash tab's **Draw the test** button draws a grid
(`frontend/lib/machine/backlash-pattern.ts`). Each grid line is drawn in two
halves, from opposite directions of one knob. No backlash: each line is
straight. Backlash: each line has a step where the halves meet. The step size
is the backlash for that knob.

- Upright lines break at half height: left knob (X).
- Level lines break at half width: right knob (Y).

Tools in `tools/`:

- `shoot.sh <name>`: takes a photo with the Nothing phone's camera app over
  adb and pulls it. The phone looks at the toy from the side, so crop and
  rotate 90 degrees before measuring.
- `measure-grid.ts <photo> '<json>'`: traces each grid line and reports the
  step per line in machine units. The JSON gives rough pixel positions of the
  lines; see the entry 4 command for an example. Run it from the repo root
  with `bun`. It loads `sharp` from `backend/node_modules`.
- Sign of the steps: X step > 0 means the upper half of an upright line lies
  right of the lower half (under-corrected); X step < 0 means over-corrected.
  Y step near 0 means the level lines are straight.

Scale on this toy: about 6.4 units per real mm (385 units = 60 mm wide).

## Log

### 1. Scale and screen size (2026-12-04)

- The default config said 90 x 60. A test drawn 72 units wide measured 6 mm
  on the real screen, so 1 unit is about 1/12 mm with the board's current
  `$100`/`$101` = 80 steps/unit. We did **not** change the board's steps/mm.
- A guessed size of 660 x 440 was too big: the stylus hit the frame, and the
  serial port closed mid-drawing (possibly a stall resetting the board).
- The user then calibrated by hand in the app: **385 x 250 units**.

### 2. First backlash measurement, no correction (2026-12-04)

Photo: `2026-12-04_1-uncorrected.jpg`. Backlash set to 0, 0.

| Knob | Step per line (units) | Mean |
| --- | --- | --- |
| X (6 upright lines) | 9.8, 11.7, 12.0, 12.8, 12.0, 11.8 | 11.7 |
| Y (4 level lines) | 5.4, 7.7, 6.9, 7.5 | 6.9 |

- **Finding:** the step is about the same on every line, so backlash is close
  to constant across the screen. One number per knob can correct it.
- **Change:** backlash set to **X 12, Y 7**.
- Side note: upright and level lines are about 2.4 degrees from square in the
  photo. Camera angle or real skew: not yet known.

Measure command used:

```bash
bun docs/calibration/tools/measure-grid.ts photo.jpg '{"pitch":43.75,"midY":552,"midX":800,"vLower":[362,520,690,865,1030,1198],"vLowerRows":[600,850],"vUpper":[405,572,745,920,1085,1250],"vUpperRows":[235,510],"hLeft":[297,478,650,818],"hLeftCols":[330,750],"hRight":[278,450,625,790],"hRightCols":[850,1280]}'
```

### 3. Corrected run, drawn over the old grid (2026-12-04)

Photo: `2026-12-04_2-corrected-overlay.jpg`. Backlash 12, 7. Screen not shaken.

- By eye from a zoomed crop, the halves now meet: X within about 0.5 units,
  Y within about 1 unit. Old and new lines were too close for the tracer to
  separate, so these are estimates.
- **Finding:** each half-line stops about 2.5 units short of the meeting
  point, then creeps forward when the other knob moves (small hooks at the
  foot of upright lines). Likely drive stretch plus stylus friction. A fixed
  backlash value cannot fix this part.
- **Finding:** the whole second grid sits about 2.5 units left of the first.
  Cause unknown; check whether it repeats.

### 4. Clean corrected run (2026-12-04)

Photo: `2026-12-04_3-clean-12-7.jpg`. Screen shaken. Backlash 12, 7.

| Knob | Step per line (units) | Mean | Before (entry 2) |
| --- | --- | --- | --- |
| X (6 upright lines) | -1.4, -1.2, -1.2, -1.6, -1.9, -3.9 | -1.5 (first 5) | +11.7 |
| Y (4 level lines) | -1.7, 0.1, 1.3, 0.7 | +0.1 | +6.9 |

- **Finding:** the correction works. Steps fell from about 12 and 7 units to
  about 1.5 and 0 units.
- **Finding:** X is slightly over-corrected: the upper halves now lie about
  1.5 units left of the lower halves. 12 units of correction moved the step by
  13.2, so the X value should be about 12 - 1.5 = 10.5.
- The last upright line (nearest the right rail) reads -3.9. Its upper half
  was traced from fewer clean samples, so treat it as a possible outlier.
- Measurement noise is about +/- 1 unit (0.15 mm) per line, judging by the
  spread of the Y values.
- Still present: the half-lines stop about 2.5 units short of the meeting
  point (small gaps at half height and half width), and the hooks at the foot
  of each upright line. This is not backlash; see entry 3.
- Still present: upright lines lean -2.2 degrees and level lines +0.5 degrees
  in the photo, the same as entry 2. So the 2.7 degree skew is repeatable.
  Camera angle or real machine skew: not yet known.
- **Change:** backlash X set to **10.5**. Y stays at 7.

Measure command used:

```bash
bun docs/calibration/tools/measure-grid.ts photo.jpg '{"pitch":43.75,"midY":580,"midX":745,"vLower":[320,482,655,822,995,1163],"vLowerRows":[600,820],"vUpper":[325,490,662,830,1000,1168],"vUpperRows":[345,560],"hLeft":[320,492,670,838],"hLeftCols":[250,715],"hRight":[333,495,673,840],"hRightCols":[770,1240]}'
```

Gap analysis of the same photo (where the two halves of a line should meet):

| Lines | Gap per line (units) | Mean |
| --- | --- | --- |
| Upright (Y tips) | 4.6, 5.1, 5.4, 4.9, 4.9, 16.2 | 5.0 (first 5) |
| Level (X tips) | 2.3, 2.8, 3.6, 3.3 | 3.0 |

- **Finding:** the gaps are not backlash. With a fixed backlash that is
  correctly compensated, the two tips land on the same point, and the long
  lines show the compensation is correct. The gaps only appear where the
  stylus turns straight back without stopping.
- **Hypothesis (elastic lag):** the belts/strings stretch and the stylus drags
  in the powder, so the stylus trails the motor while moving. On a long line
  it catches up when the motor stops. At a tip, the motor reverses at once and
  the stylus never catches up. The curved hooks at the corners fit this too:
  the stylus is still catching up in one axis when the other axis starts.
- **Finding:** the right end is worse. The rightmost upright line has a
  -3.9 step (others about -1.4) and a 16 unit gap (others about 5). The user
  also sees misalignment grow to the right. Backlash compensation does not
  add up across reversals, so this is not cumulative backlash. Candidates:
  friction or string tension that changes across the travel, or a drift that
  builds along the pass (lost steps, or Y strokes dragging X).
- **Code finding (start of a drawing):** homing backs off only 1 unit
  (`HOME_BACKOFF`) with a raw jog, and `setOrigin()` then assumes the slack is
  taken up (`dir = [1, 1]`). With backlash 10.5 / 7, the first moves after
  homing lose about 9.5 / 6 units, so every dream is shifted down-left by
  that much. It shifts the whole drawing; it does not cause the gaps. The
  test runs in entries 2 to 4 did not home, so they are not affected.

Planned tests:

- Dwell at each reversal (G4) or a lower feed: if the gaps shrink, it is
  elastic lag.
- Mirror the grid (out pass right to left): if the bad zone stays on the
  right, it is position-dependent; if it moves to the end of the pass, it is
  drift.
- Return-to-start mark: draw a small cross at the start and again at the end
  at the same point. Any offset is lost steps.

### 5. Clean run with X 10.5, Y 7 (2026-12-04)

Result: _pending_ (waiting for a shake).
