import type { RequestHandler } from "./$types";
import b4a from "b4a";
import type HolebooksApp from "$lib/server/app";
import type { Change } from "$lib/server/app";

// How long a burst of changes is gathered into one event of each kind, such
// as a folder copy counting files.
const BURST = 100;

// What changed, as the app says it, pushed to the page as it happens (server
// sent events): `library`, `covers`, `devices`, and `backup` carrying the
// folder copy's and zip's progress. Nothing is polled.
export const GET: RequestHandler = async ({ locals, request }) => {
  await locals.app?.ready();
  const app = locals.app!;
  let stop = noop;
  const stream = new ReadableStream({
    start(controller) {
      const pending = new Set<Change>();
      let timer: ReturnType<typeof setTimeout> | null = null;
      const send = () => {
        timer = null;
        for (const what of pending)
          controller.enqueue(b4a.from(message(app, what)));
        pending.clear();
      };
      const onchanged = (what: Change) => {
        pending.add(what);
        if (timer === null) timer = setTimeout(send, BURST);
      };
      app.on("changed", onchanged);
      stop = () => {
        app.off("changed", onchanged);
        if (timer !== null) clearTimeout(timer);
      };
      request.signal.addEventListener("abort", () => stop());
      // Opens the stream at once, so the page knows it's listening.
      controller.enqueue(b4a.from(": listening\n\n"));
    },
    cancel() {
      stop();
    },
  });
  return new Response(stream, {
    headers: {
      "content-type": "text/event-stream",
      "cache-control": "no-cache, no-transform",
      "x-accel-buffering": "no",
    },
  });
};

function message(app: HolebooksApp, what: Change): string {
  const data =
    what === "backup"
      ? { folder: app.folder.status(), zip: app.zip?.status() ?? null }
      : {};
  return `event: ${what}\ndata: ${JSON.stringify(data)}\n\n`;
}

function noop() {}
