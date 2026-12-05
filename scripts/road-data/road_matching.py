"""Conservative matching of normalized TMAP routes and public road inventories."""

from dataclasses import asdict, dataclass
from functools import lru_cache
import math
import re

from shapely import from_wkb, line_merge, reverse
from shapely.geometry import LineString, Point

from spatial_index import TO_METERS

FACILITY_ROAD_TYPE = {0: "000", 1: "003", 2: "004", 3: "001", 4: "002"}
ROUTE_DIRECTION = {"01": "up", "02": "down", "03": "both"}
RADIUS = 40
STRIDE = 25


def point_of(value):
    lat, lon = value["lat"], value["lon"]
    if not (-90 <= lat <= 90 and -180 <= lon <= 180):
        raise ValueError("Invalid WGS84 coordinate")
    return Point(TO_METERS.transform(lon, lat))


def standard_name(name):
    return re.sub(r"\s+", "", name or "").casefold()


def bearing(start, end):
    return math.degrees(math.atan2(end.x - start.x, end.y - start.y)) % 360


def angle_gap(a, b):
    return abs((a - b + 180) % 360 - 180)


@dataclass(frozen=True)
class Candidate:
    link_id: str
    from_node: str
    to_node: str
    offset: float
    angle: float | None
    position: float
    length: float
    name_match: bool
    name_conflict: bool
    structure_match: bool
    cost: float


def transition(previous, current):
    if previous.link_id == current.link_id and current.position >= previous.position - 5:
        return 0
    if previous.to_node == current.from_node and previous.link_id != current.link_id:
        return 2 if previous.length - previous.position + current.position <= STRIDE + 30 else 16
    return 28


def can_apply_unprotected(sign, evidence, route_run, approach, outgoing, maneuver, connection_verified):
    """Only a separately reviewed sign/approach/turn relationship can activate guidance."""
    return bool(
        evidence and approach and outgoing and connection_verified and maneuver == "left"
        and sign["code"] == "329" and not sign["duplicate"]
        and "code_and_description" in sign["unprotected_evidence"]
        and evidence.get("source_run") == route_run and str(evidence.get("source_row")) == str(sign["source_row"])
        and evidence.get("approach_link") == approach and evidence.get("exit_link") == outgoing
        and evidence.get("verified_direction_code") == sign["direction_code"]
        and sign["direction_code"] in ROUTE_DIRECTION
        and evidence.get("review_status") == "verified"
        and isinstance(evidence.get("official_reference"), str) and evidence["official_reference"].startswith("https://")
    )


