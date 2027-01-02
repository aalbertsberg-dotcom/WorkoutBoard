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
# avdmanager and emulator must agree on both the AVD locator and data
# directory. Older SDK tools and hosted runner defaults can otherwise
# resolve different homes. Keep this disposable device isolated from HOME.
avd_root="$(mktemp -d "${RUNNER_TEMP:-/tmp}/workset-ocr-avd.XXXXXX")"
export ANDROID_USER_HOME="$avd_root"
export ANDROID_EMULATOR_HOME="$avd_root"
export ANDROID_AVD_HOME="$avd_root/avd"
unset ANDROID_SDK_HOME
mkdir -p "$ANDROID_AVD_HOME"
avd_name=workset_ocr
avd_path="$ANDROID_AVD_HOME/$avd_name.avd"
echo "Creating AVD $avd_name at $avd_path"
"$avdmanager" create avd --force --name "$avd_name" --package "$image" --path "$avd_path" <<< 'no'
# Confirm the real generated config and name registration. Do not wait for
# adb when the virtual device was never created or is not discoverable.
if [ ! -s "$ANDROID_AVD_HOME/$avd_name.ini" ] || [ ! -s "$avd_path/config.ini" ]; then
  echo 'AVD creation did not produce the expected locator and configuration'
  find "$avd_root" -maxdepth 4 -type f -name '*.ini' -print
  "$avdmanager" list avd
  exit 1
fi
echo 'Generated AVD locator:'
cat "$ANDROID_AVD_HOME/$avd_name.ini"
available="$("$sdk/emulator/emulator" -list-avds)"
printf 'Emulator sees AVDs:\n%s\n' "$available"
grep -Fxq "$avd_name" <<< "$available" || { echo 'Created AVD is not visible to emulator'; exit 1; }
log="${RUNNER_TEMP:-/tmp}/workset-ocr-emulator.log"
# Pin the transport so readiness and installation target this instance only.
export ANDROID_SERIAL=emulator-5554
"$sdk/emulator/emulator" -avd "$avd_name" -port 5554 -no-window -no-audio -no-boot-anim -no-snapshot -gpu swiftshader_indirect -memory 3072 > "$log" 2>&1 &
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
adb start-server
deadline=$((SECONDS + 480))
while :; do
  kill -0 "$emulator_pid" 2>/dev/null || { echo 'Emulator exited before Android boot completed'; exit 1; }
  if [ "$(timeout 5 adb get-state 2>/dev/null || true)" = device ] &&
     [ "$(timeout 5 adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r' || true)" = 1 ]; then
    echo 'Android emulator boot completed'
    break
  fi
  if [ "$SECONDS" -ge "$deadline" ]; then echo 'Emulator boot timed out'; exit 1; fi
  sleep 2
done
adb shell dumpsys webviewupdate
adb shell input keyevent 82 || true
adb install -r "$apk"
# The installed app must not require internet for its packaged OCR assets.
adb shell cmd connectivity airplane-mode enable
adb shell svc wifi disable
adb shell svc data disable
[ "$(adb shell settings get global airplane_mode_on | tr -d '\r')" = 1 ]
launch_probe(){
  adb shell am start -W -n com.workset.mobile/.MainActivity
  local pid=''
  for attempt in $(seq 1 60); do
    pid="$(adb shell pidof com.workset.mobile | tr -d '\r' | awk '{print $1}' || true)"
    [ -n "$pid" ] && break
    sleep 1
  done
  test -n "$pid"
  adb forward tcp:9222 "localabstract:webview_devtools_remote_$pid"
}
launch_probe
# Explicit experiment-only path. Normal native CI continues unchanged below.
if [ "${WORKSET_ISOLATED_ONNX_PROBE:-false}" = true ]; then
  policy="${WORKSET_ANDROID_ONNX_POLICY:-staged-per-scan}"
  probe=onnx-probe
  if [ "$policy" = worker-native-adapter ]; then probe=adapter-probe; fi
  test -s "dist/$probe/index.html"
  case "$policy" in
    staged-per-scan) report=results-wasm-android.json ;;
    worker-region-images) report=results-wasm-android-images.json ;;
    worker-region-prototype) report=results-wasm-android-prototype.json ;;
    worker-native-adapter) report=results-wasm-android-adapter.json ;;
    *) echo "Unsupported Android OCR validation policy: $policy"; exit 1 ;;
  esac
  node experiments/whiteboard-ocr/run_wasm_cdp.mjs "https://localhost/$probe/index.html" "experiments/whiteboard-ocr/$report" android 0 "$policy"
  exit 0
fi
node scripts/verify-android-ocr-probe.mjs
node scripts/verify-android-ocr-probe.mjs seed
adb shell am force-stop com.workset.mobile
launch_probe
node scripts/verify-android-ocr-probe.mjs switch
adb shell am force-stop com.workset.mobile
launch_probe
node scripts/verify-android-ocr-probe.mjs verify
