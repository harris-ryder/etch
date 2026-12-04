/**
 * The one connection to the GRBL board. Owns the serial port, the
 * send-and-wait-for-ok queue, status polling, backlash take-up and the
 * drawing job. Kept on globalThis so Next's dev reloads don't open the port
 * twice.
 */

import fs from "node:fs";
import path from "node:path";
import { ReadlineParser, SerialPort } from "serialport";
import { SIM_PORT } from "../types";
import type { Config, Ev, LogEntry, PortInfo, Snapshot, Vec } from "../types";
import { SimGrbl, type Transport } from "./sim";

const CONFIG_PATH = path.join(process.cwd(), ".etch-machine.json");
const DEFAULTS: Omit<Config, "presets"> = {
  width: 90,
  height: 60,
  backlash: [0, 0],
  jogFeed: 800,
  drawFeed: 500,
  lastPort: null,
  swap: true,
};
const POLL_MS = 150;
/** The page's drawing canvas, and the share of the screen left clear at each edge. */
const CANVAS: Vec = [1000, 700];
const CANVAS_INSET = 0.1;
const DREAM_JOB = "dream";
/** Homing: how far past the saved screen to drive, how gently, and how far to step back off the frame. */
const HOME_OVERSHOOT = 1.15;
/** Fast enough that a full push takes about half a minute, slow enough not to stall on the way there. */
const HOME_FEED = 1200;
const HOME_BACKOFF = 1;
const BAUD = 115200;

const ERRORS: Record<string, string> = {
  "1": "expected a command letter",
  "2": "bad number format",
  "3": "unknown $ command",
  "8": "only allowed while idle",
  "9": "locked: the board is in alarm (press Unlock)",
  "15": "jog target is outside the soft limits ($20)",
  "20": "unsupported G-code",
  "22": "feed rate not set",
};

interface Pending {
  line: string;
  lines: string[];
  resolve: (lines: string[]) => void;
  reject: (err: Error) => void;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const fmt = (n: number) => {
  const s = n.toFixed(3);
  return Number(s) === 0 ? "0.000" : s;
};

function timeout<T>(p: Promise<T>, ms: number, message: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(message)), ms);
    p.then(
      (v) => { clearTimeout(t); resolve(v); },
      (e) => { clearTimeout(t); reject(e); },
    );
  });
}

export class Machine {
  private transport: Transport | null = null;
  private port: string | null = null;
  private state = "Disconnected";
  private mpos = [0, 0, 0];
  private wco = [0, 0, 0];
  private wpos: Vec = [0, 0];
  private homed = false;

  /** Where GRBL will be (work coords) once everything sent so far has run. */
  private plan: Vec = [0, 0];
  /** Direction each knob last turned; decides which side of the slack we're on. */
  private dir: Vec = [1, 1];
  /** True when `plan` can't be trusted and must be re-read from a status report. */
  private dirty = true;

  private queue: Pending[] = [];
  private active: Pending | null = null;
  private job: Snapshot["job"] = null;
  /** Every point of the running job; more can be added while it draws. */
  private jobPoints: Vec[] = [];
  private jobToken = 0;
  private expectReset = false;

  private poll: ReturnType<typeof setInterval> | null = null;
  private statusWaiters: (() => void)[] = [];
  private listeners = new Set<(ev: Ev) => void>();
  private logId = 0;

  settings: Record<string, string> = {};
  config: Config = loadConfig();
  log: LogEntry[] = [];

  // --------------------------------------------------------------- events

