import sys
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts" / "road-data"))

from preprocess import locate_signs, process_associations
from sign_rules import direction_type, safety_classifications


class RoadPreprocessingTests(unittest.TestCase):
    def test_unprotected_left_requires_official_code_and_description(self):
        cases = {
            ("329", "비보호 좌회전"): "code_and_description",
            ("329", ""): "code_only",
            ("307", "비보호좌회전"): "unmapped_code",
            ("329", "비보호 좌회전 금지"): "conflict",
        }
        for (code, description), expected in cases.items():
            with self.subTest(code=code, description=description):
                self.assertEqual(dict(safety_classifications(code, description))["unprotected_left"], expected)

    def test_compound_sign_does_not_inherit_verified_status(self):
        self.assertEqual(dict(safety_classifications("329", "비보호좌회전+최고속도제한")), {
            "unprotected_left": "code_and_description",
            "speed_limit": "description_only",
        })
        self.assertEqual(dict(safety_classifications("216+412", "유턴금지 + 교통규제"))["no_uturn"], "code_and_description")

    def test_direction_labels_are_specific(self):
        self.assertEqual(direction_type("3방향도로명예고표지"), "road_name_advance")
        self.assertEqual(direction_type("2방향1차예고표지"), "advance_direction")
        self.assertEqual(direction_type("분기점표지"), "junction")
        self.assertEqual(direction_type("미분류"), "unclassified")

    def test_bad_coordinates_keep_the_original_record_without_geometry(self):
        frame = pd.DataFrame({"x": ["127", "37", None, "0"], "y": ["37", "127", "37", "0"]})
        result = locate_signs(frame, "x", "y")
        self.assertEqual(result.coordinate_status.tolist(), [
            "plausible_degree_pair", "possible_swapped_axes", "missing", "invalid_or_outside_bounds",
        ])
        self.assertEqual(result.geometry.notna().tolist(), [True, False, False, False])
        self.assertEqual(result.crs.to_epsg(), 4326)

    def test_turn_reference_validates_direction_and_preserves_unknown_code(self):
        multi = pd.DataFrame({"link_id": ["a"], "attribute_sequence": ["1"], "road_rank_code": ["101"],
                              "road_type_code": ["000"]}, dtype="string")
        turns = pd.DataFrame({"node_id": ["mid", "mid", "mid"], "turn_sequence": ["1", "2", "3"],
                              "incoming_link_id": ["a", "b", "missing"], "outgoing_link_id": ["b", "a", "a"],
                              "turn_type_code": ["101", "999", "101"], "turn_operation_code": ["0", "1", "0"]}, dtype="string")
        with TemporaryDirectory() as folder:
            details = process_associations(
                multi, turns, {"a", "b"}, {"a": ("begin", "mid"), "b": ("mid", "end")}, {"a"}, Path(folder),
            )
            self.assertEqual(details["turninfo"]["association_status"], {
                "matched": 1, "direction_mismatch": 1, "unresolved_link": 1,
            })
            self.assertTrue(pd.isna(turns.loc[1, "turn_type_label"]))

    def test_junction_extensions_do_not_imply_a_direct_turn(self):
        multi = pd.DataFrame(columns=["link_id", "attribute_sequence", "road_rank_code", "road_type_code"], dtype="string")
        turns = pd.DataFrame({"node_id": ["1000001201"], "turn_sequence": ["1"], "incoming_link_id": ["a"],
                              "outgoing_link_id": ["b"], "turn_type_code": ["011"], "turn_operation_code": ["0"]}, dtype="string")
        with TemporaryDirectory() as folder:
            details = process_associations(
                multi, turns, {"a", "b"}, {"a": ("1000001111", "1000001201"), "b": ("1000001202", "1000001300")},
                set(), Path(folder),
            )
            self.assertEqual(details["turninfo"]["association_status"], {"shared_base_junction": 1})
