import sys
import unittest
from pathlib import Path
from types import SimpleNamespace

from shapely.geometry import Point, LineString

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts" / "road-data"))

from road_matching import Candidate, RoadMatcher, can_apply_unprotected, transition


class RoadMatchingTests(unittest.TestCase):
    def test_opposite_lane_is_excluded_even_if_closer_and_grade_is_respected(self):
        rows = [
            {"source_id": "reverse", "from_node": "b", "to_node": "a", "kind": "000", "name": "도로", "road_number": None, "use_code": "0"},
            {"source_id": "forward", "from_node": "c", "to_node": "d", "kind": "000", "name": "도로", "road_number": None, "use_code": "0"},
            {"source_id": "bridge", "from_node": "e", "to_node": "f", "kind": "003", "name": "도로", "road_number": None, "use_code": "0"},
        ]
        matcher = RoadMatcher(SimpleNamespace(near=lambda *_: rows))
        shapes = {"reverse": [(40, 0), (0, 0)], "forward": [(0, 5), (40, 5)], "bridge": [(0, 0), (40, 0)]}
        matcher.link_shape = lambda key: (LineString(shapes[key]), True)
        result = matcher.candidates(Point(20, 0), direction=90, name="도로", facility=0)
        self.assertEqual([item.link_id for item in result], ["forward"])
        self.assertEqual(matcher.candidates(Point(20, 0), direction=90, facility=1)[0].link_id, "bridge")

    def test_transition_uses_directed_topology(self):
        def row(key, first, last, position):
            return Candidate(key, first, last, 1, 0, position, 60, True, False, False, 0)
        self.assertLess(transition(row("a", "X", "Y", 50), row("b", "Y", "Z", 5)),
                        transition(row("a", "X", "Y", 50), row("c", "Z", "Y", 5)))

    def test_parallel_equal_candidates_and_isolated_sample_stay_uncertain(self):
        class NoTurns:
            def execute(self, *_):
                return []
        matcher = RoadMatcher(SimpleNamespace(connection=NoTurns(), metadata={}))
        first = Candidate("a", "X", "Y", 3, 2, 25, 100, True, False, False, 1)
        second = Candidate("b", "M", "N", 3, 2, 25, 100, True, False, False, 1)
        matcher.route_samples = lambda _: [(0, 25, [first, second]), (0, 50, [first, second]), (1, 75, [first])]
        self.assertEqual([item["status"] for item in matcher.match_route({"id": "route"})["samples"]],
                         ["uncertain", "uncertain", "uncertain"])

    def test_unprotected_permission_requires_review_direction_and_same_verified_turn(self):
        sign = {"source_row": 41, "code": "329", "duplicate": False, "direction_code": "01",
                "unprotected_evidence": ["code_and_description"]}
        review = {"source_row": 41, "source_run": "batch", "approach_link": "A", "exit_link": "B",
                  "verified_direction_code": "01", "review_status": "verified",
                  "official_reference": "https://example.invalid/test-fixture"}
        self.assertTrue(can_apply_unprotected(sign, review, "batch", "A", "B", "left", True))
        for evidence, run, exit_link, turn, connected in (
            (None, "batch", "B", "left", True), (review, "prior-batch", "B", "left", True),
            (review, "batch", "C", "left", True), (review, "batch", "B", "right", True),
            (review, "batch", "B", "left", False),
        ):
            self.assertFalse(can_apply_unprotected(sign, evidence, run, "A", exit_link, turn, connected))

    def test_verified_connected_pair_joins_turn_record_without_activating_guidance(self):
        record = {"node_id": "Y", "turn_operation_code": "1", "association_status": "matched"}
        class Connection:
            def execute(self, _, params):
                return [record] if params == ("A", "B") else []
        matcher = RoadMatcher(SimpleNamespace(connection=Connection(), metadata={}))
        entry = Candidate("A", "X", "Y", 2, 2, 47, 60, True, False, False, 0)
        exit_link = Candidate("B", "Y", "Z", 2, 2, 10, 60, True, False, False, 0)
        matcher.route_samples = lambda _: [(0, 25, [entry]), (0, 50, [exit_link])]
        result = matcher.match_route({"id": "verified-pair"})
        self.assertEqual(result["turn_records"], [
            record | {"status": "verified", "route_meters": 50, "guidance_eligible": False},
        ])
