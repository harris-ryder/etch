"use client";

import { useEffect, useState } from "react";
import { machine } from "@/lib/machine/client";
import type { Vec } from "@/lib/machine/types";
import { useMachine } from "@/lib/machine/use-machine";
import { Button } from "./ui/button";
import { Input } from "./ui/input";

/** How to read each knob's half of the test, per axis. */
const SIGNS: [string, string][] = [
  ["Left and right knob", "The upright lines of the grid. Each is drawn in two halves that meet at half height, and should be one straight line. If the top half is to the right of the bottom half, raise this by the distance between them; if it is to the left, lower it."],
  ["Up and down knob", "The level lines of the grid. Each is drawn in two halves that meet at half width, and should be one straight line. If the right half is higher than the left half, raise this by the difference; if it is lower, lower it."],
];

/**
 * The slack in the knobs. When a knob changes direction it turns a little way
 * before the stylus follows, so every reversal in a drawing lands short. The
 * machine turns the knob that much further at each reversal; this is where
 * that amount is found: the pen draws a grid, each line in two halves from
 * opposite directions, and the halves should meet in one straight line.
 */
export function BacklashPanel() {
  const { snap, config } = useMachine();
  const [error, setError] = useState<string | null>(null);
  const backlash: Vec = config?.backlash ?? [0, 0];
  const ready = snap.connected && !snap.job;
  /** True from pressing the button until the test has begun, which covers finding the corner. */
  const [starting, setStarting] = useState(false);

  const save = (axis: 0 | 1, value: number): void => {
    const next: Vec = [...backlash];
    next[axis] = value;
    setError(null);
    machine("config", { config: { backlash: next } }).catch((caught: unknown) => setError(caught instanceof Error ? caught.message : String(caught)));
  };

  return (
    <main className="flex w-full flex-col gap-5 px-6 pb-6 pt-4">
      <header>
        <p className="text-muted">The slack in each knob when it changes direction, taken up at every reversal</p>
        {error && <p className="mt-2">{error}</p>}
      </header>

      <section className="flex flex-col gap-4">
        {SIGNS.map(([label, about], axis) => (
          <div key={label}>
            <SlackField label={`${label} (units)`} value={backlash[axis]!} onSave={(value) => save(axis as 0 | 1, value)} />
            <p className="mt-1 text-muted">{about}</p>
          </div>
        ))}
      </section>

      <section className="flex flex-col gap-2">
        <Button
          className="w-full"
          disabled={!ready || starting}
          onClick={() => {
            setError(null);
            setStarting(true);
            machine("backlashTest")
              .catch((caught: unknown) => setError(caught instanceof Error ? caught.message : String(caught)))
              .finally(() => setStarting(false));
          }}
        >
          {starting ? (snap.homed ? "Starting…" : "Finding the corner…") : snap.job?.name === "backlash test" ? "Drawing the test…" : "Draw the test"}
        </Button>
        <p className="text-muted">
          {snap.connected
            ? "Shake the screen clear first. The pen draws a grid over the whole screen, which takes several minutes. Each line is drawn in two halves, from opposite directions. Change a number and draw it again until every line is straight."
            : "Connect the machine on the Machine tab first."}
        </p>
      </section>
    </main>
  );
}

/** A number that may be zero. Saved on Enter or on leaving the field. */
function SlackField({ label, value, onSave }: { label: string; value: number; onSave: (value: number) => void }) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  const commit = (): void => {
    const next = Number(text);
    if (text.trim() === "" || !Number.isFinite(next) || next < 0 || next === value) setText(String(value));
    else onSave(next);
  };
  return (
    <label className="flex items-center justify-between gap-3">
      <span>{label}</span>
      <Input
        inputMode="decimal"
        className="w-24 text-right"
        value={text}
        onChange={(event) => setText(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => event.key === "Enter" && event.currentTarget.blur()}
      />
    </label>
  );
}
