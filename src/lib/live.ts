import { onMount } from "svelte";
import { invalidateAll, beforeNavigate } from "$app/navigation";

// Pages show the app as it is now. The server pushes what changed over one
// event stream (/api/events), never polled: the library (written here or by
// another device), covers being looked up, linking devices, and backup
// progress. A page's data loads again on the first three, but not while the
// user is typing, which a load would undo: then once they leave the field.
// Nor while going to another page, which a load would cancel: then once there.

export type Change = "library" | "covers" | "devices" | "backup";

const RELOAD: Change[] = ["library", "covers", "devices"];
const KEYS = new Set([
  "button",
  "submit",
  "reset",
  "checkbox",
  "radio",
  "range",
  "file",
]);

// Whether a load now would lose what the user is typing.
export function typing(el: Element | null): boolean {
  if (el === null) return false;
  if (el.tagName === "TEXTAREA" || el.tagName === "SELECT") return true;
  if (el.tagName === "INPUT") return !KEYS.has((el as HTMLInputElement).type);
  return (el as HTMLElement).isContentEditable === true;
}

type Listener = (data: any) => void;

// One stream for every listener on the page.
let source: EventSource | null = null;
const listeners = new Map<Change, Set<Listener>>();

// Calls `fn` with each `what` event's data until the function it gives back
// is called.
export function listen(
  what: Change,
  fn: Listener,
  open: (url: string) => EventSource = (url) => new EventSource(url),
): () => void {
  if (source === null) source = open("/api/events");
  let set = listeners.get(what);
  if (!set) {
    const fns = (set = new Set());
    listeners.set(what, fns);
    source.addEventListener(what, (e) => {
      const data = JSON.parse((e as MessageEvent).data);
      for (const fn of fns) fn(data);
    });
  }
  set.add(fn);
  return () => {
    set.delete(fn);
  };
}

// Loads the page's data again when what it shows changes.
export function followChanges(): void {
  let moving = false;
  let missed = false;
  beforeNavigate((nav) => {
    moving = true;
    // Arrived or given up (a cancelled navigation never arrives).
    nav.complete.catch(noop).finally(() => {
      moving = false;
      if (missed) {
        missed = false;
        invalidateAll();
      }
    });
  });

  onMount(() => {
    let deferred = false;
    function refresh() {
      if (moving) {
        missed = true;
        return;
      }
      if (!typing(document.activeElement)) return void invalidateAll();
      if (deferred) return;
      deferred = true;
      document.addEventListener(
        "focusout",
        () => {
          deferred = false;
          // Focus may be moving to another field.
          setTimeout(refresh, 0);
        },
        { once: true },
      );
    }
    const stops = RELOAD.map((what) => listen(what, refresh));
    return () => stops.forEach((stop) => stop());
  });
}

function noop() {}
