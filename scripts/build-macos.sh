#!/bin/sh
# Build the macOS app (Apple Silicon) and zip it to out/holebooks-macos.zip.
# Run on a Mac, after npm install. The app version comes from package.json.
# Unsigned builds get an ad-hoc signature, so they run, with Gatekeeper asking once.
set -e

out=out/holebooks-darwin-arm64
rm -rf "$out"

npm run build

npx bare-build build/index.js \
  --host darwin-arm64 \
  --runtime bare-native/runtime \
  --name Holebooks \
  --icon holebooks.png \
  --defer bare-navigation-android \
  --out "$out"

app=$(find "$out" -maxdepth 2 -name '*.app' | head -1)
echo "Built $app"
plutil -p "$app/Contents/Info.plist" | grep -E 'Identifier|ShortVersion'
ditto -c -k --keepParent "$app" out/holebooks-macos.zip
ls -la out/holebooks-macos.zip