class RoadMatcher:
    def __init__(self, index):
        self.index = index
        self.node_point = lru_cache(maxsize=4096)(self._node_point)
        self.link_shape = lru_cache(maxsize=8192)(self._link_shape)

    def _node_point(self, node_id):
        row = self.index.get("nodes", node_id)
        return from_wkb(row["geom"]) if row else None

    def _link_shape(self, link_id):
        row = self.index.get("links", link_id)
        if row is None:
            return None, False
        line = from_wkb(row["geom"])
        if line.geom_type == "MultiLineString":
            line = line_merge(line)
        if line.geom_type != "LineString" or not line.length:
            return None, False
        first, last = Point(line.coords[0]), Point(line.coords[-1])
        origin, end = self.node_point(row["from_node"]), self.node_point(row["to_node"])
        if origin is None or end is None:
            return line, False
        forward = first.distance(origin) + last.distance(end)
        backward = first.distance(end) + last.distance(origin)
        oriented = min(forward, backward) <= 40 and abs(forward - backward) >= 2
        return (reverse(line) if backward < forward else line), oriented

    def candidates(self, point, direction=None, name=None, facility=None, radius=RADIUS, road_number=None):
        results = []
        expected = FACILITY_ROAD_TYPE.get(facility)
        for row in self.index.near("links", point, radius):
            if row["use_code"] == "1":
                continue
            line, oriented = self.link_shape(row["source_id"])
            if line is None or (expected and row["kind"] and row["kind"] != expected):
                continue
            distance = line.distance(point)
            if distance > radius:
                continue
            at = line.project(point)
            a = line.interpolate(max(0, at - 5))
            b = line.interpolate(min(line.length, at + 5))
            angle = angle_gap(bearing(a, b), direction) if oriented and a != b and direction is not None else None
            if angle is not None and angle > 75:
                continue
            known_name, candidate_name = standard_name(name), standard_name(row["name"])
            name_match = bool(known_name and known_name == candidate_name)
            name_conflict = bool(known_name and candidate_name and not name_match)
            number_match = bool(road_number and road_number == row["road_number"])
            number_conflict = bool(road_number and row["road_number"] and not number_match)
            structure_match = bool(expected and expected != "000" and row["kind"] == expected)
            cost = (distance * .65 + (angle * .27 if angle is not None else 16) - 9 * name_match
                    + 10 * name_conflict - 6 * number_match + 12 * number_conflict - 7 * structure_match)
            results.append(Candidate(
                row["source_id"], row["from_node"], row["to_node"], distance, angle, at, line.length,
                name_match, name_conflict, structure_match, cost,
            ))
        return sorted(results, key=lambda item: (item.cost, item.link_id))

    def is_left_transition(self, entry, exit_link):
        approach, approach_oriented = self.link_shape(entry)
        departure, departure_oriented = self.link_shape(exit_link)
        if not approach_oriented or not departure_oriented:
            return False
        incoming = bearing(approach.interpolate(max(0, approach.length - 12)), Point(approach.coords[-1]))
        outgoing = bearing(Point(departure.coords[0]), departure.interpolate(min(12, departure.length)))
        signed = (outgoing - incoming + 180) % 360 - 180
        return -160 <= signed <= -25

    def route_samples(self, route):
        samples = []
        for segment in route["segments"]:
            coordinates = [point_of(point) for point in segment["coordinates"]]
            if len(coordinates) < 2:
                continue
            line = LineString(coordinates)
            if not line.length:
                continue
            start, end = segment["vertexDistancesMeters"][0], segment["vertexDistancesMeters"][-1]
            count = max(1, math.ceil(line.length / STRIDE))
            for index in range(count):
                offset = line.length * (index + .5) / count
                here = line.interpolate(offset)
                direction = bearing(line.interpolate(max(0, offset - 5)), line.interpolate(min(line.length, offset + 5)))
                options = self.candidates(here, direction, segment.get("name"), segment.get("facilityType"))
                samples.append((segment["continuityGroup"], start + (end - start) * offset / line.length, options[:10]))
        return samples

    def signs_near_route(self, route, radius=45, limit=30):
        """Indexed sign discovery. Proximity records never activate guidance."""
        found = {"safety": {}, "direction": {}}
        for segment in route["segments"]:
            coordinates = [point_of(point) for point in segment["coordinates"]]
            if len(coordinates) < 2:
                continue
            line = LineString(coordinates)
            if not line.length:
                continue
            count = max(1, math.ceil(line.length / 50))
            for index in range(count):
                centre = line.interpolate(line.length * (index + .5) / count)
                for layer, hits in found.items():
                    for row in self.index.near(layer, centre, radius + 25):
                        point = from_wkb(row["geom"])
                        offset = line.distance(point)
                        existing = hits.get(row["source_id"])
                        if offset > radius or (existing and existing["offset"] <= offset):
                            continue
                        start, end = segment["vertexDistancesMeters"][0], segment["vertexDistancesMeters"][-1]
                        along = start + (end - start) * line.project(point) / line.length
                        hits[row["source_id"]] = {"source_row": row["source_id"], "status": "uncertain", "kind": row["kind"],
                                                  "offset": offset, "route_meters": along, "guidance_eligible": False}
        return {layer: {"count": len(rows), "nearby": sorted(
            rows.values(), key=lambda item: (item["offset"], item["route_meters"], item["source_row"]),
        )[:limit]} for layer, rows in found.items()}

    def merge_context(self, route, samples=None):
        """Require two directed, verified route links and a matching network junction."""
        actions = [p for p in route.get("points", []) if p.get("turn", {}).get("maneuver") in
                   ("entrance", "exit", "branch") and p.get("distanceAlongRouteMeters") is not None]
        if not actions:
            return []
        if samples is None:
            samples = self.match_route(route)["samples"]
        results = []
        for action in actions:
            at = action["distanceAlongRouteMeters"]
            group = action["continuityGroup"]
            around = [s for s in samples if s["continuity_group"] == group and abs(s["meters"] - at) <= 60]
            before = next((s for s in reversed(around) if s["meters"] < at), None)
            after = next((s for s in around if s["meters"] > at), None)
            if not before or not after or before["status"] != "verified" or after["status"] != "verified":
                continue
            entry, exit_link = before["candidate"], after["candidate"]
            node_id = entry["to_node"]
            if entry["link_id"] == exit_link["link_id"] or node_id != exit_link["from_node"]:
                continue
            node = self.index.get("nodes", node_id)
            if not node or node["kind"] not in {"101", "106"}:
                continue
            point = from_wkb(node["geom"])
            if point.distance(point_of(action["coordinates"])) > 45:
                continue
            arms = {row["from_node"] if row["to_node"] == node_id else row["to_node"]
                    for row in self.index.connection.execute(
                        "SELECT from_node,to_node FROM links WHERE (from_node=? OR to_node=?) AND use_code='0'",
                        (node_id, node_id))}
            if node["kind"] != "106" and len(arms) < 3:
                continue
            # Match reference candidates to this junction. Facing direction still needs review.
            nearby_safety = sum(from_wkb(row["geom"]).distance(point) <= 100
                                for row in self.index.near("safety", point, 100))
            road_signs = sorted((row for row in self.index.near("direction", point, 100)
                                 if from_wkb(row["geom"]).distance(point) <= 100),
                                key=lambda row: from_wkb(row["geom"]).distance(point))
            direction_signs = []
            for row in road_signs[:8]:
                match = self.direction_sign(row["source_id"])
                candidate = next((item for item in match["candidates"] if item["node_id"] == node_id), None)
                if candidate and entry["link_id"] in candidate["link_ids"] and exit_link["link_id"] in candidate["link_ids"]:
                    direction_signs.append({"sourceRow": str(row["source_id"]), "kind": match["kind"],
                                            "verification": "uncertain"})
            results.append({"sequence": action["sequence"], "nodeId": node_id, "approachLink": entry["link_id"],
                            "exitLink": exit_link["link_id"], "adjacentArms": len(arms),
                            "nearbySigns": nearby_safety + len(road_signs), "directionSigns": direction_signs,
                            "verification": "verified"})
        return results

    def match_route(self, route):
        samples = self.route_samples(route)
        results = []
        for index, (group, distance, options) in enumerate(samples):
            def nearby(step):
                other = index + step
                return samples[other][2] if 0 <= other < len(samples) and samples[other][0] == group else []

            previous = nearby(-1)
            following = nearby(1)

            def rank(candidate):
                before = min((transition(item, candidate) + max(0, item.cost - previous[0].cost) * .5
                              for item in previous), default=0)
                after = min((transition(candidate, item) + max(0, item.cost - following[0].cost) * .5
                             for item in following), default=0)
                return candidate.cost + before + after, before, after

            chosen = None
            status = "unconfirmed"
            margin = None
            if options:
                ranked = sorted((rank(item), item.link_id, item) for item in options)
                (score, before, after), _, chosen = ranked[0]
                margin = ranked[1][0][0] - score if len(ranked) > 1 else None
                connected = bool(previous or following) and before <= 8 and after <= 8
                status = "verified" if (
                    connected and chosen.angle is not None and chosen.angle <= 35 and chosen.offset <= 18
                    and not chosen.name_conflict and (chosen.name_match or chosen.structure_match)
                    and (margin is None or margin >= 10)
                ) else "uncertain"
            results.append({"meters": round(distance, 2), "continuity_group": group, "status": status,
                            "margin": margin, "candidate": asdict(chosen) if chosen else None})

        # Adjacent selections can disagree even when both have plausible alternatives.
        # Downgrade the whole conflicting boundary instead of publishing a disconnected route.
        downgrade = set()
        for index in range(1, len(results)):
            prev, curr = results[index - 1:index + 1]
            if prev["continuity_group"] != curr["continuity_group"]:
                continue
            if prev["status"] == curr["status"] == "verified" and transition(
                Candidate(**prev["candidate"]), Candidate(**curr["candidate"]),
            ) >= 16:
                downgrade.update((index - 1, index))
        for index in downgrade:
            results[index]["status"] = "uncertain"

        restrictions = []
        for prev, curr in zip(results, results[1:]):
            if prev["status"] != "verified" or curr["status"] != "verified" or prev["continuity_group"] != curr["continuity_group"]:
                continue
            entry, exit_link = prev["candidate"], curr["candidate"]
            if entry["link_id"] == exit_link["link_id"] or entry["to_node"] != exit_link["from_node"]:
                continue
            for row in self.index.connection.execute(
                "SELECT * FROM turns WHERE incoming_link_id=? AND outgoing_link_id=?", (entry["link_id"], exit_link["link_id"]),
            ):
                status = "verified" if row["association_status"] == "matched" and row["node_id"] == entry["to_node"] else "uncertain"
                restrictions.append(dict(row) | {"status": status, "route_meters": curr["meters"], "guidance_eligible": False})
        return {"route_id": route["id"], "source": self.index.metadata, "samples": results, "turn_records": restrictions}

    def driving_notices(self, route, reviews, samples):
        if not reviews:
            return []
        notices = []
        kinds = {"merge": "merge_sign", "lane_reduction": "lane_reduction", "sharp_curve": "sharp_curve"}
        for review in reviews:
            if (not isinstance(review, dict) or review.get("source_run") != self.index.metadata["source_run"]
                or review.get("review_status") != "verified" or not isinstance(review.get("official_reference"), str)
                or not review["official_reference"].startswith("https://")):
                continue
            source_row = review.get("source_row")
            if not str(source_row).isdigit():
                continue
            if review.get("kind", "unprotected_left") == "unprotected_left":
                verified = self.safety_sign(source_row, route, [review], samples).get("verified_applications", [])
                notices.extend({"kind": "unprotected_left", "meters": match["route_meters"],
                                "group": match["continuity_group"], "linkId": match["approach_link"],
                                "source": match["official_reference"], "verification": "verified",
                                "direction": "route_forward"} for match in verified)
                continue
            category = review.get("kind")
            sign = self.index.get("safety", source_row)
            if (category not in kinds or not sign or sign["duplicate_identity"] == "1"
                or sign["direction_code"] not in ROUTE_DIRECTION or review.get("verified_direction_code") != sign["direction_code"]
                or not sign["kind"] or str(review.get("verified_sign_code")) != sign["kind"]):
                continue
            classifications = self.index.connection.execute(
                "SELECT evidence_status FROM classes WHERE source_row=? AND category=?", (str(source_row), category),
            )
            if not any(row["evidence_status"] in ("code_and_description", "description_only") for row in classifications):
                continue
            link = review.get("approach_link")
            if not isinstance(link, str) or not link:
                continue
            shape, oriented = self.link_shape(link)
            point = from_wkb(sign["geom"])
            if not oriented or shape.distance(point) > 25:
                continue
            station = shape.project(point)
            for before, after in zip(samples, samples[1:]):
                if (before["status"] != "verified" or after["status"] != "verified"
                    or before["continuity_group"] != after["continuity_group"]):
                    continue
                entry, exit_link = before["candidate"], after["candidate"]
                if (entry["link_id"] != link or exit_link["link_id"] != link
                    or not entry["position"] <= station < exit_link["position"]):
                    continue
                fraction = (station - entry["position"]) / (exit_link["position"] - entry["position"])
                notices.append({"kind": kinds[category], "meters": before["meters"] + fraction * (after["meters"] - before["meters"]),
                                "group": before["continuity_group"], "linkId": link, "source": review["official_reference"],
                                "verification": "verified", "direction": "route_forward"})
        unique = {(item["kind"], item["group"], item["meters"]): item for item in notices}
        return sorted(unique.values(), key=lambda item: item["meters"])

    def safety_sign(self, source_id, route=None, reviews=(), samples=None):
        sign = self.index.get("safety", source_id)
        if sign is None:
            return {"source_row": source_id, "status": "unconfirmed", "guidance_eligible": False}
        point = from_wkb(sign["geom"])
        options = self.candidates(point, name=sign["name"], road_number=sign["road_number"], radius=30)
        classifications = [dict(row) for row in self.index.connection.execute(
            "SELECT category, evidence_status FROM classes WHERE source_row=?", (str(source_id),),
        )]
        applied = []
        evidence_sign = {"source_row": source_id, "code": sign["kind"], "direction_code": sign["direction_code"],
                         "duplicate": sign["duplicate_identity"] == "1", "unprotected_evidence": [
                             row["evidence_status"] for row in classifications if row["category"] == "unprotected_left"
                         ]}
        if route and reviews:
            matched = samples if samples is not None else self.match_route(route)["samples"]
            for maneuver in route.get("points", []):
                at = maneuver.get("distanceAlongRouteMeters")
                if at is None or maneuver.get("turn", {}).get("maneuver") != "left":
                    continue
                if point.distance(point_of(maneuver["coordinates"])) > 35:
                    continue
                before = next((item for item in reversed(matched) if 0 < at - item["meters"] <= 45), None)
                after = next((item for item in matched if 0 < item["meters"] - at <= 45), None)
                if not before or not after or before["status"] != "verified" or after["status"] != "verified":
                    continue
                approach, exit_link = before["candidate"], after["candidate"]
                connected = (maneuver.get("continuityGroup") == before["continuity_group"] == after["continuity_group"]
                             and approach["link_id"] != exit_link["link_id"] and approach["to_node"] == exit_link["from_node"]
                             and self.is_left_transition(approach["link_id"], exit_link["link_id"]))
                for review in reviews:
                    if (any(option.link_id == approach["link_id"] for option in options)
                        and can_apply_unprotected(evidence_sign, review, self.index.metadata["source_run"],
                                                  approach["link_id"], exit_link["link_id"], "left", connected)):
                        applied.append({"approach_link": approach["link_id"], "exit_link": exit_link["link_id"],
                                        "route_meters": at, "continuity_group": maneuver["continuityGroup"],
                                        "official_reference": review["official_reference"]})
        return {"source_row": source_id, "status": "verified" if applied else "uncertain" if options else "unconfirmed",
                "direction_code": sign["direction_code"], "route_direction": ROUTE_DIRECTION.get(sign["direction_code"]),
                "candidates": [asdict(item) for item in options[:8]], "classifications": classifications,
                "verified_applications": applied, "guidance_eligible": bool(applied), "source": self.index.metadata}

    def direction_sign(self, source_id):
        sign = self.index.get("direction", source_id)
        if sign is None:
            return {"source_row": source_id, "status": "unconfirmed", "guidance_eligible": False}
        point = from_wkb(sign["geom"])
        expected = {"101", "106"}
        radius = 180 if sign["kind"] in ("junction", "advance_direction", "road_name_advance") else 100
        options = []
        for node in self.index.near("nodes", point, radius):
            if node["kind"] not in expected:
                continue
            offset = point.distance(from_wkb(node["geom"]))
            if offset > radius:
                continue
            arms = list(self.index.connection.execute(
                "SELECT source_id,from_node,to_node,kind FROM links WHERE (from_node=? OR to_node=?) AND use_code='0'",
                (node["source_id"], node["source_id"]),
            ))
            others = {arm["from_node"] if arm["to_node"] == node["source_id"] else arm["to_node"] for arm in arms}
            if len(others) < 2 or (sign["kind"] == "junction" and node["kind"] == "101" and len(others) < 3):
                continue
            options.append({"node_id": node["source_id"], "offset": offset, "adjacent_nodes": len(others),
                            "link_ids": [arm["source_id"] for arm in arms]})
        options.sort(key=lambda item: (item["offset"] + 12 * (item["adjacent_nodes"] == 2), item["node_id"]))
        return {"source_row": source_id, "status": "uncertain" if options else "unconfirmed", "kind": sign["kind"],
                "candidates": options[:8], "guidance_eligible": False, "source": self.index.metadata}
