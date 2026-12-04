import { describe, expect, test } from "bun:test";
import { backlashPattern } from "../../frontend/lib/machine/backlash-pattern";

/** The pocket screen this pattern was tuned on, in board units. */
const POCKET: [number, number] = [385, 250];

describe("backlashPattern", () => {
  test("stays inside the screen", () => {
    const [width, height] = POCKET;
    for (const [x, y] of backlashPattern(width, height)) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(width);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(height);
    }
  });

  test("moves one knob at a time, so every line is upright or level", () => {
    const path = backlashPattern(...POCKET);
    for (let i = 1; i < path.length; i++) {
      const [x0, y0] = path[i - 1]!;
      const [x1, y1] = path[i]!;
      const diagonal = x0 !== x1 && y0 !== y1;
      // The only diagonals are the short hops between the grid's corner and the cross.
      if (diagonal) {
        expect(Math.hypot(x1 - x0, y1 - y0)).toBeLessThan(20);
      }
    }
  });

  test("starts and ends at the same cross", () => {
    const path = backlashPattern(...POCKET);

    // The cross is the first 7 points after the corner, and the last 7 points.
    expect(path.slice(-7)).toEqual(path.slice(1, 8));
  });

  test("draws 6 upright and 4 level grid lines on the pocket screen", () => {
    const path = backlashPattern(...POCKET);
    const uprights = new Set<number>();
    const levels = new Set<number>();
    for (let i = 1; i < path.length; i++) {
      const [x0, y0] = path[i - 1]!;
      const [x1, y1] = path[i]!;
      if (x0 === x1 && y0 !== y1) {
        uprights.add(x0);
      }
      if (y0 === y1 && x0 !== x1) {
        levels.add(y0);
      }
    }

    // Each set also holds the frame's two sides and the cross's arm.
    expect(uprights.size - 3).toBe(6);
    expect(levels.size - 3).toBe(4);
  });
});
