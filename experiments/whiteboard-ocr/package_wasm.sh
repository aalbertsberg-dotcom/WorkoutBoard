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
cp "$tmp/package/LICENSE" "$out/ort-LICENSE.txt"
cp wasm-probe.html "$out/index.html"
cp wasm-probe.mjs "$out/wasm-probe.mjs"
python - "$out" <<'PY'
import hashlib,json,sys
from pathlib import Path
root=Path(sys.argv[1])
# Exclude tensor oracles and harness from proposed runtime asset total.
names=["det.onnx","rec.onnx","dictionary.json","ort.wasm.min.mjs","ort-wasm-simd-threaded.mjs","ort-wasm-simd-threaded.wasm","ort-LICENSE.txt"]
report={name:{"bytes":(root/name).stat().st_size,"sha256":hashlib.sha256((root/name).read_bytes()).hexdigest()} for name in names}
print(json.dumps({"runtime_asset_bytes":sum(v["bytes"] for v in report.values()),"assets":report},indent=2))
(root/"asset-report.json").write_text(json.dumps(report,indent=2))
PY
