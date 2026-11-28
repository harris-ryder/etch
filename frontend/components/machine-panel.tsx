"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { machine } from "@/lib/machine/client";
import { SIM_PORT } from "@/lib/machine/types";
import type { Config, PortInfo } from "@/lib/machine/types";
import { useMachine } from "@/lib/machine/use-machine";

/** Jog distances, in the board's millimetres. */
const STEPS = [0.1, 1, 5, 10, 40];
const DIRS: [string, string, number, number][] = [
  ["ul", "↖", -1, 1], ["u", "↑", 0, 1], ["ur", "↗", 1, 1],
  ["l", "←", -1, 0], ["r", "→", 1, 0],
  ["dl", "↙", -1, -1], ["d", "↓", 0, -1], ["dr", "↘", 1, -1],
];
const KEYS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, 1],
  ArrowDown: [0, -1],
};

const BUTTON = "rounded-lg border border-faint px-3 py-1.5 enabled:hover:border-muted disabled:opacity-40";
const SOLID = "rounded-lg border border-body bg-body px-3 py-2 text-page! disabled:opacity-40";

/**
 * Connects the real Etch A Sketch and tells it where the screen is: jog the
 * stylus to the bottom-left corner, set it, jog to the top-right, set it.
 * After that every dream drawn on the page is drawn on the machine too.
 */
