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

## Native handwritten regression failure on dc36a2c

Android printed normal/enhanced passed. Synthetic normal returned "12 ROWS / 8 FUSE SEES / REST / 30 SE." (61 confidence); alternate sparse read also incorrect. The exact exercise/repetition test failed, correctly. No expected text or fixture was changed. An independent local reproduction with system Tesseract 5.5.0 and the synthetic vector geometry recovered the four rows using cropped raw-line PSM 13, but that is not the pinned WebView model and cannot establish native success.

Correction: on weak whole-image reads, locate separated horizontal ink bands in the normalized raster, reject crowded/ambiguous layouts, keep padding and process each row in raw-line mode with the same worker. Only a complete independent candidate can compete against the original whole-board reads, using the existing confidence/coverage guard. No exercise-specific rules, missing-letter repairs or expected text in the production path. Bound to at most 12 rows, a 65-second start budget and the existing 90-second cancellation deadline. Native/browser exact synthetic fixture assertions unchanged. Real handwriting and the original image remain pending.

## Enhanced disagreement failure on 25ce380

Build, browser, isolated SQL and iOS compile passed. The installed Android emulator read the Normal synthetic handwriting fixture exactly (12 ROWS / 8 PUSH UPS / REST / 30 SEC) at confidence 95.75 using the independent raw-line candidate. Enhanced returned 8g PUSH UPS with overall confidence 86; the independent second whole-board read disagreed, but the existing <80 confidence gate skipped raw-line verification. This is a real OCR error, not a test defect.

Correction: enhanced mode now attempts bounded line verification when its independent whole-board reads disagree in recognized content or order (ignore whitespace only), even if aggregate confidence is high. Agreeing confident reads avoid extra work. Normal low-confidence behavior, complete-candidate coverage/confidence selection, alternate review, original fixture, original expected assertions, time limits and mandatory manual review remain unchanged. Regression tests cover the actual high-confidence disagreement and unchanged candidate selection. Final exact-head browser and installed Android evidence required; no claim of real handwriting acceptance. Original 178917.jpg remains pending.
