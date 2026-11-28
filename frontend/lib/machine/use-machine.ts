"use client";

import { useEffect, useState } from "react";
import type { Config, Ev, LogEntry, Snapshot } from "./types";

const EMPTY: Snapshot = { connected: false, port: null, state: "Disconnected", pos: [0, 0], homed: false, job: null };

export interface MachineFeed {
  snap: Snapshot;
  settings: Record<string, string>;
  /** null until the server has answered. */
  config: Config | null;
  log: LogEntry[];
}

/** The machine's live state, kept up to date over server-sent events. */
export function useMachine(): MachineFeed {
  const [snap, setSnap] = useState<Snapshot>(EMPTY);
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [config, setConfig] = useState<Config | null>(null);
  const [log, setLog] = useState<LogEntry[]>([]);

  useEffect(() => {
    const source = new EventSource("/api/machine/events");
    source.onmessage = (message) => {
      const ev = JSON.parse(message.data) as Ev;
      if (ev.type === "hello") {
        setSnap(ev.state);
        setSettings({ ...ev.settings });
        setConfig(ev.config);
        setLog(ev.log);
      } else if (ev.type === "state") setSnap(ev.state);
      else if (ev.type === "settings") setSettings({ ...ev.settings });
      else if (ev.type === "config") setConfig(ev.config);
      else if (ev.type === "log") setLog((entries) => [...entries.slice(-199), ev.entry]);
    };
    return () => source.close();
  }, []);

  return { snap, settings, config, log };
}
