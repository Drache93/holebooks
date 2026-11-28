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

# The emulator may still be starting its own apps (TalkBack among them) when
# the check runs, and a back press sent then can be lost before it reaches the
# app: seen in CI as no "back:" in the app's log at all. Wait for the boot to
# finish, and keep TalkBack, which takes key presses, off.
until [ "$(adb shell getprop sys.boot_completed | tr -d '\r')" = 1 ]; do sleep 1; done
echo "accessibility services: $(adb shell settings get secure enabled_accessibility_services | tr -d '\r')"
adb shell settings put secure enabled_accessibility_services null
adb shell settings put secure accessibility_enabled 0
adb shell am force-stop com.google.android.marvin.talkback > /dev/null 2>&1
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
adb exec-out screencap -p > out/android.png

# Back on the first page closes the app. Bare has to shut down cleanly: a
# crash here is what an edge swipe did in v0.4.
closed=skip

# The window with the focus, as dumpsys window shows it.
focus() {
  adb shell dumpsys window | grep -m1 mCurrentFocus | tr -d '\r'
}

# A back press goes to whatever has the focus. On a slow emulator that is
# sometimes another app's "isn't responding" dialog (the launcher, seen in CI),
# so the press never reaches the app. Close such an app, which takes its dialog
# with it, and bring ours back to the front, until ours has the focus.
if [ -n "$pid" ]; then
  i=0
  while [ $i -lt 30 ]; do
    now=$(focus)
    case "$now" in
      *"$app"*) break ;;
      *"Not Responding: "*)
        stuck=$(echo "$now" | sed -E 's/.*Not Responding: ([^ }]+).*/\1/')
        echo "--- $stuck isn't responding; closing it"
        adb shell am force-stop "$stuck"
        adb shell am start -n "$app/to.holepunch.bare.Activity" > /dev/null
        ;;
      *)
        adb shell am start -n "$app/to.holepunch.bare.Activity" > /dev/null
        ;;
    esac
    sleep 1
    i=$((i + 1))
  done
  echo "focus before back: $(focus)"
fi

if [ -n "$pid" ]; then
  # What has the focus, and whether the app registered for back, when it's
  # pressed: for when the press goes astray.
  echo "--- before back"
  adb shell dumpsys window | grep -E "mCurrentFocus|mFocusedApp" | head -4
  adb logcat -d | grep -E "CoreBackPreview.*holebooks" | tail -4
  adb shell input keyevent KEYCODE_BACK
  closed=no
  i=0
  while [ $i -lt 20 ]; do
    if [ -z "$(adb shell pidof $app | tr -d '\r')" ]; then closed=yes; break; fi
    # The app logs every back press it gets. None after 5 seconds means the
    # press never reached it, so press again; that's the emulator, not the app.
    if [ $i -eq 5 ] && ! adb logcat -d --pid="$pid" | grep -q 'back:'; then
      echo "--- the app didn't get the back press; pressing again"
      adb shell input keyevent KEYCODE_BACK
    fi
    sleep 1
    i=$((i + 1))
  done
fi

echo "--- after back"
adb shell dumpsys activity activities | grep -iE "holebooks|mResumed|finishing" | head -20
adb shell dumpsys activity processes | grep -i holebooks | head -5
adb logcat -d > out/logcat.txt
adb logcat -d -b crash > out/logcat-crash.txt

echo "--- crash buffer"
cat out/logcat-crash.txt
echo "--- the app's own log"
if [ -n "$pid" ]; then adb logcat -d --pid="$pid" | grep -vE "chromium|cr_" | tail -80; fi
echo "--- app log"
grep -iE "holebooks|back:|closing|closed|bare|AndroidRuntime|linker|dlopen|DEBUG|chromium|Uncaught|Error" out/logcat.txt | tail -150

if [ -z "$pid" ]; then
  echo "FAIL: the app is not running"
  exit 1
fi
if grep -q "$app" out/logcat-crash.txt || grep -q "ANR in $app" out/logcat.txt; then
  echo "FAIL: the app crashed or stopped responding when back closed it"
  exit 1
fi
if [ "$closed" = no ]; then
  echo "FAIL: back on the first page didn't close the app"
  exit 1
fi
if [ "$ready" != yes ]; then
  echo "WARN: no 'holebooks ready' in the log after ${wait}s (console output may not reach logcat)"
fi
echo "OK: the app started (pid $pid), stayed up, and back closed it cleanly"
