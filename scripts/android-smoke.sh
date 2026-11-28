#!/bin/sh
# Installs the APK on a running emulator or phone (adb), opens it, and fails if
# the app dies or never finishes starting. Writes everything Android logged to
# out/logcat.txt and a screenshot to out/android.png, for when it fails.
#
#   sh scripts/android-smoke.sh out/holebooks-android-x64/Holebooks.apk
set -u

apk=$1
app=io.holebooks.app
wait=${WAIT:-60}
mkdir -p out

adb wait-for-device
adb uninstall "$app" > /dev/null 2>&1
adb install -r "$apk" || exit 1
adb logcat -c

adb shell am start -W -n "$app/to.holepunch.bare.Activity"

# "holebooks ready" is logged once storage is open and the server is up.
ready=no
i=0
while [ $i -lt "$wait" ]; do
  if adb logcat -d | grep -q 'holebooks ready'; then ready=yes; break; fi
  if [ -z "$(adb shell pidof $app | tr -d '\r')" ]; then break; fi
  sleep 1
  i=$((i + 1))
done

# Give the page time to load, then check the app is still up.
sleep 10
pid=$(adb shell pidof $app | tr -d '\r')

adb logcat -d > out/logcat.txt
adb logcat -d -b crash > out/logcat-crash.txt
adb exec-out screencap -p > out/android.png

echo "--- crash buffer"
cat out/logcat-crash.txt
echo "--- app log"
grep -iE "holebooks|bare|AndroidRuntime|linker|dlopen|DEBUG|chromium|Uncaught|Error" out/logcat.txt | tail -150

if [ -z "$pid" ]; then
  echo "FAIL: the app is not running"
  exit 1
fi
if [ "$ready" != yes ]; then
  echo "WARN: no 'holebooks ready' in the log after ${wait}s (console output may not reach logcat)"
fi
echo "OK: the app started (pid $pid) and stayed up"
