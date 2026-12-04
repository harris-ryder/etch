// Measures the step in each grid line from a photo crop of the toy's screen.
import sharp from "../../../backend/node_modules/sharp";

const file = process.argv[2]!;
const cfg = JSON.parse(process.argv[3]!);
const { data, info } = await sharp(file).greyscale().raw().toBuffer({ resolveWithObject: true });
const W = info.width, H = info.height;
const dark = (x: number, y: number) => 255 - data[y * W + x]!;

// Follows one line. axis "v": a vertical line, t is y and the position is x. axis "h": the reverse.
function trace(axis: "v" | "h", guess: number, from: number, to: number) {
  let fit = { a: guess, b: 0 };
  let pts: [number, number][] = [];
  for (const half of [22, 9, 6]) {
    pts = [];
    for (let t = from; t <= to; t++) {
      const c = fit.a + fit.b * t;
      let sum = 0, wsum = 0, peak = 0;
      const vals: number[] = [];
      for (let p = Math.round(c - half); p <= Math.round(c + half); p++) {
        const d = axis === "v" ? dark(p, t) : dark(t, p);
        vals.push(d);
      }
      const base = [...vals].sort((x, y) => x - y)[Math.floor(vals.length / 4)]!;
      vals.forEach((d, i) => { const w = Math.max(0, d - base - 25); sum += w * (Math.round(c - half) + i); wsum += w; peak = Math.max(peak, d - base); });
      // Skip rows with no line, and rows where a crossing line fills the window.
      const filled = vals.filter((d) => d - base > 40).length;
      if (peak < 50 || wsum === 0 || filled > 11) continue;
      pts.push([t, sum / wsum]);
    }
    // Least squares with outlier rejection.
    let use = pts;
    for (let k = 0; k < 4; k++) {
      const n = use.length; if (n < 5) break;
      const mt = use.reduce((s, p) => s + p[0], 0) / n, mp = use.reduce((s, p) => s + p[1], 0) / n;
      const b = use.reduce((s, p) => s + (p[0] - mt) * (p[1] - mp), 0) / use.reduce((s, p) => s + (p[0] - mt) ** 2, 0);
      fit = { a: mp - b * mt, b };
      use = pts.filter((p) => Math.abs(p[1] - fit.a - fit.b * p[0]) < 2.5);
    }
    pts = use;
  }
  return { ...fit, n: pts.length, at: (t: number) => fit.a + fit.b * t };
}

const r = (n: number) => Math.round(n * 10) / 10;
const out: Record<string, unknown> = {};
// X ladder: vertical lines. first = lower halves (drawn rightwards), second = upper halves.
const vl = cfg.vLower.map((x: number) => trace("v", x, cfg.vLowerRows[0], cfg.vLowerRows[1]));
const vu = cfg.vUpper.map((x: number) => trace("v", x, cfg.vUpperRows[0], cfg.vUpperRows[1]));
const hl = cfg.hLeft.map((y: number) => trace("h", y, cfg.hLeftCols[0], cfg.hLeftCols[1]));
const hr = cfg.hRight.map((y: number) => trace("h", y, cfg.hRightCols[0], cfg.hRightCols[1]));
const pitchPx = (lines: any[], t: number) => (lines.at(-1).at(t) - lines[0].at(t)) / (lines.length - 1);
const pxPerUnitX = pitchPx(vl, cfg.midY) / cfg.pitch, pxPerUnitY = Math.abs(pitchPx(hl, cfg.midX)) / cfg.pitch;
out.pxPerUnit = [r(pxPerUnitX * 100) / 100, r(pxPerUnitY * 100) / 100];
out.samples = { vl: vl.map((l: any) => l.n), vu: vu.map((l: any) => l.n), hl: hl.map((l: any) => l.n), hr: hr.map((l: any) => l.n) };
out.vLowerX = vl.map((l: any) => r(l.at(cfg.midY)));
out.vUpperX = vu.map((l: any) => r(l.at(cfg.midY)));
out.hLeftY = hl.map((l: any) => r(l.at(cfg.midX)));
out.hRightY = hr.map((l: any) => r(l.at(cfg.midX)));
// Positive X step: the upper half lies to the right. Positive Y step: the right half lies higher.
out.xStepUnits = vl.map((l: any, i: number) => r((vu[i].at(cfg.midY) - l.at(cfg.midY)) / pxPerUnitX));
out.yStepUnits = hl.map((l: any, i: number) => r((l.at(cfg.midX) - hr[i].at(cfg.midX)) / pxPerUnitY));
out.tiltDeg = { vertical: r((Math.atan(vl[2].b) * 180) / Math.PI), horizontal: r((Math.atan(hl[1].b) * 180) / Math.PI) };
console.log(JSON.stringify(out, null, 1));
