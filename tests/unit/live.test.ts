import { test, expect, vi } from "vitest";
import { typing, listen } from "../../src/lib/live.ts";

const el = (tagName: string, more: object = {}) =>
  ({ tagName, ...more }) as unknown as Element;

test("a load waits while the user types in a field, not while a button has focus", () => {
  expect(typing(null)).toBe(false);
  expect(typing(el("BODY"))).toBe(false);
  expect(typing(el("TEXTAREA"))).toBe(true);
  expect(typing(el("SELECT"))).toBe(true);
  expect(typing(el("INPUT", { type: "text" }))).toBe(true);
  expect(typing(el("INPUT", { type: "number" }))).toBe(true);
  expect(typing(el("INPUT", { type: "submit" }))).toBe(false);
  expect(typing(el("BUTTON"))).toBe(false);
  expect(typing(el("DIV", { isContentEditable: true }))).toBe(true);
});

test("every listener on a page shares one stream, and hears only its kind", () => {
  const target = new EventTarget();
  const open = vi.fn(() => target as unknown as EventSource);
  const library = vi.fn();
  const backup = vi.fn();
  const stopLibrary = listen("library", library, open);
  listen("backup", backup, open);
  expect(open).toHaveBeenCalledTimes(1);
  expect(open).toHaveBeenCalledWith("/api/events");

  target.dispatchEvent(
    new MessageEvent("backup", { data: '{"folder":{"state":"syncing"}}' }),
  );
  expect(backup).toHaveBeenCalledWith({ folder: { state: "syncing" } });
  expect(library).not.toHaveBeenCalled();

  target.dispatchEvent(new MessageEvent("library", { data: "{}" }));
  expect(library).toHaveBeenCalledTimes(1);
  stopLibrary();
  target.dispatchEvent(new MessageEvent("library", { data: "{}" }));
  expect(library, "stopped").toHaveBeenCalledTimes(1);
});

test("a page loads again on a change, but not mid-typing or mid-navigation", async () => {
  vi.resetModules();
  const navigation = await import("$app/navigation");
  const svelte = await import("svelte");
  const invalidateAll = vi
    .spyOn(navigation, "invalidateAll")
    .mockResolvedValue();
  let navigate: ((nav: { complete: Promise<void> }) => void) | null = null;
  vi.spyOn(navigation, "beforeNavigate").mockImplementation(
    (fn) => void (navigate = fn as never),
  );
  vi.spyOn(svelte, "onMount").mockImplementation((fn) => void fn());
  const stream = new EventTarget();
  vi.stubGlobal(
    "EventSource",
    class {
      constructor() {
        return stream;
      }
    },
  );
  const page = new EventTarget() as EventTarget & {
    activeElement: Element | null;
  };
  page.activeElement = null;
  vi.stubGlobal("document", page);

  const { followChanges } = await import("../../src/lib/live.ts");
  followChanges();
  const change = (what: string) =>
    stream.dispatchEvent(new MessageEvent(what, { data: "{}" }));

  change("library");
  expect(invalidateAll).toHaveBeenCalledTimes(1);
  change("backup");
  expect(
    invalidateAll,
    "backup only updates its own panel",
  ).toHaveBeenCalledTimes(1);

  // Typing: once the field is left.
  page.activeElement = el("TEXTAREA");
  change("devices");
  change("covers");
  expect(invalidateAll).toHaveBeenCalledTimes(1);
  page.activeElement = null;
  page.dispatchEvent(new Event("focusout"));
  await new Promise((r) => setTimeout(r, 0));
  expect(invalidateAll).toHaveBeenCalledTimes(2);

  // Going to another page: once there, or once it's given up.
  let arrive = () => {};
  navigate!({ complete: new Promise<void>((resolve) => (arrive = resolve)) });
  change("library");
  expect(invalidateAll).toHaveBeenCalledTimes(2);
  arrive();
  await new Promise((r) => setTimeout(r, 0));
  expect(invalidateAll).toHaveBeenCalledTimes(3);
  navigate!({ complete: Promise.reject(new Error("cancelled")) });
  await new Promise((r) => setTimeout(r, 0));
  change("library");
  expect(invalidateAll).toHaveBeenCalledTimes(4);

  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
