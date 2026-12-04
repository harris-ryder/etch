# Agent calibration with a camera

Instructions for an AI agent that can see the Etch A Sketch through a camera
and calibrate its backlash in a loop. A person stays in the loop for one
thing only: shaking the screen, which the machine cannot do.

Read [`README.md`](README.md) first. It explains the test pattern, the units,
and how to read a step. This file only adds how to run it from a shell.

## The loop

```
          +--------------------------------------------+
          |                                            |
          v                                            |
  ask the person to shake --> start the test --> wait for the job to end
                                                       |
                                                       v
          change X and Y <-- measure the steps <-- photo, crop, rotate
               |
               +--> all steps under 1 unit? --> add a row to the calibration log, stop
```

## What must be running

- The app: `bun dev` from the repo root, serving <http://localhost:3000>.
- The board, connected on the Machine tab with its screen size set.
- A camera the agent can trigger, pointed at the toy's screen. On the
  original setup this is a phone on adb with its camera app open, and
  [`tools/shoot.sh`](tools/shoot.sh) takes a photo (see "Camera" below).

## Talking to the machine

Every action is a `POST` to `/api/machine` with an `action`:

```bash
m() { curl -s -X POST http://localhost:3000/api/machine \
        -H 'Content-Type: application/json' -d "$1"; echo; }

m '{"action":"ports"}'                                   # list serial ports
m '{"action":"connect","port":"/dev/cu.usbserial-10"}'   # connect
m '{"action":"config","config":{"backlash":[10.5,7]}}'   # set backlash X, Y
m '{"action":"backlashTest"}'                            # draw the test (homes first if needed)
m '{"action":"stop"}'                                    # stop whatever is moving
```

Every answer is `{"ok":true,...}` or `{"ok":false,"error":"..."}`.

State, settings and the machine log stream from `GET /api/machine/events`
as server-sent events. The first event (`hello`) has everything:

```bash
curl -s --max-time 3 http://localhost:3000/api/machine/events | head -c 20000
```

- `state.connected`, `state.state` (`Idle`, `Run`, `Jog`, `Alarm`...),
  `state.homed`, and `state.job` (`{name, sent, total}` while drawing).
- `config`: the screen size, backlash and drawing speed now in use.
- `log`: the last lines of the machine log. Look here for errors.

The test is finished when a job named `backlash test` has been seen and
`state.job` is `null` again. Keep one `curl -N` open on the event stream and
wait for that, rather than polling.

## Each round

1. **Ask the person to shake the screen.** Wait for them to say it is done.
   Never draw over an old grid: the old and new lines lie a few units apart
   and cannot be told apart in a photo.
2. **Start the test** with `backlashTest`, and wait for it to end.
3. **Take a photo**, crop it to the toy's screen, and rotate it so the grid
   is upright. Check the orientation with the start cross: it must be just
   below and left of the grid's bottom-left corner.
4. **Measure** the steps (below).
5. **Change the backlash** with `config`: add the mean X step to X, and the
   mean Y step to Y, using the signs below.
6. Repeat until every mean step is under 1 unit. Then add a row to the
   calibration log in `README.md`, with a new name, the date and time, and
   the values.

## Measuring

The grid's lines are on a square pitch of `0.7 x min(width, height) / 4`
units. On a 385 x 250 screen that is 43.75 units, with 6 upright lines and
4 level lines inside the frame. Measure the pitch in pixels between two neighbouring upright lines;
that converts pixels to units for this photo.

| Lines | Look at | Step | Sign |
| --- | --- | --- | --- |
| Upright lines (X knob) | Half height, where the top and bottom halves meet | Sideways distance between the two halves' centre lines | Top half to the right: positive, add to X. To the left: negative |
| Level lines (Y knob) | Half width, where the left and right halves meet | Up-down distance between the two halves' centre lines | Right half higher: positive, add to Y. Lower: negative |

- Zoom in on each meeting zone. Fit each half as a straight line over most of
  its length and compare the two at the meeting point. A single pixel at the
  very tip is not reliable: tips stop a few units short (see below).
- Average the lines of each knob. Treat one line far from the others as an
  outlier. On pocket 2 the rightmost upright line read wrong once.
- Expect about plus or minus 1 unit of noise per line. Do not chase steps
  smaller than that.
- Report a trend across the screen as well as the mean. On pocket 2 the X
  step changed by about 2 units from left to right.

## Things that are not backlash

Do not change the backlash values for these:

- Gaps of 3 to 5 units where the halves of a line meet.
- Small hooks at the foot of upright lines, and a curve on the straight
  line down to the cross.

Do report these:

- **Two crosses that do not lie on top of each other.** The machine lost its
  place during the test. Stop and tell the person; it is mechanical or power.
- **A grid that is not square** in several photos taken from different
  angles. One photo cannot tell camera angle from a real skew.

## Camera

`tools/shoot.sh <name>` is local to the original setup: a Nothing phone
(model A024) on adb, with its camera app open and pointed at the toy. It taps
fixed screen positions to wake the preview and take the photo, then pulls
the newest photo to `$PHOTO_DIR/<name>.jpg`. On any other phone or camera,
write your own equivalent.

On that setup the phone sees the toy sideways. This crops the screen and
turns it upright (offsets depend on where the phone is mounted):

```bash
sips -c 1620 1060 --cropOffset 670 1860 photo.jpg --out crop.jpg
sips -r 90 crop.jpg --out upright.jpg
```

## Stop and ask the person when

- The board stops answering, or the log says `Homing failed`. On pocket 2
  this was the power supply. After a power-cycle the port can change name:
  list the ports and connect again.
- The state is `Alarm`.
- The two crosses do not match, or anything is drawn outside the grid.
- A correction makes the steps bigger instead of smaller.

## Never

- Draw without a shake in between rounds.
- Change the board's own settings (`$` settings such as steps per unit).
- Jog or draw past the calibrated screen size. Driving into the frame makes
  the motors skip, and on pocket 2 it made the board drop out.
