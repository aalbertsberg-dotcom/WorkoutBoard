import unittest
import numpy as np
from board_benchmark import ordered_quad, extract_line, arrange, score

class PrototypeTests(unittest.TestCase):
    def test_quad_order_and_crop(self):
        im=np.full((100,200,3),240,dtype=np.uint8)
        im[30:50,20:160]=30
        q=ordered_quad([[160,50],[20,50],[160,30],[20,30]],200,100)
        self.assertEqual(q.tolist(),[[20,30],[160,30],[160,50],[20,50]])
        self.assertEqual(extract_line(im,q,False).shape,(21,141,3))
        self.assertEqual(extract_line(im,q,True).shape,(20,140,3))
    def test_reject_bad_geometry(self):
        for points in ([[0,0]]*4,[[0,0],[5,5],[10,10],[20,20]]):
            with self.assertRaises(ValueError):
                ordered_quad(points,100,100)
    def test_layout_keeps_numbers_and_wrap(self):
        def item(text,x,y):
            return dict(text=text,x0=x,y0=y,y1=y+20,cy=y+10)
        self.assertEqual(arrange([item("SQUAT",40,80),item("8",10,10),item("ROWS",60,11),item("1O PRESS",10,50)]),"8 ROWS\n1O PRESS\nSQUAT")
        self.assertFalse(score("10 PRESS","1O PRESS")["exact_numeric_sequence"])
    def test_inserted_numbers_count(self):
        self.assertEqual(score("I go","1 go")["number_edits"],1)

if __name__=="__main__":
    unittest.main()
