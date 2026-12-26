#!/usr/bin/env bash
set -euo pipefail
apk="${1:?APK path required}"
mode="${2:?debug or release required}"
test -s "$apk"
case "$mode" in debug|release) ;; *) echo 'Invalid OCR asset validation mode'; exit 1;; esac
# Verify the original compressed language bytes survived Android packaging.
model='node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz'
cmp "$model" dist/ocr-v6/eng-model.bin
gzip -t dist/ocr-v6/eng-model.bin
for asset in worker.min.js tesseract-core-lstm.wasm.js eng-model.bin; do
  echo "Verifying packaged OCR asset: $asset"
  unzip -p "$apk" "assets/public/ocr-v6/$asset" | cmp - "dist/ocr-v6/$asset"
done
entries="$(unzip -Z1 "$apk")"
if [ "$mode" = release ] && grep -q '^assets/public/onnx-probe/' <<< "$entries"; then
  echo 'Refusing to publish APK containing isolated ONNX experiment assets'
  exit 1
fi
if [ "$mode" = debug ]; then
  grep -Fxq 'assets/public/ocr-engine-probe.html' <<< "$entries"
elif grep -Fxq 'assets/public/ocr-engine-probe.html' <<< "$entries"; then
  echo 'Refusing to publish a release APK containing the debug-only OCR probe'
  exit 1
fi
echo "Packaged OCR assets verified ($mode)."
