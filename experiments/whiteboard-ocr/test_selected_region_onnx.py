import unittest
import numpy as np
from selected_region_onnx import (db_boxes, compare_boxes, decode, metrics,
                                  SelectedRegionOCR, ScanCancelled)

class SelectedRegionTests(unittest.TestCase):
    def test_two_regions_threshold_mapping_and_order(self):
        prob=np.zeros((96,160),np.float32)
        prob[12:26,12:100]=.95
        prob[48:61,20:130]=.93
        prob[75:85,20:130]=.4 # below box score threshold
        prob[2:3,2:3]=.99 # tiny noise
        result=db_boxes(prob,(192,320,3),thresh=.3,box_thresh=.6,unclip_ratio=1.5)
        self.assertEqual(len(result),2)
        result.sort(key=lambda item:item[0][:,1].mean())
        self.assertAlmostEqual(float(result[0][0][:,1].mean()),37,delta=2)
        self.assertAlmostEqual(float(result[1][0][:,1].mean()),108,delta=2)
        for quad,confidence in result:
            self.assertEqual(quad.shape,(4,2))
            self.assertGreater(confidence,.9)
            self.assertTrue((quad>=0).all())
            self.assertTrue((quad[:,0]<320).all())
            self.assertTrue((quad[:,1]<192).all())
        self.assertTrue(compare_boxes([{"quad":q.tolist()} for q,_ in result],
                                      [q for q,_ in result])["all_matched"])
        self.assertFalse(compare_boxes([{"quad":result[0][0].tolist()}],
                                       [q for q,_ in result])["all_matched"])
    def test_empty_and_invalid_map(self):
        params=dict(thresh=.3,box_thresh=.6,unclip_ratio=1.5)
        self.assertEqual(db_boxes(np.zeros((32,32),np.float32),(32,32,3),**params),[])
        with self.assertRaises(ValueError):
            db_boxes(np.full((32,32),np.nan),(32,32,3),**params)
    def test_ctc_does_not_repair_digits(self):
        dictionary=["","1","0","O"," "]
        ids=[1,1,0,3,0,4,2]
        y=np.zeros((1,len(ids),len(dictionary)),np.float32)
        for i,k in enumerate(ids):
            y[0,i,k]=.97
        text,confidence=decode(y,dictionary)
        self.assertEqual(text,"1O 0")
        self.assertAlmostEqual(confidence,.97,places=5)
        self.assertFalse(metrics("10 0",text)["exact_numeric_sequence"])
    def test_missing_and_extra_lines_penalized(self):
        m=metrics("12 ROWS\n8 PRESS","12 ROWS\n99 PRESS\n5 RUN")
        self.assertEqual(m["line_edits"],2)
        self.assertEqual(m["line_count_delta"],1)
        self.assertEqual(m["number_edits"],2)
        self.assertEqual(metrics("12 ROWS\n8 PRESS","")["line_edits"],2)
    def test_cancel_during_detector_discards_output(self):
        engine=SelectedRegionOCR.__new__(SelectedRegionOCR)
        engine.mode="BGR"
        engine.params=dict(thresh=.3,box_thresh=.6,unclip_ratio=1.5)
        cancelled=False
        def infer(key,x):
            nonlocal cancelled
            self.assertEqual(key,"det")
            cancelled=True
            return np.zeros((1,1,32,32),np.float32)
        engine.infer=infer
        with self.assertRaises(ScanCancelled):
            engine.scan(np.zeros((64,64,3),np.uint8),cancel=lambda:cancelled)
    def test_oversized_region_fails_before_inference(self):
        engine=SelectedRegionOCR.__new__(SelectedRegionOCR)
        with self.assertRaises(ValueError):
            engine.scan(np.zeros((10,2201,3),np.uint8))

if __name__=="__main__":
    unittest.main()
