import { getMachine } from "@/lib/machine/server/machine";
import type { Vec } from "@/lib/machine/types";

/**
 * Everything the page can ask of the real Etch A Sketch: one POST with an
 * `action`. This only works where the board is plugged in, so on a hosted
 * deployment the machine simply never connects.
 */

// The serial port needs Node, not the edge runtime.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const num = (v: unknown, name: string): number => {
  if (typeof v !== "number" || !Number.isFinite(v)) throw new Error(`${name} must be a number`);
  return v;
};
const axis = (v: unknown): 0 | 1 => {
  if (v !== 0 && v !== 1) throw new Error("axis must be 0 (X) or 1 (Y)");
  return v;
};
const points = (v: unknown): Vec[] => {
  if (!Array.isArray(v)) throw new Error("points must be an array");
  return v.map((p): Vec => {
    const [x, y] = p as number[];
    return [num(x, "x"), num(y, "y")];
  });
};

export async function POST(req: Request): Promise<Response> {
  const m = getMachine();
  try {
    const body = await req.json();
    let result: unknown;
    switch (body.action) {
      case "ports":
        result = await m.listPorts();
        break;
      case "connect":
        await m.connect(String(body.port));
        break;
      case "disconnect":
        await m.disconnect();
        break;
      case "jog":
        await m.jog(num(body.dx, "dx"), num(body.dy, "dy"), num(body.feed, "feed"), body.free === true);
        break;
      case "drawCanvas":
        result = await m.drawCanvas(points(body.points), Array.isArray(body.frame) ? [num(body.frame[0], "frame x"), num(body.frame[1], "frame y"), num(body.frame[2], "frame width"), num(body.frame[3], "frame height")] : undefined);
        break;
      case "speed": {
        // GRBL's live feed override: back to 100%, then up in 10% steps. It tops out at 200%.
        const percent = Math.min(200, Math.max(10, Math.round(num(body.percent, "percent") / 10) * 10));
        const transport = (m as unknown as { transport: { write(data: string): void } | null }).transport;
        if (!transport) throw new Error("Not connected");
        transport.write("\x90");
        const step = percent > 100 ? "\x91" : "\x92";
        for (let i = 0; i < Math.abs(percent - 100) / 10; i++) transport.write(step);
        result = percent;
        break;
      }
      case "respeed": {
        // Pauses the running drawing and carries on at a new speed. The few moves the
        // board had queued are dropped by the pause, so step back a little to cover them.
        const feed = num(body.feed, "feed");
        const inner = m as unknown as { job: { name: string; sent: number } | null; jobPoints: Vec[] };
        if (!inner.job) throw new Error("Nothing is drawing");
        const name = inner.job.name;
        const rest = inner.jobPoints.slice(Math.max(0, inner.job.sent - 40));
        await m.stop();
        await m.draw(rest, feed, name);
        result = rest.length;
        break;
      }
      case "stop":
        await m.stop();
        break;
      case "unlock":
        await m.unlock();
        break;
      case "setOrigin":
        await m.setOrigin();
        break;
      case "home":
        await m.home();
        break;
      case "backlashTest":
        await m.backlashTest();
        break;
      case "setCorner":
        result = await m.setCorner();
        break;
      case "invert":
        await m.invert(axis(body.axis));
        break;
      case "config":
        m.setConfig(body.config ?? {});
        break;
      default:
        throw new Error(`Unknown action: ${body.action}`);
    }
    return Response.json({ ok: true, result });
  } catch (err) {
    return Response.json({ ok: false, error: (err as Error).message }, { status: 400 });
  }
}