  subscribe(fn: (ev: Ev) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(ev: Ev): void {
    for (const fn of this.listeners) fn(ev);
  }

  private say(kind: LogEntry["kind"], text: string): void {
    const entry = { id: ++this.logId, kind, text };
    this.log.push(entry);
    if (this.log.length > 400) this.log.splice(0, this.log.length - 400);
    this.emit({ type: "log", entry });
  }

  snapshot(): Snapshot {
    return {
      connected: this.transport !== null,
      port: this.port,
      state: this.state,
      pos: this.stylus(this.wpos),
      homed: this.homed,
      job: this.job,
    };
  }

  private pushState(): void {
    this.emit({ type: "state", state: this.snapshot() });
  }

  // ----------------------------------------------------------- connection

  async listPorts(): Promise<PortInfo[]> {
    const ports = await SerialPort.list();
    return ports
      .map((p) => ({ ...p, path: p.path.replace("/dev/tty.", "/dev/cu.") }))
      .filter((p) => !/Bluetooth|debug-console/i.test(p.path) && (p.vendorId || /usb|wch|slab/i.test(p.path)))
      .map((p) => ({
        path: p.path,
        label: `${p.path.replace("/dev/", "")}${p.manufacturer ? ` (${p.manufacturer})` : ""}`,
      }));
  }

  async connect(portPath: string): Promise<void> {
    if (this.transport) await this.disconnect();
    const sim = portPath === SIM_PORT;
    this.state = "Connecting";
    this.port = portPath;
    this.settings = {};
    // Opening the port reboots the board, so any earlier origin is gone.
    this.homed = false;

    if (sim) {
      this.transport = new SimGrbl((line) => this.handleLine(line));
    } else {
      const serial = new SerialPort({ path: portPath, baudRate: BAUD, autoOpen: false });
      await new Promise<void>((resolve, reject) =>
        serial.open((err) => (err ? reject(new Error(`Could not open ${portPath}: ${err.message}`)) : resolve())),
      ).catch((err) => {
        this.state = "Disconnected";
        this.port = null;
        throw err;
      });
      serial.pipe(new ReadlineParser({ delimiter: "\n" })).on("data", (l: string) => this.handleLine(l));
      serial.on("close", () => this.cleanup("Port closed"));
      serial.on("error", (err) => this.say("err", `Serial error: ${err.message}`));
      this.transport = {
        write: (data) => serial.write(Buffer.from(data, "latin1")),
        close: () => new Promise((resolve) => (serial.isOpen ? serial.close(() => resolve()) : resolve())),
      };
    }
    this.pushState();
    this.say("info", `Opened ${sim ? "the simulator" : portPath}`);

    try {
      // Opening the port can reboot the ESP32; give it time to print its banner.
      await sleep(sim ? 100 : 2200);
      this.failPending("Reset");
      this.transport.write("\n");
      await sleep(100);
      this.failPending("Reset");
      this.poll = setInterval(() => this.transport?.write("?"), POLL_MS);
      await timeout(this.send("$$"), 4000, "The port opened but nothing answered like GRBL. Wrong port, or is the board powered?");
      await this.send("G21");
      await this.send("G90");
    } catch (err) {
      await this.disconnect();
      throw err;
    }
    this.dirty = true;
    this.emit({ type: "settings", settings: this.settings });
    this.setConfig({ lastPort: portPath });
    if (this.state.startsWith("Alarm")) this.say("info", "The board is in ALARM. Press Unlock before moving.");
  }

  async disconnect(): Promise<void> {
    const t = this.transport;
    this.cleanup("Disconnected");
    await t?.close().catch(() => {});
  }

  private cleanup(reason: string): void {
    if (!this.transport && this.state === "Disconnected") return;
    if (this.poll) clearInterval(this.poll);
    this.poll = null;
    this.transport = null;
    this.port = null;
    this.state = "Disconnected";
    this.job = null;
    this.jobToken++;
    this.failPending(reason);
    this.say("info", reason);
    this.pushState();
  }

  // ------------------------------------------------------------- protocol

  private handleLine(raw: string): void {
    const line = raw.trim();
    if (!line) return;

    if (line.startsWith("<")) {
      this.parseStatus(line);
      return;
    }
    if (line === "ok") {
      const done = this.active;
      this.active = null;
      done?.resolve(done.lines);
      this.pump();
      return;
    }
    const error = /^error:(\d+)/.exec(line);
    if (error) {
      const text = `error:${error[1]} ${ERRORS[error[1]] ?? ""}`.trim();
      const failed = this.active;
      this.active = null;
      this.say("err", failed ? `${failed.line} → ${text}` : text);
      failed?.reject(new Error(text));
      this.pump();
      return;
    }
    if (/^Grbl\s/i.test(line)) {
      // The board (re)started. A reset we didn't ask for means it lost power
      // or was rebooted, so the origin can no longer be trusted.
      if (!this.expectReset && this.state !== "Connecting") this.homed = false;
      this.expectReset = false;
      this.failPending("Board reset");
      this.dirty = true;
    }
    const setting = /^\$(\d+)=([^\s(]+)/.exec(line);
    if (setting) this.settings[setting[1]] = setting[2];
    this.active?.lines.push(line);
    if (!setting) this.say(/^ALARM/.test(line) ? "err" : "rx", line);
  }

  private parseStatus(line: string): void {
    const fields = line.slice(1, -1).split("|");
    this.state = fields[0];
    let work: number[] | null = null;
    for (const field of fields.slice(1)) {
      const [key, value] = field.split(":");
      const nums = (value ?? "").split(",").map(Number);
      if (key === "MPos") this.mpos = nums;
      else if (key === "WPos") work = nums;
      else if (key === "WCO") this.wco = nums;
    }
    if (work) this.mpos = work.map((v, i) => v + (this.wco[i] ?? 0));
    this.wpos = this.fromBoard([this.mpos[0] - (this.wco[0] ?? 0), this.mpos[1] - (this.wco[1] ?? 0)]);
    this.pushState();
    const waiters = this.statusWaiters;
    this.statusWaiters = [];
    for (const w of waiters) w();
  }

  private send(line: string, quiet = false): Promise<string[]> {
    if (!this.transport) return Promise.reject(new Error("Not connected"));
    return new Promise((resolve, reject) => {
      this.queue.push({ line, lines: [], resolve, reject });
      if (!quiet) this.say("tx", line);
      this.pump();
    });
  }

  private pump(): void {
    if (this.active || !this.queue.length || !this.transport) return;
    this.active = this.queue.shift()!;
    this.transport.write(this.active.line + "\n");
  }

  private failPending(reason: string): void {
    const pending = [...(this.active ? [this.active] : []), ...this.queue];
    this.active = null;
    this.queue = [];
    for (const p of pending) p.reject(new Error(reason));
  }

  private nextStatus(): Promise<void> {
    return timeout(
      new Promise<void>((resolve) => this.statusWaiters.push(resolve)),
      1500,
      "The board stopped answering",
    );
  }

  /** Waits until the machine has really stopped, then re-reads its position. */
  private async settle(maxMs = 20000): Promise<void> {
    const started = Date.now();
    let last: string | null = null;
    for (;;) {
      await this.nextStatus();
      if (this.state.startsWith("Alarm")) throw new Error("The board is in ALARM. Press Unlock.");
      const key = this.state === "Idle" && !this.active && !this.queue.length ? this.wpos.join(",") : null;
      if (key !== null && key === last) break;
      last = key;
      if (Date.now() - started > maxMs) throw new Error(`Timed out waiting for the machine to stop (state: ${this.state})`);
    }
    this.plan = [...this.wpos];
    this.dirty = false;
  }

  // --------------------------------------------------------------- motion

  /** Screen axis (0 = X, left knob) to the board axis that drives it. */
  private boardAxis(axis: 0 | 1): 0 | 1 {
    return this.config.swap ? ((1 - axis) as 0 | 1) : axis;
  }

  private toBoard([a, b]: Vec): Vec {
    return this.config.swap ? [b, a] : [a, b];
  }

  private fromBoard([x, y]: Vec): Vec {
    return this.config.swap ? [y, x] : [x, y];
  }

  private offset(axis: 0 | 1): number {
    return this.dir[axis] < 0 ? this.config.backlash[axis] : 0;
  }

  /** Stylus position for a given GRBL work position. */
  private stylus(work: Vec): Vec {
    return [work[0] + this.offset(0), work[1] + this.offset(1)];
  }

  /**
   * GRBL targets that put the stylus at `target`. When a knob reverses, the
   * first target only takes up the slack (the stylus does not move), and the
   * second is the real move.
   */
  private stepsTo(target: Vec): Vec[] {
    const from = this.stylus(this.plan);
    const takeUp: Vec = [...this.plan];
    let reversed = false;
    for (const axis of [0, 1] as const) {
      const delta = target[axis] - from[axis];
      const d = Math.abs(delta) < 1e-4 ? 0 : Math.sign(delta);
      if (d !== 0 && d !== this.dir[axis]) {
        this.dir[axis] = d;
        if (this.config.backlash[axis] > 0) {
          takeUp[axis] += d * this.config.backlash[axis];
          reversed = true;
        }
      }
    }
    const goal: Vec = [target[0] - this.offset(0), target[1] - this.offset(1)];
    const out: Vec[] = [];
    if (reversed) out.push(takeUp);
    const prev = reversed ? takeUp : this.plan;
    if (Math.abs(goal[0] - prev[0]) > 1e-4 || Math.abs(goal[1] - prev[1]) > 1e-4) out.push(goal);
    this.plan = goal;
    return out;
  }

  private clamp(p: Vec, free = false): Vec {
    if (!this.homed) return p;
    // While the far corner is being found, only the origin edges are known.
    if (free) return [Math.max(0, p[0]), Math.max(0, p[1])];
    return [
      Math.min(this.config.width, Math.max(0, p[0])),
      Math.min(this.config.height, Math.max(0, p[1])),
    ];
  }

  private requireReady(): void {
    if (!this.transport) throw new Error("Not connected");
    if (this.job) throw new Error("Busy drawing. Press Stop first.");
  }

  /** Moves the stylus by (dx, dy) mm. Kept inside the screen once the origin is set. */
  async jog(dx: number, dy: number, feed: number, free = false): Promise<void> {
    this.requireReady();
    if (this.dirty) await this.settle();
    const from = this.stylus(this.plan);
    const target = this.clamp([from[0] + dx, from[1] + dy], free);
    for (const step of this.stepsTo(target)) {
      const [x, y] = this.toBoard(step);
      await this.send(`$J=G90 G21 X${fmt(x)} Y${fmt(y)} F${Math.round(feed)}`, true);
    }
  }

  jogCancel(): void {
    if (!this.transport) return;
    this.transport.write("\x85");
    this.dirty = true;
  }

  /** Draws a path of stylus positions as one continuous line. */
  async draw(points: Vec[], feed: number, name: string): Promise<void> {
    this.requireReady();
    if (!this.homed) throw new Error("Set the origin first (Calibrate tab) so the drawing lands on the screen.");
    if (!points.length) throw new Error("Nothing to draw");
    if (this.dirty) await this.settle();

    const token = ++this.jobToken;
    const all = (this.jobPoints = [...points]);
    const job = (this.job = { name, sent: 0, total: all.length });
    this.say("info", `Drawing "${name}": ${points.length} points at F${Math.round(feed)}`);
    this.pushState();

    void (async () => {
      try {
        for (;;) {
          while (job.sent < all.length) {
            for (const step of this.stepsTo(this.clamp(all[job.sent]))) {
              const [x, y] = this.toBoard(step);
              await this.send(`G1 X${fmt(x)} Y${fmt(y)} F${Math.round(feed)}`, true);
              if (token !== this.jobToken) return;
            }
            job.sent++;
          }
          // Everything is in GRBL's planner; wait for the motors to finish.
          let idle = 0;
          while (idle < 2) {
            await this.nextStatus();
            if (token !== this.jobToken) return;
            idle = this.state === "Idle" ? idle + 1 : 0;
          }
          // More of the drawing may have been added while the motors caught up.
          if (job.sent >= all.length) break;
        }
        this.say("info", `Finished "${name}"`);
      } catch (err) {
        if (token !== this.jobToken) return;
        this.say("err", `Drawing stopped: ${(err as Error).message}`);
        this.dirty = true;
      }
      if (token === this.jobToken) {
        this.job = null;
        this.pushState();
      }
    })();
  }

  /**
   * Draws a piece of a dream. `points` are in the page's canvas units (1000 x 700,
   * origin top-left). The `frame` of the canvas they lie in is fitted
   * inside the calibrated screen, keeping its shape. While a dream is already being drawn the piece joins the end of it.
   * Does nothing, and says why, when the machine is not ready.
   */
  async drawCanvas(points: Vec[], frame: readonly [number, number, number, number] = [0, 0, CANVAS[0], CANVAS[1]]): Promise<{ drawing: boolean; reason?: string }> {
    if (!this.transport) return { drawing: false, reason: "The machine is not connected." };
    if (!this.homed) return { drawing: false, reason: "The machine's corners are not set." };
    const { width, height } = this.config;
    // The frame is the box of the canvas the drawing lies in: that, not the whole canvas, is fitted to the screen.
    const [fx, fy, fw, fh] = frame;
    if (!(fw > 0) || !(fh > 0)) return { drawing: false, reason: "The drawing has no size." };
    const scale = Math.min(width / fw, height / fh) * (1 - 2 * CANVAS_INSET);
    const left = (width - fw * scale) / 2 - fx * scale;
    const bottom = (height - fh * scale) / 2;
    const mapped: Vec[] = [];
    for (const [cx, cy] of points) {
      const p: Vec = [left + cx * scale, bottom + (fy + fh - cy) * scale];
      const last = mapped[mapped.length - 1];
      // The tracer's points can be closer together than a motor step.
      if (last && Math.hypot(p[0] - last[0], p[1] - last[1]) < 0.02) continue;
      mapped.push(p);
    }
    if (!mapped.length) return { drawing: true };
    if (this.job?.name === DREAM_JOB) {
      this.jobPoints.push(...mapped);
      this.job.total = this.jobPoints.length;
      this.pushState();
      return { drawing: true };
    }
    if (this.job) return { drawing: false, reason: "The machine is busy with another drawing." };
    await this.draw(mapped, this.config.drawFeed, DREAM_JOB);
    return { drawing: true };
  }

  /**
   * Draws the backlash test in the middle of the screen: two hairpins, one for
   * each knob. Each goes out, steps a little to the side and comes straight
   * back the same distance, with a short stub before and after. If the slack
   * in that knob is taken up exactly, the pen comes back to the line it left
   * and the two stubs are in line; if not, they are apart by the error.
   * Finds the bottom-left corner first when that has not been done since power-up.
   */
  async backlashTest(): Promise<void> {
    if (!this.homed) await this.home();
    const { width, height } = this.config;
    const unit = Math.min(width, height);
    const out = unit * 0.25;
    const stub = unit * 0.08;
    const side = unit * 0.03;
    const gap = unit * 0.1;
    // Both hairpins side by side, centred on the screen.
    const x = (width - (2 * stub + side + gap + out)) / 2;
    const y = (height - out) / 2;
    const points: Vec[] = [
      // Come in going up and right, so both knobs are already pushing that way.
      [x - stub, y - stub],
      [x, y],
      // Up and down knob: along, up, a little across, back down, along.
      [x + stub, y],
      [x + stub, y + out],
      [x + stub + side, y + out],
      [x + stub + side, y],
      [x + 2 * stub + side, y],
    ];
    // Left and right knob: up, across, a little up, back across, up.
    const x2 = x + 2 * stub + side + gap;
    points.push([x2, y], [x2, y + stub], [x2 + out, y + stub], [x2 + out, y + stub + side], [x2, y + stub + side], [x2, y + 2 * stub + side]);
    await this.draw(points, this.config.drawFeed, "backlash test");
  }

  /** Stops whatever is moving without losing position. */
  async stop(): Promise<void> {
    if (!this.transport) return;
    this.jobToken++;
    this.job = null;
    this.failPending("Stopped");
    this.dirty = true;
    await this.nextStatus().catch(() => {});

    if (this.state === "Jog") {
      this.transport.write("\x85");
    } else if (this.state !== "Idle") {
      // Feed hold decelerates under control, so a reset afterwards keeps position.
      this.transport.write("!");
      const started = Date.now();
      while (!/^(Hold:0|Hold$|Idle|Alarm)/.test(this.state) && Date.now() - started < 5000) {
        await this.nextStatus().catch(() => {});
      }
      this.expectReset = true;
      this.transport.write("\x18");
      await sleep(700);
      this.failPending("Stopped");
      await this.send("G21").catch(() => {});
      await this.send("G90").catch(() => {});
    }
    this.say("info", "Stopped");
    this.pushState();
  }

  async unlock(): Promise<void> {
    await this.send("$X");
    this.dirty = true;
  }

  /**
   * Finds the bottom-left corner without being shown it. There are no limit
   * switches, so the stylus is driven down and left by more than the whole
   * saved screen: wherever it started, it reaches the corner and the motors
   * stall against the frame for the rest of the move. It then steps off the
   * frame and calls that spot the origin. The saved screen size still holds,
   * so this is all a power-up needs.
   */
  async home(): Promise<void> {
    this.requireReady();
    await this.settle();
    const { width, height } = this.config;
    const feed = HOME_FEED;
    const relative = async (d: Vec): Promise<void> => {
      const [x, y] = this.toBoard(d);
      this.dirty = true;
      await this.send(`$J=G91 G21 X${fmt(x)} Y${fmt(y)} F${Math.round(feed)}`, true);
      // Long enough for the whole move at this speed, with room to spare.
      await this.settle(((Math.hypot(d[0], d[1]) / feed) * 60 + 10) * 1000);
    };
    // Always the whole screen and more, wherever the board thinks the stylus is. The board only
    // counts the steps it asked for: a drawing that skipped steps leaves its idea of the position
    // wrong, and a push measured from there stops short of the corner. The origin is then set in
    // the wrong place, and the next drawing lands off to one side with part of it past the frame.
    const push: Vec = [-width * HOME_OVERSHOOT, -height * HOME_OVERSHOOT];
    this.say("info", `Homing: driving ${fmt(-push[0])} × ${fmt(-push[1])} mm into the bottom-left corner`);
    await relative(push);
    await relative([HOME_BACKOFF, HOME_BACKOFF]);
    await this.setOrigin();
  }

  /** Declares the stylus's current spot to be the bottom-left corner (0, 0). */
  async setOrigin(): Promise<void> {
    this.requireReady();
    await this.settle();
    await this.send("G10 L20 P1 X0 Y0");
    this.dir = [1, 1];
    this.homed = true;
    await this.settle();
    this.say("info", "Origin set: this spot is now X0 Y0");
  }

  /** Takes the stylus position as the top-right corner, which fixes the screen size. */
  async setCorner(): Promise<Vec> {
    this.requireReady();
    if (!this.homed) throw new Error("Set the origin at the bottom-left corner first.");
    await this.settle();
    const [w, h] = this.stylus(this.plan).map((v) => Math.round(v * 10) / 10);
    if (!(w >= 5) || !(h >= 5)) throw new Error("Jog up and right to the top-right corner first.");
    this.setConfig({ width: w, height: h });
    this.say("info", `Screen size set: ${w} x ${h} mm`);
    return [w, h];
  }

  async raw(line: string): Promise<string[]> {
    if (!this.transport) throw new Error("Not connected");
    this.dirty = true;
    const lines = await this.send(line);
    if (line.trim() === "$$") this.emit({ type: "settings", settings: this.settings });
    return lines;
  }

  // ------------------------------------------------------------- settings

  async writeSetting(key: number, value: number): Promise<void> {
    this.requireReady();
    if (!Number.isFinite(value)) throw new Error("Not a number");
    await this.settle();
    const text = Number.isInteger(value) ? String(value) : value.toFixed(3);
    await this.send(`$${key}=${text}`);
    this.settings[String(key)] = text;
    this.emit({ type: "settings", settings: this.settings });
    // Steps/mm changes rescale every reported position.
    await this.settle();
  }

  async invert(axis: 0 | 1): Promise<void> {
    const mask = parseInt(this.settings["3"] ?? "0", 10) || 0;
    await this.writeSetting(3, mask ^ (1 << this.boardAxis(axis)));
  }

  /** Corrects steps/mm from a line that was asked for and what it measured. */
  async rescale(axis: 0 | 1, commanded: number, measured: number): Promise<number> {
    const key = 100 + this.boardAxis(axis);
    const current = parseFloat(this.settings[String(key)] ?? "");
    if (!(current > 0)) throw new Error(`Couldn't read $${key} from the board`);
    if (!(commanded > 0) || !(measured > 0)) throw new Error("Both lengths must be above zero");
    const next = Math.round(((current * commanded) / measured) * 1000) / 1000;
    await this.writeSetting(key, next);
    return next;
  }

  setConfig(patch: Partial<Config>): void {
    const next = { ...this.config, ...patch };
    const positive = (v: unknown, fallback: number) => (typeof v === "number" && v > 0 ? v : fallback);
    next.width = positive(next.width, this.config.width);
    next.height = positive(next.height, this.config.height);
    next.jogFeed = positive(next.jogFeed, this.config.jogFeed);
    next.drawFeed = positive(next.drawFeed, this.config.drawFeed);
    const b = Array.isArray(next.backlash) ? next.backlash : this.config.backlash;
    next.backlash = [Math.max(0, Number(b[0]) || 0), Math.max(0, Number(b[1]) || 0)];
    next.swap = !!next.swap;
    // Until one is saved, the screen that is already measured is the only preset.
    const presets = Array.isArray(next.presets) ? next.presets : [{ name: "Travel", width: next.width, height: next.height }];
    next.presets = presets
      .filter((preset) => preset && typeof preset.name === "string" && preset.name.trim() && preset.width > 0 && preset.height > 0)
      .map((preset) => ({ name: preset.name.trim(), width: Number(preset.width), height: Number(preset.height) }));
    if (patch.backlash || next.swap !== this.config.swap) this.dirty = true;
    this.config = next;
    try {
      fs.writeFileSync(CONFIG_PATH, JSON.stringify(next, null, 2));
    } catch {
      // Settings still apply for this run.
    }
    this.emit({ type: "config", config: next });
  }
}

function loadConfig(): Config {
  let saved: Partial<Config> = {};
  try {
    saved = JSON.parse(fs.readFileSync(CONFIG_PATH, "utf8"));
  } catch {
    // Nothing saved yet.
  }
  const config = { ...DEFAULTS, ...saved };
  // Until one is saved, the screen that is already measured is the only preset.
  return { ...config, presets: Array.isArray(saved.presets) ? saved.presets : [{ name: "Travel", width: config.width, height: config.height }] };
}

const holder = globalThis as unknown as { __etchMachine?: Machine };

export function getMachine(): Machine {
  const machine = (holder.__etchMachine ??= new Machine());
  // After a code reload in development the kept machine still has the old class's
  // methods. Give it the current ones, and keep its open serial port.
  if (Object.getPrototypeOf(machine) !== Machine.prototype) Object.setPrototypeOf(machine, Machine.prototype);
  return machine;
}
