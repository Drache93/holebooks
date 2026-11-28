#!/bin/sh
# Build the Android APK into out/holebooks-android-arm64. Run after npm install.
# Optional: VERSION (e.g. 0.2.1) sets the app version in the manifest, and any
# arguments are passed on to bare-build (the release passes --sign and its key).
set -e

if [ -n "$VERSION" ]; then
  # versionCode must grow with each release: 1.2.3 is 1002003.
  IFS=. read -r major minor patch <<EOV
$VERSION
EOV
  code=$((major * 1000000 + minor * 1000 + patch))
  sed -i.bak -E \
    -e "s/android:versionCode=\"[0-9]+\"/android:versionCode=\"$code\"/" \
    -e "s/android:versionName=\"[^\"]*\"/android:versionName=\"$VERSION\"/" \
    manifest.xml
  rm manifest.xml.bak
  echo "Android version $VERSION ($code)"
fi

npm run build

npx bare-build build/index.js \
  --host android-arm64 \
  --runtime bare-native/runtime \
  --name Holebooks \
  --identifier io.holebooks.app \
  --manifest manifest.xml \
  --resources resources/android \
  --out out/holebooks-android-arm64 \
  "$@"

ls -la out/holebooks-android-arm64/*.apk
