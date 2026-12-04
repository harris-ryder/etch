"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { machine, redrawOnMachine } from "@/lib/machine/client";
import { SIM_PORT } from "@/lib/machine/types";
import type { Config, PortInfo, Preset } from "@/lib/machine/types";
import { useMachine } from "@/lib/machine/use-machine";
import { Button } from "./ui/button";
import { Checkbox } from "./ui/checkbox";
import { Input } from "./ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { ToggleGroup, ToggleGroupItem } from "./ui/toggle-group";
import { Tooltip, TooltipProvider } from "./ui/tooltip";

/** Jog distances, in the board's millimetres. */
const STEPS = [5, 10, 40];
/** Grid area, what a screen reader calls it, and the direction as x and y. */
const DIRS: [string, string, number, number][] = [
  ["ul", "up and left", -1, 1], ["u", "up", 0, 1], ["ur", "up and right", 1, 1],
  ["l", "left", -1, 0], ["r", "right", 1, 0],
  ["dl", "down and left", -1, -1], ["d", "down", 0, -1], ["dr", "down and right", 1, -1],
];
const KEYS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, 1],
  ArrowDown: [0, -1],
};

/**
 * Connects the real Etch A Sketch and tells it where the screen is: jog the
 * stylus to the bottom-left corner, set it, jog to the top-right, set it.
 * After that every dream drawn on the page is drawn on the machine too.
 */
