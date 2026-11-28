# Holebooks

A personal reading journal for your phone and computer. Open it and the books you're reading are right there: say what page you're on, mark a book finished with a few stars and a line to remember it by, and watch the year add up. Your library lives on your own devices, shared between them with a code, with no account and no server.

<img src="docs/screens/reading-desktop.png" alt="Reading, the first screen, on a Mac" width="68%"> <img src="docs/screens/reading-phone.png" alt="Reading, the first screen, on a phone" width="28%">

Built with [SvelteKit](https://svelte.dev/docs/kit) on the [Bare](https://github.com/holepunchto/bare) runtime, packaged as a native desktop and Android app via [`sveltekit-adapter-bare`](https://github.com/holepunchto/sveltekit-adapter-bare).

## Guide

Holebooks has four sections. On a computer they're named across the top bar, each with what it holds (books reading, books on the shelf, books read against the goal), with search, **+ Add** and Settings on the right. On the Mac the window has no title bar of its own: the traffic lights sit at the left of that bar, and the bar's empty stretches drag the window. On a phone the sections are in the tab bar along the bottom, with **Add** in the middle.

Buttons are words: an action is written in italic with a fine underline, and the one that matters most is in plum. Each sheet has one solid plum button, for the step that finishes it.

### Reading

The first screen: today's date, and a card for each book you're reading with the page you're on and how far through you are.

- **Up next:** the books you want to read, longest waiting first. Tap one to open it.
- **This year:** books finished against your goal, whether you're ahead of or behind an even pace, and pages read. Tap it for the Year.
- With nothing on the shelf yet, Reading asks what you're reading right now and searches for it, or offers to link this device to another or restore a backup.

### Logging pages

On a phone, **Log pages** on a card opens a sheet: type the page you're on with the number pad, or tap **+5**, **+10** or **+25**, and it shows how many pages that is today. **Save page N** keeps it, and **Finished it** goes straight to finishing the book. On a computer, type the page into the card and **Save**.

<img src="docs/screens/log-desktop.png" alt="Typing a page into a card, on a Mac" width="68%"> <img src="docs/screens/log-phone.png" alt="The page logger with its number pad, on a phone" width="28%">

### Finishing a book

**Finished** on a card opens a sheet: give it stars, write one line to remember it by (kept with the book's notes), and **Add to** the year. It says which book of your goal it is; **not today?** picks another day. It rises from the bottom on a phone and sits in the middle on a computer.

<img src="docs/screens/finish-desktop.png" alt="The finish sheet, on a Mac" width="68%"> <img src="docs/screens/finish-phone.png" alt="The finish sheet, on a phone" width="28%">

### Adding a book

**+ Add** (or **Add** in a phone's tab bar) opens a sheet from any section. Search Open Library by title, author or ISBN: one tap on a result adds it to To read. A long press, or **⋯**, asks whether it goes on To read, Reading or Read instead. **Type it in** opens the full form.

<img src="docs/screens/add-sheet-desktop.png" alt="Adding a book from the sheet, on a Mac" width="68%"> <img src="docs/screens/add-sheet-phone.png" alt="Adding a book from the sheet, on a phone" width="28%">

### Shelf

Every book, with a search across titles and authors, and **All**, **Reading**, **To read** and **Read** to show one list. On a computer it's one grid of covers. On a phone, All shows the year's reads with their stars (the years either side are a tap away) and then what's to read. Tap any book to open it.

<img src="docs/screens/shelf-desktop.png" alt="The shelf, on a Mac" width="68%"> <img src="docs/screens/shelf-phone.png" alt="The shelf, on a phone" width="28%">

### Year

The year in books: the ring against your goal, pages read, average stars, and how far ahead of or behind pace you are (pages a book on a phone), a chart of books finished each month, and every book finished, with its stars and date. The goal itself is set in Settings.

<img src="docs/screens/year-desktop.png" alt="The year, on a Mac" width="68%"> <img src="docs/screens/year-phone.png" alt="The year, on a phone" width="28%">

### A book

Everything about one book: its cover (tap **Add cover** for a photo, or the camera on a phone), progress with **+1** to **+50** or an exact page, stars and the finish date, notes, and details such as title, author, genre and pages. **Stop reading** puts it back on your list; **Remove from shelf** deletes it after asking. **Back** returns to wherever you opened it from.

<img src="docs/screens/book-desktop.png" alt="A book being read, on a Mac" width="68%"> <img src="docs/screens/book-phone.png" alt="A book being read, on a phone" width="28%">

### Typing a book in

The full form, from **Type it in**: search Open Library by title, author or ISBN and pick a result to fill in the details and cover, or type them yourself. Choose **Want to Read**, **Currently Reading** or **Already Read** (which asks when you finished). The form stays open for the next book, and a note at the bottom opens the one just added.

<img src="docs/screens/add-desktop.png" alt="Typing a book in, with search results, on a Mac" width="68%"> <img src="docs/screens/add-phone.png" alt="Typing a book in, with search results, on a phone" width="28%">

### Settings

One list: the yearly goal (**−** and **+**), keeping a copy in a folder, linked devices, downloading or restoring a backup, and the look (System, Light or Dark). On a computer, **Look up** finds covers for books without one.

<img src="docs/screens/settings-desktop.png" alt="Settings, on a Mac" width="68%"> <img src="docs/screens/settings-phone.png" alt="Settings, on a phone" width="28%">

### Back up and restore

- **Keep a copy in a folder:** every book as a JSON file and every cover as an image, kept up to date as the library changes. Pick a folder synced by Google Drive, Proton Drive or similar and it's backed up off the device too.
- **Download a backup:** one zip of everything, or **Copy as text** where downloads aren't possible.
- **Find missing covers:** looks up a cover on Open Library for every book without one.
- **Import:** a Holebooks backup, zip or JSON. Books already on the shelf are updated, not added twice; **Replace** swaps the whole shelf for the file instead.

<img src="docs/screens/backup-desktop.png" alt="Back up and restore, on a Mac" width="68%"> <img src="docs/screens/backup-phone.png" alt="Back up and restore, on a phone" width="28%">

### Devices

One library across your phone and computer. On the device that has your books, **Show a code** gives a ten-character code; type it under **Join another device's library** on the other, then **Allow** it on the first. Every linked device can add and change books, and changes reach the others whenever they're both online. A device can be removed here too.

<img src="docs/screens/devices-desktop.png" alt="Devices, on a Mac" width="68%"> <img src="docs/screens/devices-phone.png" alt="Devices, on a phone" width="28%">

### Light and dark

Holebooks is plum on violet-white, or plum on near-black in the dark. It follows your system's light or dark mode, or keeps the one you pick in Settings.

<img src="docs/screens/reading-desktop-dark.png" alt="Reading in dark mode, on a Mac" width="68%"> <img src="docs/screens/reading-phone-dark.png" alt="Reading in dark mode, on a phone" width="28%">

The screenshots are taken with the sample library by `scripts/readme-screens.cjs`.

## Stack

- **SvelteKit** — UI and routing
- **sveltekit-adapter-bare** — packages the app for the Bare runtime
- **beedrive** — the library as files (`/books/<id>.json`, `/covers/<id>`) in a multi-writer, encrypted drive, linked between devices with blind-pairing
- **bare-native** — native window and WebView
- **bare-http1** — local HTTP server

## Development

```sh
npm install
npm run dev
```

Opens a browser dev server at `http://localhost:5173`.

## Tests

```sh
npm test                 # unit tests with coverage, storage on Bare, then Playwright
npm run test:device -- --platform android   # the storage tests inside an app on a phone
```

What each layer covers, and how known gaps are tracked, is in [docs/testing.md](docs/testing.md).

## Build

```sh
npm run make:android-arm64   # APK in out/holebooks-android-arm64 (needs the Android SDK, platform 36)
npm run make:darwin-arm64    # macOS app, zipped to out/holebooks-macos.zip (run on a Mac)
```

Both run the SvelteKit build first, then package `build/index.js` with `bare-build` (`scripts/build-android.sh`, `scripts/build-macos.sh`).

## Releases

Every merge to `main` that changes the app is a release (`.github/workflows/release.yml`). Changes to Markdown, `docs/` and screenshots alone don't release. Don't tag by hand.

The version comes from the [Conventional Commits](https://www.conventionalcommits.org/) since the last tag: `feat:` bumps minor, a breaking change (`feat!:` or `BREAKING CHANGE`) bumps minor while on 0.x and major after 1.0, anything else bumps patch. The first release takes the version in `package.json`. The release has the Android APK and the macOS app attached, with notes generated from the merged pull requests.

Pull requests build both apps (`.github/workflows/build.yml`) and run the type check and every test layer (`.github/workflows/integrate.yml`), so a break shows before merging.

### Signing the Android app

Builds are signed with a fixed, public debug key (`resources/debug.keystore`) for now, so each version installs over the last, and are marked as pre-releases. To sign with your own key, add three repository secrets (Settings › Secrets and variables › Actions):

```sh
keytool -genkeypair -keystore release.keystore -alias holebooks -keyalg RSA -keysize 4096 -validity 10000
base64 -w0 release.keystore   # the value of ANDROID_KEYSTORE (on macOS: base64 -i release.keystore)
```

- `ANDROID_KEYSTORE`: the keystore, base64-encoded
- `ANDROID_KEYSTORE_PASSWORD`: its password
- `ANDROID_KEY_ALIAS`: the alias (`holebooks` above)

Releases are then signed with it and no longer marked as pre-releases. Keep the keystore safe: Android only installs updates signed with the same key, so switching from the debug key means uninstalling once.

The macOS app is unsigned (ad-hoc signature), so Gatekeeper asks once on first launch.

## License

Apache-2.0
