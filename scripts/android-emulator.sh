#!/bin/sh
# Starts a headless Android emulator (API 34, x86_64) and waits for it to boot.
# Needs ANDROID_HOME and, to be fast enough, /dev/kvm (GitHub's Linux runners
# have it).
set -e

sdk="$ANDROID_HOME"
# avdmanager and the emulator don't agree on a default place for AVDs.
export ANDROID_AVD_HOME="$HOME/.android/avd"
mkdir -p "$ANDROID_AVD_HOME"
image="system-images;android-34;google_apis;x86_64"
yes | "$sdk/cmdline-tools/latest/bin/sdkmanager" "platform-tools" "emulator" "$image" > /dev/null
export PATH="$sdk/platform-tools:$sdk/emulator:$PATH"

echo no | "$sdk/cmdline-tools/latest/bin/avdmanager" create avd --force -n smoke -k "$image" -d pixel_6

nohup emulator -avd smoke -no-window -no-audio -no-boot-anim -no-snapshot -gpu swiftshader_indirect \
  -accel on > out/emulator.txt 2>&1 &

# Polls rather than adb wait-for-device, which waits forever if the emulator
# never starts.
i=0
until [ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = 1 ]; do
  i=$((i + 1))
  if [ $i -gt 300 ]; then
    echo "The emulator didn't boot in 10 minutes"
    tail -80 out/emulator.txt
    exit 1
  fi
  sleep 2
done
adb shell input keyevent 82
echo "Emulator booted"
