# Priority 2 isolated PaddleOCR board prototype
WorkSet v2.16.39 / PR #180. Not imported by the application, Vite, service worker or Capacitor build. No model weights, private photos or transcripts committed. Production remains v2.16.38.

## Evidence and scope
Six real photos, 41 manually selected lines, 603 characters, 141 words and 54 numeric tokens. PaddleOCR reduced CER from 48.09% to 16.09%, WER 89.36% to 60.99%, numeric edit rate 83.33% to 29.63%. TrOCR CER 88.23%, WER 119.86%, numeric 83.33%; not selected. Times from different computers are not controlled comparisons. Labels are provisional except user-confirmed content. IMG_1819.webp is a real-image sample, not verified original 178917.jpg (missing).
The uploaded evaluation archive contains the exact recognition weights (SHA256 verified). Its Windows environment cannot run on the current Linux worker; no actual full-photo recognition results available yet. Model conversion to ONNX and WebView/WASM validation are separate gates.

## Prototype
Explicit model setup downloads public pinned assets only (recognizer 7.77 MB, detector 4.69 MB, not total runtime size). Both official model cards declare Apache-2.0. Separate Python experiment; dependency versions pinned to match user's benchmark at top level. No new application dependencies or network inference.
Run one detector per image/region and compare identical boxes using axis-aligned crops and perspective-rectified line crops. Score all four variants independently against the same target transcript. No golden line coordinates used by detector or recognizer. Manual-region variants are diagnostic ceilings, NOT automatic board cropping. No semantic correction, number guessing, or automatic selection based on reference.
Full-photo scores penalize unrelated board text; do not equate them to manually cropped line scores. Multi-column reading order remains a limitation. Empty OCR and extra detected text count as errors. Preserve each detected quadrilateral, confidence and raw recognized string.

## Local private evaluation (existing Windows environment)
Copy this experiment directory into the existing evaluation folder or use its absolute path. Existing Paddle environment and manifest stay in place. While online:
```powershell
Set-Location "$HOME\Documents\WorkSet-OCR-Evaluation"
$Python = "$PWD\.venv-paddle\Scripts\python.exe"
$Experiment = "C:\path\to\WorkoutBoard\experiments\whiteboard-ocr"
& $Python "$Experiment\prepare_models.py" --models "$PWD\Models"
```
Disconnect network before inference:
```powershell
& $Python "$Experiment\board_benchmark.py" --models "$PWD\Models" --manifest "$PWD\manifest.json" --out "$PWD\results-paddle-board.json"
```
Keep report private. Only share result JSON if desired; no photos or model weights needed. No production/device testing required for this experiment.

## Gates before integration
1. Actual independent synthetic model/detection smoke with network disabled. Same-corpus full-photo/region CER, WER, numeric rate and missing/extra lines; then a separately labeled held-out image set. Do not enable crop/rectification based on geometry alone.
2. Convert pinned recognition and detection models to ONNX (Paddle2ONNX), verify preprocessing/CTC dictionary and numeric/text parity against native Paddle. Validate local-only single-thread WASM in real browser and installed Android WebView, package size, memory and latency. No external runtime requests, maintain current Tesseract fallback, cancellation/retry and mandatory review.
3. Integrate only after measured accuracy and platform validation justify it; don't silently change numbers, overwrite manual edits, or bypass review. No automatic full-board crop has been enabled. Existing timers, schema, deletion and release safeguards remain unchanged. Priorities 3–5 queued.

Sources: https://huggingface.co/PaddlePaddle/en_PP-OCRv5_mobile_rec/tree/267c36e24c331595590fe7bd72bde2436fd286f2 ; https://huggingface.co/PaddlePaddle/PP-OCRv5_mobile_det/tree/0d63e78e2b680928f6b1747d76a08db6e645efb7 ; https://www.paddleocr.ai/v3.0.0/en/version3.x/module_usage/text_detection.html ; https://github.com/PaddlePaddle/Paddle2ONNX/blob/develop/README_en.md ; https://onnxruntime.ai/docs/tutorials/web/env-flags-and-session-options.html

