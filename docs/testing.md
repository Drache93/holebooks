# Testing

Four layers, each catching what the one before can't. All of them run on every pull request (`.github/workflows/integrate.yml`).

| Command               | Runs                                                | Where                                  | Catches                                                                                                     |
| --------------------- | --------------------------------------------------- | -------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `npm run check`       | svelte-check, warnings fail                         | Node                                   | Type errors, Svelte's accessibility warnings (missing labels, alt text, invalid ARIA)                       |
| `npm run test:unit`   | Vitest, `tests/unit/`, with coverage                | Node                                   | Logic: form actions, the shelf, search, covers, the storage contract, colour contrast                       |
| `npm run test:bare`   | bare-tap, `tests/bare/`                             | Bare, from the command line            | The storage contract on the runtime the app ships on                                                        |
| `npm run test:addons` | `scripts/check-addons.js`                           | Node, reading the Android binaries     | A native addon too new for the Bare inside the APK, which crashes the app as it starts                      |
| `npm run test:build`  | `scripts/check-build.js`                            | Node, reading `build/server/`          | A package the server bundle `require()`s at run time, which Bare can't load, so the app closes as it starts |
| `npm run test:device` | `tests/bare/` built into an app by bare-native-test | Inside a native app: Linux, Mac, phone | The storage contract with the app's native addons, on the platform's own storage folders                    |
| `npm run test:e2e`    | Playwright, `tests/e2e/`                            | Chromium, desktop and phone size       | Screens and journeys, accessibility (axe), layout at five widths                                            |

`npm test` runs unit, Bare and end to end in turn.

## The storage contract

`tests/store/contract.ts` is what the screens need from storage, written once: books are kept, merged on update, survive the app closing, and covers are fetched once and kept. It talks only to `src/lib/server/books.ts` and to a library opened by `tests/store/open.ts`, and two runners feed it: Vitest (`tests/unit/store.test.ts`) and bare-tap (`tests/bare/store.ts`).

The library is a beedrive, and the contract passes on it unchanged, plus clearing a field with null and deleting a book's cover. Two more Vitest files cover what one device can't: `tests/unit/devices.test.ts` links two apps by code on a DHT of their own (`hyperdht/testnet`, bound to 127.0.0.1) and checks that books, covers and concurrent edits to different fields of one book reach both; `tests/unit/legacy.test.ts` opens a library written by the HyperDB versions and checks it's carried over once.

## On a phone

```sh
npm run test:device -- --platform android            # the phone plugged in over USB, with USB debugging on
npm run test:device -- --platform android -d Pixel   # pick one by name
npm run test:device -- --platform darwin             # this Mac
```

bare-native-test builds `tests/bare/` into an app for the device, installs it, and streams its TAP output. It needs bare-native 0.3, while the app still ships 0.1 through sveltekit-adapter-bare, so the runner lives in its own package (`tests/device/`) with its own bare-native. The tests run the same Bare engine and native addons (RocksDB, the storage folders) as the app, but not the app's WebView or its HTTP server: those are covered by Playwright.

CI runs it inside a Linux app and a Mac app. Android needs a phone or an emulator, so it's run by hand before a release that touches storage.

## End to end

The app runs on a library of its own, `.e2e-library`, emptied and seeded with the sample books each run, and talks to a fake Open Library (`tests/e2e/fake-openlibrary.ts`), so a run never touches your books or the network. Anything else a page tries to reach (Google Fonts, the real covers server) is refused, and listed in the `outside` fixture. The dev server for the tests is on port 5174, so `npm run dev` can stay on 5173.

Each test that changes a book adds its own (`addBook` in `tests/e2e/fixtures.ts`), so tests don't depend on each other's leftovers. The sample books have fixed ids, for screens that only read.

- `screens.ts` lists every screen once. The accessibility scan and the layout check both visit each one, so a new screen goes there.
- `a11y.test.ts`: axe, WCAG 2.2 AA, at 1280px and 390px, in light and dark, plus a keyboard check that focus is always visible.
- `layout.test.ts`: "nothing cut off" at 320, 360, 390, 430 and 1280px: no sideways scroll, nothing past the edge, nothing clipped without an ellipsis.
- `flows.test.ts`: whole journeys (find a book, read it, finish it, see it counted, remove it). These also run at phone size with touch (the `phone` project).

On a machine whose Chromium doesn't match Playwright's, point at another with `CHROMIUM_PATH=/path/to/chromium npm run test:e2e`.

## Known gaps

A test for something the app gets wrong today is written for the right behaviour and marked as expected to fail: `test.fails` in Vitest, `test.fail` in Playwright, and the `KNOWN` lists in `a11y.test.ts`, `layout.test.ts` and `contrast.test.ts`. CI stays green, and the gap stays visible. Fixing one makes its test pass, which the runner reports as a failure: remove the marker then, so it can't come back.

## Native addons and the Bare runtime

The Bare runtime inside the APK comes from bare-native (through `bare-ndk`), not from the `bare` package used for `test:bare`. sveltekit-adapter-bare needs bare-native 0.1, which ships Bare 1.25, while new releases of native addons are built for newer Bare. An addon that asks for a function its runtime doesn't have can't be loaded, and on Android the app closes as it starts with nothing on screen. v0.1.0 to v0.2.0 did this: `bare-type` 1.6 (pulled in by sodium-native and bare-crypto through `bare-assert` 1.3) needs Bare 1.37.

`npm run test:addons` reads every addon's prebuilt Android binary and checks each function it needs from the runtime against what bare-ndk's `libbare.so` exports. The Build and Release workflows run the same check on the built APK, so a release that would crash is never published.

When it fails, pin the addon (or whatever pulls it in) to the newest version that passes, with `overrides` in `package.json`.

The app is on bare-native 0.3 (Bare 1.38), like ekho. sveltekit-adapter-bare 0.2 was written for bare-native 0.1, so `patches/sveltekit-adapter-bare+0.2.0.patch` (applied by patch-package after every install) moves its window code to 0.3: the page is set with `webView.url`, the inspector with `webView.inspectable`, and the window is shown. Drop the patch once the adapter supports 0.3 itself. The patch also shows any uncaught error on screen instead of closing, so a crash on a phone can be read without a cable.

The adapter bundles the server as ESM and leaves every package in `dependencies` outside the bundle. A CommonJS module inside the bundle that requires one of those (such as `b4a`) fails at start with "Dynamic require of … is not supported". `npm run test:build` (after `npm run build`) finds these; move the package to `devDependencies` so it's bundled.

The Build workflow also installs the APK on an Android emulator, opens it, presses back on the first page and checks the app closes without crashing, and keeps logcat and a screenshot (the `android-emulator` artifact).

Android's back button and edge swipe come from `bare-navigation-android` (as in ekho), wired in the adapter patch (`files/lib/back.js`): each press goes to the page over `/__back`, and `src/lib/back.ts` goes back in the page's history, or closes the app from the first page. The patch also closes the server, its connections and the app's storage when Bare exits, since Bare can't end while anything is left open. The macOS build defers `bare-navigation-android`, which is Android only.

The Build and Release workflows also open the macOS app (`scripts/desktop-smoke.sh`) and fail unless its window is shown. The adapter patch puts the web view inside a plain view, because bare-native 0.3.8 on macOS reads safe-area insets from the window's content view, which a WebKit web view doesn't have; v0.9.1 threw there and showed only a Dock icon.

## Coverage

`npm run test:unit` prints coverage and writes `coverage/index.html`. It fails below 90% of lines, statements and functions and 80% of branches, over `src/lib` and the server routes. Svelte components aren't counted there; Playwright covers them.
