#!/usr/bin/env bash
set -euo pipefail
# Configure the Capacitor-generated iOS target. Safe to run repeatedly on macOS.
PLIST="${1:-ios/App/App/Info.plist}"
if [[ ! -f "$PLIST" ]]; then
  echo "iOS Info.plist not found: $PLIST" >&2
  exit 1
fi
PB=/usr/libexec/PlistBuddy
upsert_string() {
  local key="$1" value="$2"
  if "$PB" -c "Print :$key" "$PLIST" >/dev/null 2>&1; then
    "$PB" -c "Set :$key $value" "$PLIST"
  else
    "$PB" -c "Add :$key string $value" "$PLIST"
  fi
}
upsert_string CFBundleDisplayName "WorkSet"
if [[ -n "${WORKSET_IOS_APP_VERSION:-}" ]]; then
  upsert_string CFBundleShortVersionString "$WORKSET_IOS_APP_VERSION"
fi
if [[ -n "${WORKSET_IOS_BUILD_NUMBER:-}" ]]; then
  upsert_string CFBundleVersion "$WORKSET_IOS_BUILD_NUMBER"
fi
upsert_string NSLocationWhenInUseUsageDescription "WorkSet uses your location when you check GPS or record a walk, run or ride."
upsert_string NSLocationAlwaysAndWhenInUseUsageDescription "WorkSet records your route while the screen is locked during an active workout. Recording stops when the workout ends."
upsert_string NSMotionUsageDescription "WorkSet uses motion data to estimate steps during an active walk or run."
upsert_string NSCameraUsageDescription "WorkSet uses the camera when you choose to scan a food barcode or an invitation QR code."
if ! "$PB" -c 'Print :UIBackgroundModes' "$PLIST" >/dev/null 2>&1; then
  "$PB" -c 'Add :UIBackgroundModes array' "$PLIST"
fi
if ! "$PB" -c 'Print :UIBackgroundModes' "$PLIST" | grep -q 'location'; then
  "$PB" -c 'Add :UIBackgroundModes:0 string location' "$PLIST"
fi
# Never request location at launch. Request location when the user chooses
# Check GPS or explicitly starts an outdoor activity.
echo "Configured WorkSet iOS location, motion and camera descriptions."

# Reapply official branding after every generated Capacitor wrapper.
node scripts/prepare-ios-icon.mjs
ruby scripts/install-ios-privacy.rb
