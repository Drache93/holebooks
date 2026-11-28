# Holebooks

A personal reading tracker. Track what you're reading, what you've read, and what you want to read next — with book cover art, progress tracking, and star ratings.

![Holebooks running on macOS and Android](demo.png)

Built with [SvelteKit](https://svelte.dev/docs/kit) on the [Bare](https://github.com/holepunchto/bare) runtime, packaged as a native desktop and Android app via [`sveltekit-adapter-bare`](https://github.com/holepunchto/sveltekit-adapter-bare).

## Features

- Search and add books via Open Library
- Track reading status: Want to Read, Reading, Read
- Progress tracking with page counts
- Star ratings and read dates
- Book cover art kept on the device
- One library across your phone and computer: link them with a code, and every device can add and change books
- Back up and restore: export the whole library (with covers) as one JSON file, and import it on another install. Books already on the shelf are updated, not duplicated
- Works on macOS and Android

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
