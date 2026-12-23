#!/usr/bin/env bash
set -euo pipefail
apk=android/app/build/outputs/apk/debug/app-debug.apk
test -s "$apk"
# Validate the exact OCR assets inside the compiled APK, not only dist/.
for asset in worker.min.js tesseract-core-lstm.wasm.js eng.traineddata.gz; do
  unzip -p "$apk" "assets/public/ocr-v6/$asset" | cmp - "dist/ocr-v6/$asset"
done
unzip -l "$apk" | grep -F 'assets/public/ocr-engine-probe.html'
sdk="${ANDROID_HOME:-${ANDROID_SDK_ROOT}}"
test -e /dev/kvm || { echo 'Android hardware virtualization unavailable'; exit 1; }
sudo chmod a+rw /dev/kvm
image='system-images;android-35;google_apis;x86_64'
sdkmanager --install "$image"
echo no | avdmanager create avd --force --name workset_ocr --package "$image"
"$sdk/emulator/emulator" -avd workset_ocr -no-window -no-audio -no-boot-anim -no-snapshot -gpu swiftshader_indirect -memory 3072 > "${RUNNER_TEMP:-/tmp}/workset-ocr-emulator.log" 2>&1 &
emulator_pid=$!
cleanup(){ adb emu kill >/dev/null 2>&1 || true; kill "$emulator_pid" >/dev/null 2>&1 || true; }
trap cleanup EXIT
timeout 240 adb wait-for-device
for attempt in $(seq 1 120); do
  if [ "$(adb shell getprop sys.boot_completed | tr -d '\r')" = 1 ]; then break; fi
  if [ "$attempt" = 120 ]; then echo 'Emulator boot timed out'; exit 1; fi
  sleep 2
done
adb shell input keyevent 82 || true
adb install -r "$apk"
# The installed app must not require internet for its packaged OCR assets.
adb shell cmd connectivity airplane-mode enable
adb shell svc wifi disable
adb shell svc data disable
[ "$(adb shell settings get global airplane_mode_on | tr -d '\r')" = 1 ]
adb shell am start -n com.workset.mobile/.MainActivity
pid=''
for attempt in $(seq 1 60); do
  pid="$(adb shell pidof com.workset.mobile | tr -d '\r' | awk '{print $1}' || true)"
  [ -n "$pid" ] && break
  sleep 1
done
test -n "$pid"
adb forward tcp:9222 "localabstract:webview_devtools_remote_$pid"
node scripts/verify-android-ocr-probe.mjs
