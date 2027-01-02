// Comparison only: import the actual production scanner, not a desktop CLI.
export {recognizeWhiteboard as recognizeProduction} from '../../src/.workset-baseline/whiteboardOcr.js'
export {recognizeWhiteboard as recognizeBoundedFallback} from '../../src/whiteboardOcr.js'
export {createWhiteboardScanAdapter} from '../../src/whiteboardScanAdapter.js'
export {boardCropRect,boardScanDimensions} from '../../src/whiteboardImagePreparation.js'
