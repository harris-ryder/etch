export type Vec = [number, number];

export interface Config {
  /** Drawable screen size in millimetres. */
  width: number;
  height: number;
  /** Knob slack per axis in millimetres of stylus travel. */
  backlash: Vec;
  /**
   * Seconds to wait before a knob reverses, so a stylus that trails the motor
   * (belt stretch, drag in the powder) can catch up. 0 turns it off.
   */
  reversalDwell: number;
  jogFeed: number;
  drawFeed: number;
  lastPort: string | null;
  /** The left knob's motor is on the board's Y socket and the right knob's on X. */
  swap: boolean;
  /** Screen sizes saved by name, so a known Etch A Sketch needs no measuring. */
  presets: Preset[];
}

export interface Preset {
  name: string;
  width: number;
  height: number;
}

export interface Snapshot {
  connected: boolean;
  port: string | null;
  /** GRBL state, e.g. Idle, Run, Jog, Hold:0, Alarm. */
  state: string;
  /** Stylus position in mm from the origin (backlash already accounted for). */
  pos: Vec;
  /** True once "Set origin" has been pressed for this power-up. */
  homed: boolean;
  job: { name: string; sent: number; total: number } | null;
}

export interface LogEntry {
  id: number;
  kind: "tx" | "rx" | "info" | "err";
  text: string;
}

export type Ev =
  | { type: "hello"; state: Snapshot; settings: Record<string, string>; config: Config; log: LogEntry[] }
  | { type: "state"; state: Snapshot }
  | { type: "log"; entry: LogEntry }
  | { type: "settings"; settings: Record<string, string> }
  | { type: "config"; config: Config };

export interface PortInfo {
  path: string;
  label: string;
}

export const SIM_PORT = "sim";
