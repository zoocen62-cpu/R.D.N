"""STEP 09 offline matching CLI. Route responses and GPS fixes are never written by this script."""

import argparse
from contextlib import closing
import json
from pathlib import Path
import sys

from road_matching import RoadMatcher
from spatial_index import SpatialIndex, build

DEFAULT_ROOT = Path("C:/EasyDrive/data/processed")


def read_json(path):
    if str(path) == "-":
        return json.load(sys.stdin)
    return json.loads(path.read_text(encoding="utf-8-sig"))


def choose_route(path, candidate):
    data = read_json(path)
    if "routes" in data:
        return data["routes"][candidate]
    return data


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--db", type=Path, default=DEFAULT_ROOT / "step09-roads.sqlite")
    commands = parser.add_subparsers(dest="command", required=True)
    create = commands.add_parser("build")
    create.add_argument("--source", type=Path)
    route = commands.add_parser("route")
    route.add_argument("input", type=Path)
    route.add_argument("--candidate", type=int, default=0)
    route.add_argument("--include-signs", action="store_true")
    merge = commands.add_parser("merge-context")
    merge.add_argument("input", type=Path)
    merge.add_argument("--reviews", type=Path)
    safety = commands.add_parser("safety")
    safety.add_argument("source_row", type=int)
    safety.add_argument("--route", type=Path)
    safety.add_argument("--candidate", type=int, default=0)
    safety.add_argument("--reviews", type=Path)
    direction = commands.add_parser("direction")
    direction.add_argument("source_row", type=int)
    commands.add_parser("status")
    args = parser.parse_args()
    if getattr(args, "candidate", 0) < 0:
        parser.error("--candidate must be non-negative")
    if args.command == "build":
        source = args.source or DEFAULT_ROOT / read_json(DEFAULT_ROOT / "step08_latest.json")["run"]
        result = build(source, args.db)
    else:
        with closing(SpatialIndex(args.db)) as index:
            matcher = RoadMatcher(index)
            if args.command == "route":
                selected = choose_route(args.input, args.candidate)
                result = matcher.match_route(selected)
                if args.include_signs:
                    result["nearby_signs"] = matcher.signs_near_route(selected)
            elif args.command == "merge-context":
                selected = choose_route(args.input, 0)
                reviews = read_json(args.reviews) if args.reviews and args.reviews.is_file() else []
                if not isinstance(reviews, list):
                    raise ValueError("Expected a list of reviewed safety signs")
                samples = matcher.match_route(selected)["samples"] if reviews else None
                result = {"release": index.metadata["release"], "points": matcher.merge_context(selected, samples),
                          "notices": matcher.driving_notices(selected, reviews, samples)}
            elif args.command == "safety":
                selected = choose_route(args.route, args.candidate) if args.route else None
                reviews = read_json(args.reviews) if args.reviews else ()
                result = matcher.safety_sign(args.source_row, selected, reviews)
            elif args.command == "direction":
                result = matcher.direction_sign(args.source_row)
            else:
                result = index.metadata
    print(json.dumps(result, ensure_ascii=False, allow_nan=False))


if __name__ == "__main__":
    main()
