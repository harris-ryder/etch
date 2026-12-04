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
| Reversal dwell | 0 (off) | 2026-12-04 | 0.5 s was tried in entry 5 and did not help |
| Drawing speed | 1000 (200%) | 2026-12-04 | To fit a dream in about 10 minutes, see entry 8 |
| Dream detail | "Optimise for the pocket" on, "Go over dark lines" off | 2026-12-04 | Set in the browser's Algorithm tab, see entry 8 |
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

### 5. Combined test: X 10.5, Y 7, 0.5 s dwell, start/end marks (2026-12-04)

Changes before this run:

- New config `reversalDwell` (seconds). The driver sends `G4 P<s>` before
  any move that reverses a knob, so a lagging stylus can catch up.
- The test pattern now draws a small cross below-left of the grid at the
  start, and again at the same point at the end. Both are reached from the
  grid's corner, so the knobs arrive turning the same way.

What each part of the result tells us:

| Look at | Compare with entry 4 | Meaning |
| --- | --- | --- |
| Y tip gaps (upright lines) | was about 5 units | Smaller: elastic lag confirmed. Same: not lag |
| X tip gaps (level lines) | was about 3 units | Confounded: the X backlash also changed (12 to 10.5), which alone can widen these by up to 1.5 |
| X step (upright lines) | was -1.5 | Near 0: X 10.5 is right |
| Hooks at corners | present | The dwell is only at reversals, not corners, so hooks should stay. If they go, the cause is different |
| The two crosses | new | Offset between them: the machine lost its place (lost steps or drift) |

Photos: `2026-12-04_4-dwell-marks.jpg`, `2026-12-04_4-cross-zoom.png`.

| Measure | Entry 4 (X 12, no dwell) | Entry 5 (X 10.5, 0.5 s dwell) |
| --- | --- | --- |
| X step per upright line, left to right | -1.4, -1.2, -1.2, -1.6, -1.9, -3.9 | +1.3, +1.1, 0, -0.1, -0.5, -0.9 |
| X step, mean | -1.5 | +0.15 |
| Y step per level line, top to bottom | -1.7, 0.1, 1.3, 0.7 | -1.7, -0.5, 0.8, 0.1 |
| Y tip gaps (upright lines) | 4.6, 5.1, 5.4, 4.9, 4.9 | 6.2, 6.4, 2.3, 3.6, 7.7 (one misread dropped) |
| X tip gaps (level lines) | 2.3, 2.8, 3.6, 3.3 (mean 3.0) | 4.9, 4.4, 5.4, 4.6 (mean 4.8) |

- **Finding:** X 10.5 is right on average (mean step +0.15). Y 7 is still
  right (mean -0.3).
- **Finding: the X slack depends on position.** In both runs the X step
  falls by about 2.2 units from the left line to the right line. The true X
  slack is about 11.8 at the left of the grid and about 9.6 at the right.
  One number can only be right in the middle. The error at the edges is
  about 1 unit (0.15 mm).
- **Finding: the dwell did not help.** The Y tip gaps did not shrink. The X
  tip gaps grew by 1.8, which matches the 1.5 drop in X backlash, not the
  dwell. So the stylus is not slowly catching up over time.
- **Finding:** the tip gaps respond to backlash compensation one to one. So
  at a tip, the stylus behaves as if the slack were about 5 units larger
  than on the long lines.
- **Finding: the two crosses lie on top of each other**, within about 1 unit
  as far as the photo shows. No lost steps over a full test.
- **Finding: the straight diagonal to the cross is drawn as a curve.** The
  end of the test runs left along the bottom rail and then diagonally down
  and left to the cross. The line leaves the rail early and bends: Y hardly
  moves at first, though Y was not reversing. The end point is in the right
  place.
- **New hypothesis (stiction plus stretch):** when a knob stops, the belt
  stretch cannot overcome the stylus's static friction, so the stylus stops a
  few units short. Waiting does not help, as nothing moves it. When the other
  knob moves, the vibration breaks the friction and the stylus slides the
  rest of the way. This fits all four signs: the gaps at tips, no help from
  the dwell, the hooks at corners, and the curved diagonal.
- **Change:** reversal dwell set back to 0, as it slows dreams for no gain.

Next tests:

- Reversal overshoot: at each reversal, go past the tip by a few units and
  come back, to push the stylus through the friction. If the tip gaps close,
  make the overshoot a calibrated setting.
- Position-dependent X backlash (left and right values, interpolated):
  worth it only if 0.15 mm at the edges matters for drawings.

### 6. First dream after calibration: board lost power, then homing failed (2026-12-04)

- The power plug fell out before the dream reached the board. Reconnected.
  The power-up cleared the origin, as expected.
- The next dream homed (the push into the corner finished), but the origin
  was never set. The strokes were then refused without a message, so the
  page drew the dream but the machine did nothing.
- Running homing again by hand worked (27.8 s). The cause of the first
  failure is unknown: the page drops the error, and the route did not log it.
