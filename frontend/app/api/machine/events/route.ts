import { getMachine } from "@/lib/machine/server/machine";
import type { Ev } from "@/lib/machine/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Server-sent events: the machine's live position, state, log lines and settings. */
export async function GET(req: Request): Promise<Response> {
  const m = getMachine();
  const encoder = new TextEncoder();
  let unsubscribe = () => {};

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const push = (ev: Ev) => {
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(ev)}\n\n`));
        } catch {
          unsubscribe();
        }
      };
      push({ type: "hello", state: m.snapshot(), settings: m.settings, config: m.config, log: m.log });
      unsubscribe = m.subscribe(push);
      req.signal.addEventListener("abort", () => {
        unsubscribe();
        try {
          controller.close();
        } catch {
          // already closed
        }
      });
    },
    cancel() {
      unsubscribe();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
