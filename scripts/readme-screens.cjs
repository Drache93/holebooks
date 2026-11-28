// Takes the README's screenshots (docs/screens/): every page on a Mac-sized
// window and a phone, in light, plus Reading in dark. Run against the sample
// library and the fake Open Library, so the pictures never show real books:
//
//   PORT=5199 node tests/e2e/fake-openlibrary.ts &
//   HOLEBOOKS_DIR=.screens-library HOLEBOOKS_OPENLIBRARY_URL=http://localhost:5199 npx vite dev --port 5174 &
//   CHROMIUM_PATH=/path/to/chromium node scripts/readme-screens.cjs   # CHROMIUM_PATH only if Playwright's own is missing
//
// Delete .screens-library first for a fresh sample library.
const { chromium } = require("playwright");
const out = process.argv[2] || "docs/screens";
const base = "http://localhost:5174";
const visible = (p, role, name) =>
  p.getByRole(role, { name, exact: true }).locator("visible=true").first();
const SHOTS = [
  ["reading", "/"],
  [
    "log",
    "/",
    async (p, tag) => {
      if (tag === "desktop") {
        await p.getByLabel("I'm on page").first().fill("212");
        return;
      }
      await visible(p, "button", "Log pages").click();
      for (const k of ["2", "1", "2"]) await visible(p, "button", k).click();
    },
  ],
  ["finish", "/", (p) => visible(p, "button", "Finished").click()],
  [
    "add-sheet",
    "/",
    async (p, tag) => {
      await visible(p, "link", tag === "phone" ? "Add a book" : "+ Add").click();
      await p.keyboard.type("dune");
      await p.getByText("Frank Herbert · 604 pages").first().waitFor();
    },
  ],
  ["shelf", "/shelf"],
  ["year", "/year"],
  ["settings", "/settings"],
  ["book", "/book/1"],
  [
    "add",
    "/add",
    async (p) => {
      await p
        .getByPlaceholder("Search by title, author, or ISBN…")
        .fill("dune");
      await p.locator(".result-btn").first().waitFor();
    },
  ],
  ["backup", "/library"],
  ["devices", "/devices"],
];
(async () => {
  const b = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
  });
  for (const theme of ["light", "dark"])
    for (const [w, h, tag, scale] of [
      [1280, 820, "desktop", 1],
      [390, 844, "phone", 2],
    ]) {
      const ctx = await b.newContext({
        viewport: { width: w, height: h },
        deviceScaleFactor: scale,
        colorScheme: theme,
        hasTouch: tag === "phone",
      });
      await ctx.addCookies([{ name: "theme", value: theme, url: base }]);
      const p = await ctx.newPage();
      for (const [name, path, open] of SHOTS) {
        await p.goto(base + path, { waitUntil: "networkidle" });
        if (tag === "desktop")
          await p.evaluate(() => {
            document.documentElement.dataset.window = "mac";
            const d = document.createElement("div");
            d.style.cssText =
              "position:fixed;top:0;left:0;height:52px;display:flex;gap:8px;align-items:center;padding-left:20px;z-index:9999;pointer-events:none";
            d.innerHTML = ["#FF5F57", "#FEBC2E", "#28C840"]
              .map(
                (c) =>
                  `<i style="width:12px;height:12px;border-radius:50%;background:${c}"></i>`,
              )
              .join("");
            document.body.append(d);
          });
        if (open) await open(p, tag);
        await p.waitForTimeout(600);
        if (theme === "light")
          await p.screenshot({ path: `${out}/${name}-${tag}.png` });
        else if (name === "reading")
          await p.screenshot({ path: `${out}/${name}-${tag}-dark.png` });
      }
      await ctx.close();
    }
  await b.close();
})();