- **Change (code):** `home()` now writes the reason to the machine log
  before it fails, so the next failure can be seen.
- Second power drop of the session (the first was during the oversize test
  in entry 1). Check that the plug is firmly in.

### 7. First dream on the calibrated machine (2026-12-04)

Photo at about 20%: `2026-12-04_5-first-dream-20pct.jpg`. Backlash 10.5, 7.
Drawn with "Draw the picture" on the Machine tab.

- The picture fills the screen and stays clear of the frame. The outlines
  are coherent, and closed shapes close.
- Firm strokes show as doubled lines. That is the pressure passes ("go over
  dark lines"), drawn a hair apart on purpose.
- **Finding: it is slow.** 28,366 points at F500 run at about 1.25 points
  per second, so about 5 hours for one dream. The test grid (68 points of
  long lines) takes 11 minutes; a dream is thousands of tiny moves, and
  each one is a separate G1 that GRBL must slow down for.
- Stopped at about 20%. Too slow to be useful.

### 8. Making dreams fit in about 10 minutes (2026-12-04)

Offline model of machine time (`dreamtime.ts`: same mapping, backlash 10.5
and 7, straight-line time only, so the real machine is somewhat slower). Same
dream, "a lighthouse on a cliff above a stormy sea, with a small boat".

| Version | Points | Reversals | Drawn units | Take-up units | Minutes at F1000 |
| --- | --- | --- | --- | --- | --- |
| Full, pressure passes on | 83,511 | 40,005 | 102,488 | 307,899 | 410 |
| Full, no pressure passes | 28,299 | 11,705 | 37,730 | 89,968 | 128 |
| Full picture traced at 384 px | 12,697 | 4,255 | 19,679 | 33,016 | 53 |
| **Pocket picture (new), 512 px** | 1,761 | 279 | 5,221 | 2,083 | **7.3** |

- **Finding:** backlash take-up is about 70% of a full dream's time. Every
  tiny wobble in a traced pencil line reverses a knob, and each reversal
  turns that knob 7 to 10.5 units with the stylus standing still.
- **Finding:** a lower trace resolution alone does not work. The sketch
  turns into tangles and still takes about an hour
  (`2026-12-04_6-resolution-sweep.png`).
- **Change (code):** "Optimise for the pocket" now changes the picture, not
  only its placement. The planner is asked for one main subject and one or
  two simple things around it, in 2 or 3 parts. The image model is asked for
  thick, clean, single marker outlines with no shading or detail
  (`POCKET_STYLE` in `backend/src/pipeline/style.ts`). It is traced at
  512 px with a plain mask (`POCKET_SIZE`). Result:
  `2026-12-04_7-pocket-picture.png` and `2026-12-04_7-pocket-trace.png`.
- **Change:** drawing speed set to **1000** (200%).

### 9. Pocket detail raised (2026-12-04)

The user judged the first pocket pictures too simple and asked for about
double. The planner now allows one main subject, one or two smaller figures
or things, a simple setting, a few inner lines per thing, and 3 or 4 parts.
The image style asks for 3 to 5 shapes, picture-book style.

Same dream, two new pictures (`2026-12-04_8-pocket-v1-v2.png`: first pocket
version on the left, two new ones to the right):

| Version | Points | Minutes at F1000 (straight-line model) |
| --- | --- | --- |
| Pocket v1 | 1,761 | 7.3 |
| Pocket v2, picture 1 | 2,490 | 10.3 |
| Pocket v2, picture 2 | 2,479 | 10.3 |

About 1.4x the line and time of v1. A full 2x would model at about 15
minutes, and the real machine is slower than the model.

### 10. Board stopped answering (2026-12-04)

- During a dream the board went silent: no status reports, no reply to
  commands. The USB port stayed open, so the USB chip had power but the
  controller did not answer. Reconnecting found nothing that answered like
  GRBL. Both plugs looked fully in (photo check).
- The user power-cycled it. The USB port came back under a new name,
  `/dev/cu.usbserial-10` (was `-110`). Connecting to the new name worked.
- Third drop-out of the session (entries 1 and 6, plus one unrequested
  board restart seen in the log). Suspect the power supply, since homing
  stalls the motors against the frame and draws the most current.

### 11. Homing makes the board go silent (2026-12-04)

- With the new error log (entry 6), the cause of a failed homing showed:
  "Homing failed, so the drawing will not be sent: The board stopped
  answering". The board went silent for more than 1.5 s while the motors
  were stalled against the frame. A second homing straight after worked.
- Fits the power-supply suspicion in entry 10: the stall draws the most
  current. Ideas to try: home slower (`HOME_FEED` is 1200, was 600), or push
  less far past the corner (`HOME_OVERSHOOT` 1.15).
- The dream that followed had 7,955 points at F1000 and ran at about 7
  points a second, so about 19 minutes. Pocket pictures vary more than the
  two offline tests (about 2,500 points) suggested.
