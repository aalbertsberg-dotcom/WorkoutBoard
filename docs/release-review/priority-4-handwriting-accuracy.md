# Priority 4: Whiteboard handwriting accuracy

PR #179, v2.16.38 candidate. Priority 3 passed on 108bf7b. Production remains v2.16.37. The original 178917.jpg is still unavailable and must be tested unchanged.

## Changes
- Retain pinned Tesseract 6 and packaged local model; no cloud upload, new dependency, dictionary correction, exercise substitution or inferred repetitions.
- Normal mode retains its original block pass and retries a weak/empty read with locally normalized illumination and sparse layout. Enhanced retains its original contrast/sparse pass and compares a second locally normalized block pass. Rotation correction remains available for alternate/enhanced reads. Bound the second pass and overall scan to the existing deadline.
- Local illumination normalization interpolates bright-background estimates across tiles, retains colored strokes and uses continuous grayscale (no hard threshold). No generated strokes or semantic reconstruction.
- Read actual OCR line bounding boxes (Tesseract 6 blocks output). For unambiguous single-column layouts, sort physical lines and join only adjacent, vertically aligned fragments; keep wrapped lines separate, preserve every recognized token and retain raw order if geometry is ambiguous or tokens differ. No inferred word joins.
- Choose one complete OCR result based on reported confidence and coverage; keep a distinct alternate available for explicit review. Neither is a guarantee of accurate reps. Manual edits and metadata remain untouched until confirmed; all save/start/public submission paths still require review.
- Tests: pure lighting, layout, uncertain characters, fallback and whole-candidate selection; existing real printed-engine, cancellation and retry probes; synthetic vector handwritten strokes with a lighting gradient, indented continuation, ordered exercise/repetition text on both modes in browser and installed offline Android debug WebView. No claim of real handwriting accuracy from synthetic data. Existing actual-device acceptance remains required.

Pinned Tesseract 6 blocks reference: https://github.com/naptha/tesseract.js/issues/993
The 178917.jpg regression remains pending; verify normal and enhanced against original and record mistakes in names, reps, line order and continuation. No database changes, backfill, account deletion, automatic guest cleanup, Simple View or TestFlight changes.