export function MachinePanel({ embedded = false }: { embedded?: boolean }) {
  const { snap, settings, config, log } = useMachine();
  const [ports, setPorts] = useState<PortInfo[]>([]);
  const [step, setStep] = useState(10);
  /** How the screen is found: by picking a saved size, or by jogging to its corners. */
  const [calibration, setCalibration] = useState<"preset" | "manual">("preset");
  /** True once both corners have been set by hand, which is when there is a new size worth saving. */
  const [measured, setMeasured] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** True from pressing Draw until the machine has the whole picture. */
  const [sending, setSending] = useState(false);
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
  }, []);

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
      if (!direction || event.repeat || target?.tagName === "INPUT" || target?.closest('[role="combobox"], [role="listbox"]')) return;
      event.preventDefault();
      void jog(direction[0], direction[1]);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [idle, jog]);

  const patch = (change: Partial<Config>) => run(() => machine("config", { config: change }));
  const invertMask = parseInt(settings["3"] ?? "0", 10) || 0;
  const swap = config?.swap ?? true;
  // A machine that has been running since before presets existed has none yet: its measured screen stands in.
  const presets: Preset[] = config ? (config.presets ?? [{ name: "Travel", width: config.width, height: config.height }]) : [];
  const current = presets.find((preset) => preset.width === config?.width && preset.height === config?.height);
  const savePreset = (): void => {
    if (!config) return;
    const name = window.prompt("Name this screen size", current?.name ?? "")?.trim();
    if (!name) return;
    void patch({ presets: [...presets.filter((preset) => preset.name !== name), { name, width: config.width, height: config.height }] });
  };

  // The subhead says it all: connected or not, to what, and whether it is calibrated.
  let status = "Not connected";
  if (snap.connected) {
    const name = snap.port === SIM_PORT ? "Simulator" : (snap.port ?? "Machine");
    if (snap.job) status = `${name}, drawing ${snap.job.sent} of ${snap.job.total} points`;
    else if (snap.state.startsWith("Alarm")) status = `${name}, locked`;
// With a preset, a saved size is all it needs: the corner is found again before every drawing.
    // By hand, it is not calibrated until both corners have been set.
    else status = `${name}, ${(calibration === "preset" ? !!current : measured) ? "calibrated" : "not calibrated"}`;
  }

  return (
    <TooltipProvider delayDuration={250}>
    <main className={embedded ? "flex w-full flex-col gap-5 px-6 pb-6 pt-4" : "mx-auto flex min-h-dvh w-full max-w-[560px] flex-col gap-5 px-6 py-14"}>
      <header>
        {/* Inside the settings the tab already says which page this is. */}
        {!embedded && <h1 className="text-[1.5em]">The machine</h1>}
        <div className="flex items-baseline justify-between gap-3">
          <p className="min-w-0 text-muted">{status}</p>
          {snap.connected && (
            <button type="button" className="shrink-0 cursor-pointer text-muted hover:text-body" onClick={() => run(() => machine("disconnect"))}>
              Disconnect
            </button>
          )}
        </div>
      </header>

      {error && (
        <p role="alert" className="cursor-pointer rounded-[0.62em] border-[1.5px] border-faint px-[0.95em] py-2" onClick={() => setError(null)}>
          {error}
        </p>
      )}

      {snap.connected && snap.state.startsWith("Alarm") && (
        <Button className="w-full" onClick={() => run(() => machine("unlock"))}>Unlock</Button>
      )}

      {!snap.connected && (
        <section className="flex items-center gap-2">
            {/* Choosing a port connects to it. The list is read again each time it opens. */}
            <Select value="" onValueChange={(chosen) => run(() => machine("connect", { port: chosen }))} onOpenChange={(open) => open && void rescan()}>
              <SelectTrigger className="flex-1" aria-label="Connect to">
                <SelectValue placeholder="Connect to…" />
              </SelectTrigger>
              <SelectContent>
                {ports.map((found) => (
                  <SelectItem key={found.path} value={found.path}>{found.label}</SelectItem>
                ))}
                <SelectItem value={SIM_PORT}>Simulator</SelectItem>
              </SelectContent>
            </Select>
        </section>
      )}

      {/* Moving the stylus: the arrows start a move, the square in the middle stops one. */}
      <section className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between gap-3 text-muted">
          <h2>Move</h2>
          {/* Where the stylus is, and how big the screen is. */}
          <p className="min-w-0 truncate">
            {snap.connected && `${snap.pos[0].toFixed(1)}, ${snap.pos[1].toFixed(1)} of `}
            {config && `${config.width} × ${config.height} mm`}
          </p>
        </div>
        {/* The pad, with the jog distance as a stack of the same height beside it. */}
        <div className="flex items-stretch gap-3">
        <div className="grid gap-1.5" style={{ gridTemplateAreas: '"ul u ur" "l stop r" "dl d dr"' }}>
          {DIRS.map(([area, name, dx, dy]) => (
            <Button key={area} size="icon" className="text-faint hover:text-body" aria-label={`Jog ${name}`} style={{ gridArea: area }} disabled={!idle} onClick={() => void jog(dx, dy)}>
              {/* One arrow, turned to point each way, so all eight match. */}
              <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden style={{ transform: `rotate(${(Math.atan2(dx, dy) * 180) / Math.PI}deg)` }}>
                <path d="M9 15V3M4.5 7.5 9 3l4.5 4.5" />
              </svg>
            </Button>
          ))}
          <Tooltip label="Stop. Halts the stylus where it is, and abandons a drawing in progress.">
            <Button variant="default" size="icon" aria-label="Stop" style={{ gridArea: "stop" }} disabled={!snap.connected} onClick={() => run(() => machine("stop"))}>
              <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden>
                <rect x="2" y="2" width="10" height="10" rx="1.5" fill="currentColor" />
              </svg>
            </Button>
          </Tooltip>
        </div>
        <ToggleGroup type="single" orientation="vertical" className="h-auto flex-1 flex-col gap-1.5 overflow-visible rounded-none border-0 bg-transparent" value={String(step)} onValueChange={(value) => value && setStep(Number(value))} aria-label="Jog distance">
          {STEPS.map((size) => (
            <ToggleGroupItem key={size} value={String(size)} className="rounded-[0.35em] first:rounded-t-[0.62em] last:rounded-b-[0.62em] border-[1.5px] border-faint bg-page first:border-l-[1.5px] hover:border-body data-[state=on]:border-body">
              {size} mm
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        </div>
      </section>

      {/* Telling it where the screen is: these only record a corner, apart from the last, which goes and finds one. */}
      <section className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between gap-3 text-muted">
          <h2>Calibration</h2>
          <div role="tablist" aria-label="How to calibrate" className="flex gap-3">
            {(["preset", "manual"] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                role="tab"
                aria-selected={calibration === mode}
                className={`cursor-pointer capitalize hover:text-body ${calibration === mode ? "text-body underline underline-offset-4" : ""}`}
                onClick={() => {
                  if (mode === "manual" && calibration !== "manual") setMeasured(false);
                  setCalibration(mode);
                }}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>
        {calibration === "preset" ? (
          // A known Etch A Sketch: pick its size. It finds its own corner before every drawing.
          <div className="flex items-stretch gap-2">
            <Select
              value={current?.name ?? ""}
              onValueChange={(name) => {
                const preset = presets.find((found) => found.name === name);
                if (preset) void patch({ width: preset.width, height: preset.height });
              }}
            >
              <SelectTrigger className="flex-1" aria-label="Screen size">
                <SelectValue placeholder="Choose a size…" />
              </SelectTrigger>
              <SelectContent>
                {presets.map((preset) => (
                  <SelectItem key={preset.name} value={preset.name}>
                    {preset.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ) : (
          // An unknown one: jog to each corner and mark it. The result can be kept as a preset.
          <div className="flex items-center gap-2">
            <Tooltip label="Set bottom-left. Jog the stylus into the bottom-left corner of the screen, then press this. Needed after every power-up.">
              <Button variant="default" size="icon" aria-label="Set bottom-left corner" disabled={!idle} onClick={() => { setMeasured(false); void run(() => machine("setOrigin")); }}>
                <CornerIcon corner="bottom-left" />
              </Button>
            </Tooltip>
            <Tooltip label="Set top-right. Jog the stylus into the top-right corner, then press this. It measures the screen, and is remembered.">
              <Button variant="default" size="icon" aria-label="Set top-right corner" disabled={!idle || !snap.homed} onClick={() => run(async () => { await machine("setCorner"); setMeasured(true); })}>
                <CornerIcon corner="top-right" />
              </Button>
            </Tooltip>
            {measured && snap.connected && (
              <button type="button" className="ml-auto cursor-pointer text-muted hover:text-body" onClick={savePreset}>
                Save as preset
              </button>
            )}
          </div>
        )}
      </section>

      {/* For when a picture is on the page and the machine did not start on its own. */}
      {snap.connected && (
        <Tooltip label="Draw. Finds the bottom-left corner, then draws the picture on the page from the start.">
          <Button
            className="w-full"
            disabled={sending || !!snap.job}
            onClick={() => {
              setSending(true);
              void run(redrawOnMachine).finally(() => setSending(false));
            }}
          >
            {sending ? "Finding the corner…" : "Draw the picture"}
          </Button>
        </Tooltip>
      )}

      {config && (
        <details>
          <summary className="cursor-pointer text-muted">Advanced</summary>
          <div className="mt-3 flex flex-col gap-2.5">
            <NumberField label="Drawing speed (mm/min)" value={config.drawFeed} onSave={(value) => patch({ drawFeed: value })} />
            <NumberField label="Jog speed (mm/min)" value={config.jogFeed} onSave={(value) => patch({ jogFeed: value })} />
            <label className="flex cursor-pointer items-center gap-2.5">
              <Checkbox checked={!!(invertMask & (swap ? 2 : 1))} disabled={!idle} onCheckedChange={() => run(() => machine("invert", { axis: 0 }))} />
              Left and right are the wrong way round
            </label>
            <label className="flex cursor-pointer items-center gap-2.5">
              <Checkbox checked={!!(invertMask & (swap ? 1 : 2))} disabled={!idle} onCheckedChange={() => run(() => machine("invert", { axis: 1 }))} />
              Up and down are the wrong way round
            </label>
            <label className="flex cursor-pointer items-center gap-2.5">
              <Checkbox checked={swap} disabled={!idle} onCheckedChange={() => patch({ swap: !swap })} />
              Swap the two motors
            </label>
            <div className="h-40 overflow-auto rounded-[0.62em] border-[1.5px] border-faint px-3 py-2 font-mono text-[11.5px] leading-[1.55] text-muted">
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
    </TooltipProvider>
  );
}

/** The screen as a faint frame, with an anchor point pinned in one of its corners. */
function CornerIcon({ corner }: { corner: "bottom-left" | "top-right" }) {
  const [x, y] = corner === "bottom-left" ? [4.5, 15.5] : [15.5, 4.5];
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="4.5" y="4.5" width="11" height="11" rx="1" opacity="0.45" />
      <circle cx={x} cy={y} r="2.6" fill="currentColor" stroke="none" />
    </svg>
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