export function MachinePanel({ embedded = false }: { embedded?: boolean }) {
  const { snap, settings, config, log } = useMachine();
  const [ports, setPorts] = useState<PortInfo[]>([]);
  const [port, setPort] = useState<string>(SIM_PORT);
  const [step, setStep] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const logEnd = useRef<HTMLDivElement | null>(null);

  /** Runs an action, showing any failure above the controls. */
  const run = useCallback(async (action: () => Promise<unknown>) => {
    setError(null);
    try {
      await action();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    }
  }, []);

  const rescan = useCallback(async () => {
    const found = await machine<PortInfo[]>("ports").catch(() => []);
    setPorts(found);
    return found;
  }, []);

  useEffect(() => {
    void rescan().then((found) => {
      if (found[0]) setPort(found[0].path);
    });
  }, [rescan]);

  useEffect(() => {
    if (snap.port) setPort(snap.port);
  }, [snap.port]);

  useEffect(() => {
    logEnd.current?.scrollIntoView({ block: "end" });
  }, [log]);

  const idle = snap.connected && !snap.job;
  const feed = config?.jogFeed ?? 800;
  // On this page a jog may pass the top and right edges, which is how the far corner is found.
  const jog = useCallback(
    (dx: number, dy: number) => run(() => machine("jog", { dx: dx * step, dy: dy * step, feed, free: true })),
    [feed, run, step],
  );

  // The arrow keys move one step, like the buttons.
  useEffect(() => {
    if (!idle) return;
    const onKey = (event: KeyboardEvent): void => {
      const direction = KEYS[event.key];
      const target = event.target as HTMLElement | null;
      if (!direction || event.repeat || target?.tagName === "INPUT" || target?.tagName === "SELECT") return;
      event.preventDefault();
      void jog(direction[0], direction[1]);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [idle, jog]);

  const patch = (change: Partial<Config>) => run(() => machine("config", { config: change }));
  const invertMask = parseInt(settings["3"] ?? "0", 10) || 0;
  const swap = config?.swap ?? true;

  let status = "Not connected";
  if (snap.connected) {
    if (snap.job) status = `Drawing ${snap.job.sent} of ${snap.job.total} points`;
    else if (snap.state.startsWith("Alarm")) status = "Locked (alarm). Press Unlock.";
    else if (!snap.homed) status = "Connected. Corners not set, so dreams will not be drawn on it yet.";
    else status = "Ready. The next dream will be drawn on it too.";
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[560px] flex-col gap-5 px-6 py-14">
      <header>
        <h1 className="text-[1.5em]">The machine</h1>
        <p className="text-muted">{status}</p>
      </header>

      {error && (
        <p role="alert" className="cursor-pointer rounded-lg border border-faint px-3 py-2" onClick={() => setError(null)}>
          {error}
        </p>
      )}

      <section className="flex flex-wrap items-center gap-2">
        {snap.connected ? (
          <>
            <span className="text-muted">{snap.port === SIM_PORT ? "Simulator" : snap.port}</span>
            <span className="flex-1" />
            {snap.state.startsWith("Alarm") && (
              <button className={BUTTON} onClick={() => run(() => machine("unlock"))}>Unlock</button>
            )}
            <button className={BUTTON} onClick={() => run(() => machine("disconnect"))}>Disconnect</button>
            <button className={SOLID} onClick={() => run(() => machine("stop"))}>Stop</button>
          </>
        ) : (
          <>
            <select className={`${BUTTON} min-w-0 flex-1 bg-page`} value={port} onChange={(event) => setPort(event.target.value)}>
              {ports.map((found) => (
                <option key={found.path} value={found.path}>{found.label}</option>
              ))}
              <option value={SIM_PORT}>Simulator (no board)</option>
            </select>
            <button className={BUTTON} onClick={() => void rescan()}>Rescan</button>
            <button className={SOLID} onClick={() => run(() => machine("connect", { port }))}>Connect</button>
          </>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <p className="text-muted">
          Jog the stylus to the bottom-left corner and set it, then to the top-right corner and set it. The
          bottom-left has to be set again after every power-up.
        </p>
        <div className="grid justify-center gap-1.5" style={{ gridTemplateAreas: '"ul u ur" "l . r" "dl d dr"', gridTemplateColumns: "repeat(3, 3.6em)", gridTemplateRows: "repeat(3, 3.1em)" }}>
          {DIRS.map(([area, arrow, dx, dy]) => (
            <button key={area} className={`${BUTTON} text-[1.2em]`} style={{ gridArea: area }} disabled={!idle} onClick={() => void jog(dx, dy)}>
              {arrow}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2">
          {STEPS.map((size) => (
            <button key={size} className={size === step ? SOLID.replace("py-2", "py-1.5") : BUTTON} onClick={() => setStep(size)}>
              {size} mm
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <button className={`${SOLID} flex-1`} disabled={!idle} onClick={() => run(() => machine("setOrigin"))}>
            Set bottom-left
          </button>
          <button className={`${SOLID} flex-1`} disabled={!idle || !snap.homed} onClick={() => run(() => machine("setCorner"))}>
            Set top-right
          </button>
        </div>
        <button className={`${BUTTON} w-full`} disabled={!idle} onClick={() => run(() => machine("home"))}>
          Find bottom-left by itself
        </button>
        <p className="text-muted">
          After a power-up this is all it needs: it drives into the bottom-left corner, lets the motors stall
          against the frame, and uses the saved screen size.
        </p>
        <p className="text-muted">
          {snap.connected && `Stylus at ${snap.pos[0].toFixed(1)}, ${snap.pos[1].toFixed(1)}. `}
          {config && `Screen ${config.width} × ${config.height}.`}
        </p>
      </section>

      {config && (
        <details>
          <summary className="cursor-pointer text-muted">Advanced</summary>
          <div className="mt-3 flex flex-col gap-2.5">
            <NumberField label="Drawing speed (mm/min)" value={config.drawFeed} onSave={(value) => patch({ drawFeed: value })} />
            <NumberField label="Jog speed (mm/min)" value={config.jogFeed} onSave={(value) => patch({ jogFeed: value })} />
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={!!(invertMask & (swap ? 2 : 1))} disabled={!idle} onChange={() => run(() => machine("invert", { axis: 0 }))} />
              Left and right are the wrong way round
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={!!(invertMask & (swap ? 1 : 2))} disabled={!idle} onChange={() => run(() => machine("invert", { axis: 1 }))} />
              Up and down are the wrong way round
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={swap} disabled={!idle} onChange={() => patch({ swap: !swap })} />
              Swap the two motors
            </label>
            <div className="h-40 overflow-auto rounded-lg border border-faint px-3 py-2 font-mono text-[11.5px] leading-[1.55] text-muted">
              {log.map((entry) => (
                <div key={entry.id}>{entry.kind === "tx" ? `> ${entry.text}` : entry.text}</div>
              ))}
              <div ref={logEnd} />
            </div>
          </div>
        </details>
      )}

      {!embedded && <a href="/" className="text-link underline">Back to the drawing</a>}
    </main>
  );
}

function NumberField({ label, value, onSave }: { label: string; value: number; onSave: (value: number) => void }) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  const commit = (): void => {
    const next = Number(text);
    if (text.trim() === "" || !Number.isFinite(next) || next <= 0 || next === value) setText(String(value));
    else onSave(next);
  };
  return (
    <label className="flex items-center justify-between gap-3">
      <span>{label}</span>
      <input
        inputMode="decimal"
        className="w-24 rounded-lg border border-faint bg-page px-2 py-1 text-right"
        value={text}
        onChange={(event) => setText(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => event.key === "Enter" && event.currentTarget.blur()}
      />
    </label>
  );
}
