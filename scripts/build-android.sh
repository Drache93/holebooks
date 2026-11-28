#!/bin/sh
# Build the Android APK into out/holebooks-android-<arch>. Run after npm install.
# HOST picks the architecture: android-arm64 (phones, the default) or
# android-x64 (the emulator CI launches it in).
# The app version comes from package.json: bare-build writes it into the
# manifest, with versionCode 1.2.3 as 1002003. Any arguments are passed on to
# bare-build (the release passes --sign and its key).
set -e

host=${HOST:-android-arm64}

npm run build

npx bare-build build/index.js \
  --host $host \
  --runtime bare-native/runtime \
  --name Holebooks \
  --identifier io.holebooks.app \
  --android-manifest manifest.xml \
  --resources resources/android \
  --minimum-version 33 \
  --target-version 36 \
  --out out/holebooks-$host \
  "$@"

ls -la out/holebooks-$host/*.apk
