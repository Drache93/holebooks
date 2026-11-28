#!/bin/sh
# Opens the built desktop app and fails unless its window is shown: an error
# while the window is set up leaves a Dock icon and no window, with the server
# still running (v0.9.1 on macOS). Prints the app's output.
#
#   sh scripts/desktop-smoke.sh out/holebooks-darwin-arm64/Holebooks.app
set -u

app=$1
wait=${WAIT:-60}
bin=$(find "$app/Contents/MacOS" -type f -perm -u+x | head -1)
mkdir -p out
log=out/desktop.txt

HOLEBOOKS_DIR=$(mktemp -d) "$bin" > "$log" 2>&1 &
pid=$!

shown=no
i=0
while [ $i -lt "$wait" ]; do
  if grep -q 'window shown' "$log"; then shown=yes; break; fi
  if grep -q 'uncaught:' "$log"; then break; fi
  if ! kill -0 $pid 2> /dev/null; then break; fi
  sleep 1
  i=$((i + 1))
done
# Let the page load and anything late fail too.
[ $shown = yes ] && sleep 5
kill $pid 2> /dev/null
wait $pid 2> /dev/null

cat "$log"
if grep -q 'uncaught:' "$log"; then
  echo "FAIL: the app threw while starting"
  exit 1
fi
if [ $shown != yes ]; then
  echo "FAIL: no window after ${wait}s"
  exit 1
fi
echo "OK: the window opened"
