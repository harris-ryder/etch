"use client";

import { useEffect, useRef, useState } from "react";
import { useMachine } from "@/lib/machine/use-machine";
import { AlgorithmPanel } from "./algorithm-panel";
import { BacklashPanel } from "./backlash-panel";
import { MachinePanel } from "./machine-panel";

/**
 * The cog in the corner of the page. Its outline grows into the machine's settings, in
 * the same corner: connecting the real Etch A Sketch and setting its corners. Hovering
 * it says what the machine is doing.
 */
export function MachineBadge() {
  const { snap } = useMachine();
  const [open, setOpen] = useState(false);
  /** Which settings are showing: the machine's, the slack in its knobs, or how a dream is drawn. */
  const [tab, setTab] = useState<"machine" | "backlash" | "algorithm">("machine");
  /** The settings' own height, so the box grows to fit them and no further. */
  const content = useRef<HTMLDivElement | null>(null);
  const [contentHeight, setContentHeight] = useState(0);

  useEffect(() => {
    const el = content.current;
    if (!open || !el) return;
    const measure = (): void => setContentHeight(el.offsetHeight);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent): void => {
      // An open dropdown takes the first Escape for itself.
      if (event.key === "Escape" && !event.defaultPrevented) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  let label = "Machine not connected";
  if (snap.connected) {
    if (snap.state.startsWith("Alarm")) label = "Machine needs unlocking";
    else if (snap.job) label = `Machine drawing ${Math.round((100 * snap.job.sent) / Math.max(1, snap.job.total))}%`;
    else label = "Machine ready";
  }

  return (
    // One outlined box in the corner. Closed, it is a square around the cog. Opened, the
    // same outline grows down and to the left into the settings, so the page never changes.
    <div
      data-machine={open ? "" : undefined}
      role={open ? "dialog" : undefined}
      aria-label={open ? "Settings" : undefined}
      className={`machine-box fixed right-5 top-4 z-20 group overflow-hidden rounded-[0.62em] border-[1.5px] bg-page transition-colors ${open ? "is-open border-body" : "border-muted hover:border-body"}`}
      // 3px: the outline, top and bottom.
      style={open && contentHeight ? { height: `min(${contentHeight + 3}px, calc(100dvh - 2rem))` } : undefined}
    >
      <button
        type="button"
        title={open ? "Close" : label}
        aria-label={open ? "Close machine settings" : `Machine settings. ${label}.`}
        aria-expanded={open}
        onClick={() => setOpen((was) => !was)}
        className={`absolute right-0 top-0 z-10 flex size-[34px] cursor-pointer items-center justify-center transition-colors ${open ? "text-body" : "text-muted group-hover:text-body"}`}
      >
        {/* Drawn by hand: seven uneven teeth, squashed to one side, the pen running a little past where it began. */}
        <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M10.8 5.6 L12.2 5.4 L12.7 3.5 L15.6 4.2 L15.3 6.3 L16.6 7.1 L17.5 8.2 L19.9 7.2 L20.9 9.8 L19.4 10.8 L19.6 12.5 L19.7 13.9 L20.4 14.6 L19.0 17.0 L17.5 16.5 L16.5 16.4 L15.4 17.0 L16.4 19.7 L13.5 20.1 L12.5 17.9 L10.6 18.2 L9.3 17.9 L7.6 20.0 L5.2 18.2 L7.1 15.9 L6.2 15.1 L5.5 13.9 L3.2 13.9 L3.4 10.7 L6.0 10.7 L6.5 9.4 L7.2 8.2 L6.5 7.0 L8.6 5.4 L9.3 6.0 L11.3 5.2" />
          <path d="M10.8 10.2 L12.3 9.4 L13.9 10.1 L14.8 11.2 L15.7 12.4 L15.2 13.8 L13.7 14.4 L12.2 14.6 L10.5 14.5 L9.7 13.2 L10.1 11.8 L10.3 10.4 L11.7 9.3" />
        </svg>
      </button>

      {open && (
        <div className="machine-box-content absolute right-0 top-0 h-full overflow-y-auto">
          <div ref={content}>
            {/* Kept clear of the cog, which sits in the same corner. */}
            <div role="tablist" aria-label="Settings" className="flex items-center gap-4 pb-1 pl-6 pr-12 pt-5 text-muted">
              {(["machine", "backlash", "algorithm"] as const).map((name) => (
                <button
                  key={name}
                  type="button"
                  role="tab"
                  aria-selected={tab === name}
                  className={`cursor-pointer capitalize hover:text-body ${tab === name ? "text-body underline underline-offset-4" : ""}`}
                  onClick={() => setTab(name)}
                >
                  {name}
                </button>
              ))}
            </div>
            {tab === "machine" ? <MachinePanel embedded /> : tab === "backlash" ? <BacklashPanel /> : <AlgorithmPanel />}
          </div>
        </div>
      )}
    </div>
  );
}
