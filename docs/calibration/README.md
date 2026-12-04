# Calibrating the machine

How to set up the motorised Etch A Sketch so its drawings land where they
should: the screen size, and the slack in each knob (backlash). Everything is
done from the app at <http://localhost:3000/machine>. No camera is needed.

To calibrate with a camera and an AI agent instead, see
[`agent-calibration.md`](agent-calibration.md).

## Calibration log

Known-good calibrations, newest at the bottom. To reuse one, type its values
into the app (steps 1 and 3 below) and draw the test once to check it.

| Name | Date and time | Screen (units) | Backlash X | Backlash Y | Drawing speed | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| pocket 2 | 2026-12-04 13:29 GMT | 385 x 250 | 10.5 | 7 | 1000 | Grid lines straight within about 1 unit. X slack is about 11.8 at the left of the screen and 9.6 at the right, so the edges are off by about 1 unit |

Add a row each time you calibrate a machine or a new screen. Give it a new
name; do not edit old rows.

## Units

The app calls its numbers "mm", but they are the board's own units. On the
pocket toy, 1 real millimetre is about 6.4 units (385 units = 60 mm). Always
work in units: read steps off the grid by comparing them with the grid's
squares (step 4), not with a ruler.

## 1. Screen size

On the Machine tab, connect, then open **Calibration**:

- **Preset:** pick a saved size if this toy is already in the log above.
- **Manual:** jog the stylus into the bottom-left corner and press **Set
  bottom-left**. Jog into the top-right corner and press **Set top-right**.
  Then press **Save as preset** and use the same name as in the log.

## 2. Draw the backlash test

1. Shake the screen clear.
2. On the Backlash tab, press **Draw the test**. The machine finds its corner
   first if it needs to. The test runs at the drawing speed: about 12
   minutes at 500, about 6 at 1000.

The test draws a grid over the middle 70% of the screen, and a small cross
below and left of it at the start and again at the end.

```
 +--+-----+-----+-----+-----+-----+--+
 |  |     |     |     |     |     |  |
 +--+-----+-----+-----+-----+-----+--+
 |  |     |     |     |     |     |  |     upright lines: drawn in two halves
 +--+-----+-----+--. .+-----+-----+--+  <- that meet at half height (X knob)
 |  |     |     |     |     |     |  |
 +--+-----+-----+-----+-----+-----+--+
 |  |     |     |     |     |     |  |
 +--+-----+-----+-----+-----+-----+--+
 x                 ^
 |                 level lines: drawn in two halves that meet at half width
 the start/end     (Y knob)
 cross
```

Each line's two halves are drawn from opposite directions of one knob. With
the right backlash value they meet in one straight line. Too little or too
much, and the line has a step where the halves meet.

## 3. Read the steps and correct

Look where the halves of each line meet.

| Lines | Where they meet | What a step means | Correction |
| --- | --- | --- | --- |
| Upright lines | Half height | Top half right of the bottom half: too little X. Top half left: too much | Change **Left and right knob** by the step size |
| Level lines | Half width | Right half higher than the left half: too little Y. Lower: too much | Change **Up and down knob** by the step size |

Shake, draw the test again, and repeat until the lines are straight. Two
rounds were enough for pocket 2. Then add a row to the calibration log.

## 4. Sizing a step by eye

The grid squares give the scale. The square size in units is

```
pitch = 0.7 x min(screen width, screen height) / 4
```

For a 385 x 250 screen that is 43.75 units. A step that looks like a tenth
of a square is about 4 units. Steps under about 1 unit (0.15 mm on the
pocket toy) are hard to see and not worth chasing.

## What the test also shows

These are not backlash. Do not try to fix them with the backlash values.

- **Small gaps where the halves meet**, about 3 to 5 units, even when the
  lines are straight. The stylus stops a little short at each turn-back
  point. A pause at turn-backs was tried and did not help.
- **Small hooks** where upright lines meet the bottom line, and a curve on
  the straight line down to the cross.
- **The two crosses** should lie on top of each other. If they are apart,
  the machine lost its place during the test (lost steps), which is a
  mechanical or power problem.
- **A step that changes across the screen.** On pocket 2, the X step changed
  by about 2 units from the left of the grid to the right. One value can
  only be right in the middle.

## If the board drops out

On pocket 2, the board went silent several times, mostly while homing
pushed the motors into the frame. Check the power plug and adapter first.
After a power-cycle, the USB port can come back under a new name
(`/dev/cu.usbserial-110` became `/dev/cu.usbserial-10`), so pick the port
again on the Machine tab.

## History

The full notes from the session that produced pocket 2, with photos, are in
[`notes-2026-12-04.md`](notes-2026-12-04.md).
