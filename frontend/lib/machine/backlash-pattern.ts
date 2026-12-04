import type { Vec } from "./types";

/**
 * A test drawing that makes knob backlash easy to see, over the whole screen.
 *
 * It is two ladders, one for each knob, drawn on top of each other so that
 * together they look like a grid in a frame. The pen draws one half of each
 * rung on the way out and the other half on the way back, so the two halves of
 * a rung come from opposite directions of the same knob. Without backlash the
 * halves meet and each grid line is straight. With backlash each grid line has
 * a step where its halves meet, and the size of the step is the backlash.
 *
 *     X ladder (left knob)              Y ladder (right knob)
 *
 *     back  <--------------------+      +-------+-------+
 *     +----+----+----+----+----+ |      |------   ------|
 *     |    |    |    |    |    | |      |               |
 *     |    |    |    |    |    | |      |------   ------|
 *     |    |    |    |    |    | |      |               |
 *     +----+----+----+----+----+-+      |------   ------|
 *     out   -------------------->       up              down
 *
 *     halves meet at half height        halves meet at half width
 *
 * The number of rungs is even, so the line where one ladder's halves meet lies
 * between two rungs of the other ladder and stays easy to read.
 *
 * A plain zigzag does not work for this: all its turns move by the same
 * amount, so the drawing only gets a little narrower.
 */

/** Share of the screen left clear at each edge. Near the frame the knobs skip steps, which would look like backlash. */
const EDGE_INSET = 0.15;
/**
 * Grid squares along the short side of the drawing. The rung pitch comes from
 * this and not from a length, because the board's units are only true
 * millimetres when its steps/mm are set for this toy.
 */
const CELLS_ON_SHORT_SIDE = 4;
/** Smallest travel before the first rung of each pass, in rung pitches. It must be longer than the largest backlash, so the slack is gone before a rung is drawn. */
const LEAD_IN_PITCHES = 0.5;
const MIN_RUNGS = 2;
/** Stops a rung being lost to rounding when the rungs fit exactly. */
const FIT_TOLERANCE = 1e-6;
/** The start mark's centre lies this many rung pitches below and left of the grid's corner. */
const MARK_OFFSET_PITCHES = 0.25;
/** Half the width of the start mark's cross, in rung pitches. */
const MARK_ARM_PITCHES = 0.12;

/** Which knob a ladder tests. Its rails run along that knob's axis. */
enum Knob {
  X = 0,
  Y = 1,
}

interface Ladder {
  knob: Knob;
  /** Where the rails start and end, along the tested axis. */
  from: number;
  to: number;
  /** Position of the first rail on the other axis, and the distance to the second rail. */
  base: number;
  depth: number;
  /** Distance between rungs. */
  pitch: number;
}

/** An even number of rung positions along the tested axis, centred, with a lead-in left clear at both ends. */
function rungPositions(from: number, to: number, pitch: number): number[] {
  const room = to - from - 2 * LEAD_IN_PITCHES * pitch;
  const fitting = Math.floor(room / pitch + FIT_TOLERANCE) + 1;
  const count = fitting - (fitting % 2);
  if (count < MIN_RUNGS) {
    throw new Error("The screen is too small for the backlash test.");
  }

  const first = (from + to) / 2 - ((count - 1) * pitch) / 2;

  return Array.from({ length: count }, (_, index) => first + index * pitch);
}

/** One ladder as a single line: out along the first rail, across, and back along the second. */
function ladderPath({ knob, from, to, base, depth, pitch }: Ladder): Vec[] {
  const rungs = rungPositions(from, to, pitch);
  const far = base + depth;
  const middle = base + depth / 2;

  // Points are built as [along the tested axis, across it].
  const path: Vec[] = [[from, base]];

  // Out: each rung's first half, drawn and retraced, since the pen cannot lift.
  for (const along of rungs) {
    path.push([along, base], [along, middle], [along, base]);
  }

  path.push([to, base], [to, far]);

  // Back: the second half of the same rungs, now met from the other direction.
  for (const along of [...rungs].reverse()) {
    path.push([along, far], [along, middle], [along, far]);
  }

  path.push([from, far]);

  if (knob === Knob.X) {
    return path;
  }

  return path.map(([along, across]): Vec => [across, along]);
}

/**
 * A small cross centred on `centre`, drawn as one line that starts and ends there.
 * The same moves every time, so two crosses at one point lie exactly on top of each other.
 */
function crossPath([x, y]: Vec, arm: number): Vec[] {
  return [
    [x, y],
    [x + arm, y],
    [x - arm, y],
    [x, y],
    [x, y + arm],
    [x, y - arm],
    [x, y],
  ];
}

/**
 * The whole test as stylus positions in the board's units (origin bottom-left, Y up),
 * filling a screen of `width` x `height` apart from the edge inset.
 */
export function backlashPattern(width: number, height: number): Vec[] {
  const left = width * EDGE_INSET;
  const bottom = height * EDGE_INSET;
  const right = width - left;
  const top = height - bottom;

  const pitch = Math.min(right - left, top - bottom) / CELLS_ON_SHORT_SIDE;

  const xLadder: Ladder = { knob: Knob.X, from: left, to: right, base: bottom, depth: top - bottom, pitch };
  const yLadder: Ladder = { knob: Knob.Y, from: bottom, to: top, base: left, depth: right - left, pitch };

  // A cross just below and left of the grid, drawn at the start and again at the end.
  // If the two crosses do not lie on top of each other, the machine lost its place during the test.
  const corner: Vec = [left, bottom];
  const mark: Vec = [left - MARK_OFFSET_PITCHES * pitch, bottom - MARK_OFFSET_PITCHES * pitch];
  const cross = crossPath(mark, MARK_ARM_PITCHES * pitch);

  // Both crosses are reached from the grid's corner, so the knobs arrive turning the same way.
  const start: Vec[] = [corner, ...cross, corner];
  const end: Vec[] = [corner, ...cross];

  // The X ladder ends at the top-left corner. The line down to the foot of the Y ladder is the frame's left side.
  // The Y ladder ends at the bottom-right corner, and the way back to the mark runs along the bottom rail.
  return [...start, ...ladderPath(xLadder), ...ladderPath(yLadder), ...end];
}
