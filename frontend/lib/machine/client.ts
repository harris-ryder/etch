import type { Vec } from "./types";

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
export function drawOnMachine(points: readonly (readonly [number, number])[]): void {
  if (points.length === 0) return;
  inOrder(() => machine("drawCanvas", { points: points as unknown as Vec[] }));
}

/** Stops the machine where it is, as a new dream starts or the old one is abandoned. */
export function stopMachine(): void {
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

/** Requests go out one at a time, so strokes reach the machine in the order they were drawn. */
let last: Promise<unknown> = Promise.resolve();
function inOrder(send: () => Promise<unknown>): void {
  last = last.then(send).catch(() => {});
}