## CI follow-up (0d75f54)
All six application workflows passed. Isolated experiment 51843830599 installed dependencies, verified both pinned models, and passed all four geometry/scoring tests inside a network namespace. Actual model initialization failed because sudo retained /root as HOME after dropping privileges; PaddleX could not create /root/.paddlex/temp. Follow-up sets an explicit runner-owned temporary HOME and XDG_CACHE_HOME after dropping privileges, retaining OS network isolation. Adds exact byte counts for the downloaded model assets and native process peak RSS reporting. These measurements are not ONNX/WebView bundle or memory measurements. Real private corpus full-photo and region metrics have not been measured in CI (only the independent synthetic image is present); run private benchmark locally. Do not compare manual-line Tesseract to full-photo PaddleOCR as if they were matched evaluations. No engine/crop/rectification changes approved for runtime.

## Second offline probe (7f80bc6)
Runner-owned HOME fixed initialization. Actual isolated inference completed, but all four synthetic variants returned 100% CER/WER/numeric edit rate. No correct synthetic transcript, no accuracy pass. Exact assets: 12,465,252 weight bytes; 12,930,934 total Paddle asset bytes. Peak Python RSS 593,051,648 bytes (~565.6 MiB); init 1.519s. These are NOT browser/WebView or ONNX measurements. Follow-up makes detector resizing (960/max) and CPU threads (1) explicit, preserves model DB thresholds, adds independent recognition-only control and logs synthetic box counts/raw readings, retains synthetic-only report even on failure. Exact previous full-board assertions unchanged. Private corpus remains local.

## ONNX/WebAssembly gate (approved direction)
Private 6-photo / 24-result benchmark: full-photo axis 65.36% CER / 99.29% WER / 105.56% numeric, rectified 64.11/92.20/105.56. Human region axis 14.58/54.61/29.63, rectified 12.07/51.77/31.48. Matched Tesseract full 118.03/187.94/85.19, region 57.21/100.71/88.89. Full-photo numeric errors are worse; select human region plus standard recognition, not automatic crop or default rectification. Private labels provisional. No raw user content committed.
First conversion gate uses exact pinned PIR assets and Paddle2ONNX 2.1.0 / ONNX CPU parity; two bounded detector input shapes and three synthetic printed recognition line tensors. Require finite matching output shapes, all elements within atol=0.003 / rtol=0.003, exact CTC text against native and known printed reference. The tensor fixtures isolate runtime from image preprocessing and DB polygon implementation; they are NOT proof of full browser crop accuracy. Export and native parity run in OS network namespace. Then package only ORT Web 1.22.0 WASM-only JS/glue/binary, both ONNX models, dictionary and license; log exact bytes and hashes excluding test tensors/harness. No changes to application package.json or dependency lock.
Chromium runs with loopback-only OS network namespace; installed debug WorkSet wrapper runs airplane mode with Wi-Fi/mobile data disabled. Each target creates both sessions cold, repeats all five synthetic tensors five times, checks complete numeric tensor and decoded text parity, samples timing and process memory, audits external requests and disposes tensors/sessions. Browser RSS is summed process-tree RSS (shared pages may be double counted); Android sampled app and sandboxed WebView PSS is a conservative bound, not exact WASM allocation. JS heap excludes WASM. Provisional diagnostic budgets chosen for this experiment: init <=30s, individual tensor <=10s, sampled memory delta <=256 MiB; these do not certify physical mobile viability. If conversion, shape, parity, resource reporting or budgets fail, keep gate red. Actual input/crop preprocessing, DB polygon extraction and private/held-out end-to-end accuracy, offline PWA cache and actual-device stability remain separate gates. No runtime switch authorized by synthetic results. Probe assets copied only into isolated debug CI build, release asset verifier rejects experiment path. Tesseract remains unchanged. No database or guardrail changes. Priority 3–5 queued; original 178917.jpg missing.

## Conversion setup failure (4bc8e34)
All six application checks and the existing offline Python Paddle test passed. ONNX export job 160777929494 failed dependency resolution before any conversion: paddle2onnx 2.1.0 requires onnx >=1.16.1, <=1.17.0, incompatible with our 1.19.1 pin. Correct to the highest permitted exact pin, 1.17.0, retain pip check, pinned converter/runtime, original parity assertions and offline/resource gates. Browser and Android jobs were skipped due to dependency failure; no converted weights, bundle size, memory, timing or request counts measured. Diagnostic limits remain provisional. No app runtime or database changes.
