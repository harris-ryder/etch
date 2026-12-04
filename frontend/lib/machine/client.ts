import type { Vec } from "./types";

/** The box of the canvas a drawing lies in, which the machine fits to its screen: [x, y, width, height]. */
export type Frame = readonly [number, number, number, number];

/** Asks the machine route to do one thing. Throws with the route's own message when it refuses. */
export async function machine<T = unknown>(action: string, body: Record<string, unknown> = {}): Promise<T> {
  const response = await fetch("/api/machine", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, ...body }),
  });
  const json = (await response.json()) as { ok: boolean; result?: T; error?: string };
  if (!json.ok) throw new Error(json.error ?? "The machine refused.");
  return json.result as T;
}

/**
 * Sends one stroke of a dream to the real Etch A Sketch, in the page's canvas
 * units. The screen never waits on this: with no machine connected, or one
 * whose corners are not set, the call quietly does nothing.
 */
export function drawOnMachine(points: readonly (readonly [number, number])[], frame?: Frame): void {
  if (points.length === 0) return;
  const stroke = { points: points as unknown as Vec[], frame };
  picture.push(stroke);
  inOrder(() => machine("drawCanvas", stroke));
}

/** Stops the machine where it is, as a new dream starts or the old one is abandoned. */
export function stopMachine(): void {
  picture = [];
  inOrder(() => machine("stop"));
}

/**
 * Sends the stylus back to the bottom-left corner before a new dream, by driving
 * it into the frame, so every drawing starts from a known 0, 0. It runs while the
 * picture is being made, and the strokes queue up behind it.
 */
export function homeMachine(): void {
  inOrder(() => machine("home"));
}

/**
 * Draws the picture on the page again from the start: stops the machine, finds
 * the corner, then sends every stroke. For when the machine missed it the first
 * time. Unlike the quiet calls above, this one throws when the machine refuses.
 */
export function redrawOnMachine(): Promise<void> {
  const strokes = [...picture];
  if (strokes.length === 0) return Promise.reject(new Error("There is no picture on the page to draw yet."));
  const done = last.then(async () => {
    await machine("stop");
    await machine("home");
    for (const stroke of strokes) {
      const result = await machine<{ drawing: boolean; reason?: string }>("drawCanvas", stroke);
      if (!result.drawing) throw new Error(result.reason ?? "The machine did not start drawing.");
    }
  });
  last = done.catch(() => {});
  return done;
}

/** The strokes of the picture on the page, kept so that it can be sent again. */
let picture: Array<{ points: Vec[]; frame?: Frame }> = [];

/** Requests go out one at a time, so strokes reach the machine in the order they were drawn. */
let last: Promise<unknown> = Promise.resolve();
function inOrder(send: () => Promise<unknown>): void {
  last = last.then(send).catch(() => {});
}
