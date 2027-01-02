#!/usr/bin/env bash
set -euo pipefail
out="${1:?output directory}"
# Pin the WASM-only runtime; npm downloads public package, not user photos.
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
npm pack onnxruntime-web@1.22.0 --ignore-scripts --pack-destination "$tmp"
tar -xzf "$tmp"/onnxruntime-web-1.22.0.tgz -C "$tmp"
for name in ort.wasm.min.mjs ort-wasm-simd-threaded.mjs ort-wasm-simd-threaded.wasm; do
  test -s "$tmp/package/dist/$name"
  cp "$tmp/package/dist/$name" "$out/$name"
done
# The 1.22.0 npm tarball does not include the root LICENSE. Retrieve
# the matching upstream release's legal files during explicit online setup,
# never during inference. Missing notices still fail packaging.
release='https://raw.githubusercontent.com/microsoft/onnxruntime/v1.22.0'
curl --fail --silent --show-error --location --retry 3 --max-time 90 "$release/LICENSE" --output "$out/ort-LICENSE.txt"
curl --fail --silent --show-error --location --retry 3 --max-time 90 "$release/ThirdPartyNotices.txt" --output "$out/ort-ThirdPartyNotices.txt"
grep -q 'MIT License' "$out/ort-LICENSE.txt"
grep -q 'Copyright (c) Microsoft Corporation' "$out/ort-LICENSE.txt"
grep -q 'THIRD PARTY SOFTWARE NOTICES AND INFORMATION' "$out/ort-ThirdPartyNotices.txt"
cp wasm-probe.html "$out/index.html"
cp wasm-probe.mjs "$out/wasm-probe.mjs"
cp wasm-stage-worker.mjs "$out/wasm-stage-worker.mjs"
cp region-pixels.mjs region-rectification.mjs region-review.mjs region-annotations.mjs region-image-worker.mjs region-image-probe.mjs region-scan-service.mjs region-review-state.mjs region-prototype-ui.mjs region-prototype.html "$out/"
python - "$out" <<'PY'
import hashlib,json,sys
from pathlib import Path
root=Path(sys.argv[1])
# Exclude tensor oracles and harness from proposed runtime asset total.
names=["det.onnx","rec.onnx","dictionary.json","ort.wasm.min.mjs","ort-wasm-simd-threaded.mjs","ort-wasm-simd-threaded.wasm","ort-LICENSE.txt","ort-ThirdPartyNotices.txt"]
report={name:{"bytes":(root/name).stat().st_size,"sha256":hashlib.sha256((root/name).read_bytes()).hexdigest()} for name in names}
print(json.dumps({"runtime_asset_bytes":sum(v["bytes"] for v in report.values()),"assets":report},indent=2))
(root/"asset-report.json").write_text(json.dumps(report,indent=2))
PY
