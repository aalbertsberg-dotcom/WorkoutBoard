# Priority 4: Whiteboard OCR acceptance

Base: v2.16.36 / 2b9e295. Priority 3 gate passed on 33de456. PR #178 stays draft.

## Source audit

The previous scanner used Tesseract.js 6.0.1 and core 6.0.0 (lockfile), local assets under ocr-v6, and a direct worker URL resolved from the app base. The native build generates Capacitor 7.6.10 with Android HTTPS localhost and packaged dist assets. No cloud OCR or additional camera permission is required for recognition of an already selected file. The old implementation displayed progress only during recognition; abort/timeout could not terminate the worker until createWorker returned. These are confirmed code weaknesses, not a proven explanation of every installed-APK failure. No original device logs are available.

New transport owns the actual Worker from creation. The web path loads its local worker and core directory. The Android path loads the packaged worker, non-SIMD LSTM core and English model through the document WebView, initializes a blob worker with the packaged JS and passes the compressed model bytes directly. It avoids worker-side localhost asset fetches for the packaged model, relies on the pinned core's embedded WASM, and avoids an unbounded IndexedDB model-cache wait. Both paths have phase-specific errors, a bounded timeout and cancellation. This is a candidate correction for the native asset-loading risk; the real installed-APK runtime check must pass before claiming a native fix.

References for the pinned worker protocol:
- https://github.com/naptha/tesseract.js/blob/v6.0.1/src/createWorker.js
- https://github.com/naptha/tesseract.js/blob/v6.0.1/src/worker-script/index.js
- https://github.com/naptha/tesseract.js/blob/v6.0.1/src/worker-script/browser/getCore.js

## Separate acceptance gates

- Browser smoke: actual engine normal/enhanced synthetic printed photo on both asset transports; init cancellation and retry; faint photo and corrupt photo regressions; manual edit preservation, selected file reset and same-owner reload. Synthetic fixtures test plumbing, not real handwriting.
- Android debug validation: package byte comparison for worker/core/model, install generated APK in Android emulator, enable airplane mode, run the isolated test-only probe in the actual Android WebView (native platform required), verify normal/enhanced recognized lines, cancellation during initialization and subsequent retry. The probe is enabled only for the debug validation build; it must not ship in production web or signed APK.
- Physical signed APK: Andy (owner/admin) verifies camera, gallery, scan normal/enhanced, failure/retry, cancellation, keyboard, refresh and rotation with actual device photos. Regular web test user verifies independently. Record timings and actual transcription. Signed production build remains held until all priorities and release gates are complete.
- Original 178917.jpg: pending original image. Once provided, use it unchanged to assess real exercise names, reps, ordering, wrapped lines, normal/enhanced output, and manual review. Do not manufacture an expected transcription or present the synthetic printed probe as this fixture. No fabricated text.

## Data and privacy

Only reviewed text can be saved/submitted via the existing paths. Unsaved preview text and metadata use the existing owner-scoped offline state key; photos, scan suggestions and review confirmation are not persisted. Existing manual draft remains unchanged until explicit application of scan instructions; metadata is retained. The user can clear the local preview explicitly. No migration, historical backfill, account deletion, guest cleanup or TestFlight changes.

## Android packaging failure on 624b136

Build, browser smoke (including real engine recognition), username SQL safety and unsigned iOS compile passed. Android debug compile passed, but the APK archive did not contain `assets/public/ocr-v6/eng.traineddata.gz` under the expected name, so verification stopped before emulator execution. Android packaging can transform gzip-suffixed assets. Native Vite builds now emit the original compressed model bytes under `eng-model.bin`; Android loads that name, while browser/iOS retain the existing gzip URL. Debug and signed release validation require the packaged worker, core and model bytes to match the build, verify the original model gzip integrity, and enforce the debug probe's presence/absence as appropriate. The actual native runtime check remains required; no failure is waived. No production deployment or database change.

## December 30 owner-approved replacement for missing original (PR #197)
The original filename is no longer required. Historical evidence above remains unchanged. Use representative current whiteboards, including the supplied AMRAP example (expected ordered instructions: 2 devil press, 4 pull-ups, 8 dips, 16 overhead wall ball squat, 32 kettlebell swing, buy-in/out 1-minute L-sit hangs). Do not infer unrelated numbers, weights, or timing association from marks outside the selected workout region. The actual supplied photo remains private. The new developer-only local file-input probe runs the real pinned engine and displays editable/raw results, with no account or save path. Automated synthetic probes exercise that input and existing handwritten, normal/enhanced and Android paths. Report raw outputs, correction requirements and failures honestly; final real-photo/manual physical acceptance still requires the actual candidate. No engine swap, upload or historical backfill.


## December 30 handwriting corrective candidate
Cropped private board failed twice (49/47 confidence, 2395/2333 ms); text and repetitions were materially wrong. An independent local desktop Tesseract diagnostic on the same cropped image also failed both grayscale and adaptive threshold alternatives; that diagnostic is not the pinned JS runtime. Keep the pinned offline engine and existing non-binary readings. Add a separate lighting-normalized Otsu binary raster, bounded projection-based small deskew with all pixels retained, compact nonoverlapping line regions and PSM 7/13 alternatives, selection based on confidence and bounded coverage, and explicit review for low confidence or conflicting numeric readings. No dictionary fabrication, silent digit repair, new remote service or model swap. The previous Paddle ONNX browser resource limit remains unchanged.
Unit tests exercise binary rejection, deskew, tight rows and numeric disagreement; the actual engine browser fixture exercises tilted shadowed synthetic handwritten strokes in addition to existing synthetic tests. Passing synthetic CI is necessary but does not prove the failed private image is fixed. No further owner manual OCR request until automated checks pass; real-photo accuracy remains open until demonstrated. No photo committed.
