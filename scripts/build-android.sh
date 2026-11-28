#!/bin/sh
# Build the Android APK into out/holebooks-android-arm64. Run after npm install.
# The app version comes from package.json: bare-build writes it into the
# manifest, with versionCode 1.2.3 as 1002003. Any arguments are passed on to
# bare-build (the release passes --sign and its key).
set -e

npm run build

npx bare-build build/index.js \
  --host android-arm64 \
  --runtime bare-native/runtime \
  --name Holebooks \
  --identifier io.holebooks.app \
  --android-manifest manifest.xml \
  --resources resources/android \
  --minimum-version 33 \
  --target-version 36 \
  --out out/holebooks-android-arm64 \
  "$@"

ls -la out/holebooks-android-arm64/*.apk
