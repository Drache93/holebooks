#!/bin/sh
# Compile the app's own native addons (packages/*-android) into each one's
# prebuilds/, for arm64 and x64 (the emulator). They aren't on npm, so CI
# builds them before `npm ci`. Needs the Android SDK and NDK. After ekho's.
set -e

command -v bare-make > /dev/null || npm install --global bare-make

for package in packages/*-android/; do
  (
    cd "$package"
    echo "Building $package"
    npm install --no-audit --no-fund
    for arch in arm64 x64; do
      bare-make generate --build "build/$arch" --platform android --arch "$arch" -D ANDROID_PLATFORM=android-33 -D ANDROID_STL=c++_shared
      bare-make build --build "build/$arch"
      bare-make install --build "build/$arch"
    done
    find prebuilds -type f
  )
done
