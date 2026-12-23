#!/usr/bin/env bash
set -euo pipefail
apk=android/app/build/outputs/apk/debug/app-debug.apk
test -s "$apk"
bash scripts/verify-android-ocr-assets.sh "$apk" debug
# Hosted runners can have Android SDK/Gradle configured without putting
# command-line tools on PATH. Use the actual SDK installation explicitly.
sdk="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-/usr/local/lib/android/sdk}}"
test -d "$sdk" || { echo "Android SDK directory unavailable: $sdk"; exit 1; }
export ANDROID_HOME="$sdk" ANDROID_SDK_ROOT="$sdk"
cli=''
for candidate in "$sdk/cmdline-tools/latest/bin" "$sdk/tools/bin"; do
  if [ -x "$candidate/sdkmanager" ] && [ -x "$candidate/avdmanager" ]; then cli="$candidate"; break; fi
done
if [ -z "$cli" ]; then
  while IFS= read -r candidate; do
    if [ -x "$candidate/sdkmanager" ] && [ -x "$candidate/avdmanager" ]; then cli="$candidate"; break; fi
  done < <(find "$sdk/cmdline-tools" -mindepth 2 -maxdepth 2 -type d -name bin 2>/dev/null | sort -Vr)
fi
if [ -z "$cli" ]; then
  candidate="$(command -v sdkmanager || true)"
  if [ -n "$candidate" ]; then
    candidate="$(dirname "$(readlink -f "$candidate")")"
    if [ -x "$candidate/sdkmanager" ] && [ -x "$candidate/avdmanager" ]; then cli="$candidate"; fi
  fi
fi
test -n "$cli" || { echo "Android command-line tools unavailable in $sdk or PATH"; exit 1; }
sdkmanager="$cli/sdkmanager"
avdmanager="$cli/avdmanager"
export PATH="$cli:$sdk/platform-tools:$sdk/emulator:$PATH"
echo "Android SDK: $sdk; command-line tools: $cli"
"$sdkmanager" --sdk_root="$sdk" --version
test -e /dev/kvm || { echo 'Android hardware virtualization unavailable'; exit 1; }
sudo chmod a+rw /dev/kvm
image='system-images;android-35;google_apis;x86_64'
# sdkmanager may close stdin as soon as licensing is complete. Ignore only
# the expected SIGPIPE from yes, never sdkmanager's own exit status.
(set +o pipefail; yes | "$sdkmanager" --sdk_root="$sdk" --licenses)
"$sdkmanager" --sdk_root="$sdk" --install platform-tools emulator "$image"
test -x "$sdk/platform-tools/adb"
test -x "$sdk/emulator/emulator"
"$sdk/platform-tools/adb" version
# Report unresolved ELF dependencies before starting the device. The
# emulator adds its bundled library paths at launch; do not treat those
# private libraries as missing host packages.
ldd "$sdk/emulator/qemu/linux-x86_64/qemu-system-x86_64" | grep 'not found' || true
"$sdk/emulator/emulator" -version
"$sdk/emulator/emulator" -accel-check
printf 'no\n' | "$avdmanager" create avd --force --name workset_ocr --package "$image"
log="${RUNNER_TEMP:-/tmp}/workset-ocr-emulator.log"
"$sdk/emulator/emulator" -avd workset_ocr -no-window -no-audio -no-boot-anim -no-snapshot -gpu swiftshader_indirect -memory 3072 > "$log" 2>&1 &
emulator_pid=$!
cleanup(){
  status=$?
  if [ "$status" -ne 0 ]; then
    echo "Android OCR validation failed (exit $status); emulator diagnostics:"
    tail -n 80 "$log" || true
    adb devices -l || true
  fi
  adb emu kill >/dev/null 2>&1 || true
  kill "$emulator_pid" >/dev/null 2>&1 || true
}
trap cleanup EXIT
timeout 240 adb wait-for-device
for attempt in $(seq 1 120); do
  if [ "$(adb shell getprop sys.boot_completed | tr -d '\r' || true)" = 1 ]; then break; fi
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
