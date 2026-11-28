/**
 * A small stand-in for a GRBL board, so the app can be tried with nothing
 * plugged in. It speaks enough of the protocol for jogging, drawing, feed
 * hold, reset and settings. It has no acceleration and no steps/mm: it just
 * moves in millimetres at the requested feed.
 */

export interface Transport {
  /** Realtime commands are single characters (`?`, `!`, `~`, 0x18, 0x85). */
  write(data: string): void;
  close(): Promise<void>;
}

interface Move {
  target: number[];
  feed: number;
  jog: boolean;
}

const TICK_MS = 20;

export class SimGrbl implements Transport {
  private settings: Record<string, string> = {
    "0": "10", "1": "25", "3": "0", "10": "1", "20": "0", "22": "0",
    "100": "80.000", "101": "80.000", "102": "80.000",
    "110": "3000.000", "111": "3000.000", "112": "3000.000",
    "120": "200.000", "121": "200.000", "122": "200.000",
    "130": "300.000", "131": "300.000", "132": "50.000",
  };
  private mpos = [0, 0, 0];
  private wco = [0, 0, 0];
  private queue: Move[] = [];
  private hold = false;
  private absolute = true;
  private feed = 500;
  private buf = "";
  private timer: ReturnType<typeof setInterval>;

  constructor(private onLine: (line: string) => void) {
    this.timer = setInterval(() => this.tick(), TICK_MS);
    this.emit("Grbl 1.1f [simulator] ['$' for help]");
  }

  write(data: string): void {
    for (const ch of data) {
      if (ch === "?") this.report();
      else if (ch === "!") this.hold = this.queue.length > 0;
      else if (ch === "~") this.hold = false;
      else if (ch === "\x85") this.queue = this.queue.filter((m) => !m.jog);
      else if (ch === "\x18") {
        this.queue = [];
        this.hold = false;
        this.buf = "";
        this.emit("Grbl 1.1f [simulator] ['$' for help]");
      } else if (ch === "\n" || ch === "\r") {
        const line = this.buf;
        this.buf = "";
        if (ch === "\n") this.exec(line.trim().toUpperCase());
      } else this.buf += ch;
    }
  }

  async close(): Promise<void> {
    clearInterval(this.timer);
  }

  private emit(line: string): void {
    setImmediate(() => this.onLine(line));
  }

  private state(): string {
    if (this.hold) return "Hold:0";
    if (!this.queue.length) return "Idle";
    return this.queue[0].jog ? "Jog" : "Run";
  }

  private report(): void {
    const f = (v: number[]) => v.map((n) => n.toFixed(3)).join(",");
    this.emit(`<${this.state()}|MPos:${f(this.mpos)}|FS:0,0|WCO:${f(this.wco)}>`);
  }

  private exec(line: string): void {
    if (!line) return this.emit("ok");
    if (line === "$$") {
      const keys = Object.keys(this.settings).sort((a, b) => Number(a) - Number(b));
      for (const k of keys) this.emit(`$${k}=${this.settings[k]}`);
      return this.emit("ok");
    }
    if (line === "$X" || line === "$H") return this.emit("ok");
    const set = /^\$(\d+)=(-?[\d.]+)$/.exec(line);
    if (set) {
      this.settings[set[1]] = set[2];
      return this.emit("ok");
    }
    const jog = line.startsWith("$J=");
    if (line.startsWith("$") && !jog) return this.emit("error:3");

    const words = new Map<string, number[]>();
    for (const m of (jog ? line.slice(3) : line).matchAll(/([A-Z])\s*(-?[\d.]+)/g)) {
      words.set(m[1], [...(words.get(m[1]) ?? []), Number(m[2])]);
    }
    const g = words.get("G") ?? [];
    let absolute = this.absolute;
    if (g.includes(90)) absolute = true;
    if (g.includes(91)) absolute = false;
    if (!jog) this.absolute = absolute;
    const f = words.get("F")?.[0];
    if (f && !jog) this.feed = f;

    const last = this.queue.length ? this.queue[this.queue.length - 1].target : this.mpos;
    const axes = ["X", "Y", "Z"].map((a) => words.get(a)?.[0]);

    if (g.includes(10) || g.includes(92)) {
      // Make the current position read as the given work coordinates.
      axes.forEach((v, i) => {
        if (v !== undefined) this.wco[i] = last[i] - v;
      });
      return this.emit("ok");
    }
    if (axes.some((v) => v !== undefined)) {
      if (jog && !f) return this.emit("error:22");
      const target = last.map((cur, i) => {
        const v = axes[i];
        if (v === undefined) return cur;
        return absolute ? v + this.wco[i] : cur + v;
      });
      this.queue.push({ target, feed: jog ? f! : this.feed, jog });
    }
    this.emit("ok");
  }

  private tick(): void {
    if (this.hold) return;
    let budget = TICK_MS / 1000;
    while (budget > 0 && this.queue.length) {
      const move = this.queue[0];
      const delta = move.target.map((t, i) => t - this.mpos[i]);
      const dist = Math.hypot(...delta);
      const step = (move.feed / 60) * budget;
      if (dist <= step) {
        this.mpos = [...move.target];
        this.queue.shift();
        budget -= dist / (move.feed / 60);
      } else {
        this.mpos = this.mpos.map((p, i) => p + (delta[i] / dist) * step);
        budget = 0;
      }
    }
  }
}
