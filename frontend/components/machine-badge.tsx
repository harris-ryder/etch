"use client";

import { useEffect, useState } from "react";
import { useMachine } from "@/lib/machine/use-machine";
import { MachinePanel } from "./machine-panel";

/**
 * The cog in the corner of the page. It opens the machine's settings over the
 * drawing: connecting the real Etch A Sketch and setting its corners. Hovering
 * it says what the machine is doing.
 */
export function MachineBadge() {
  const { snap } = useMachine();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  let label = "Machine not connected";
  if (snap.connected) {
    if (snap.state.startsWith("Alarm")) label = "Machine needs unlocking";
    else if (snap.job) label = `Machine drawing ${Math.round((100 * snap.job.sent) / Math.max(1, snap.job.total))}%`;
    else if (!snap.homed) label = "Machine corners not set";
    else label = "Machine ready";
  }

  return (
    <>
      <button
        type="button"
        title={label}
        aria-label={`Machine settings. ${label}.`}
        onClick={() => setOpen(true)}
        className="fixed right-5 top-4 z-10 cursor-pointer p-1 text-muted hover:text-body"
      >
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
          <circle cx="12" cy="12" r="3" />
        </svg>
      </button>

      {open && (
        <div data-machine role="dialog" aria-modal="true" aria-label="Machine settings" className="fixed inset-0 z-20 overflow-y-auto bg-page">
          <button type="button" onClick={() => setOpen(false)} className="fixed right-5 top-4 z-10 cursor-pointer p-1 text-muted hover:text-body">
            Close
          </button>
          <MachinePanel embedded />
        </div>
      )}
    </>
  );
}
