"""Build public-road geometry test cases, without using live GPS or TMAP."""

import hashlib
import json
import math
from pathlib import Path
import sys
from contextlib import closing

from pyproj import Transformer
from shapely import from_wkb

from neon_poc02 import select_sample
from road_matching import RoadMatcher
from spatial_index import SpatialIndex

TO_WGS84 = Transformer.from_crs(5179, 4326, always_xy=True)
FACILITIES = {"000": 0, "001": 3, "002": 4, "003": 1, "004": 2}


def make_route(matcher, members, label, maneuver):
    segments, points, meters = [], [], 0
    for i, member in enumerate(members):
        source_id, _, _, name, _, kind, _, rank, _, _ = member
        line, oriented = matcher.link_shape(source_id)
        if line is None or not oriented or line.length < 30:
            return None
        coordinates = [{"lon": lon, "lat": lat} for lon, lat in map(lambda xy: TO_WGS84.transform(*xy),line.coords)]
        offsets = [meters]
        for previous,current in zip(line.coords,list(line.coords)[1:]):
            offsets.append(offsets[-1] + math.dist(previous,current))
        if i:
            points.append({"sequence": i, "continuityGroup":0, "distanceAlongRouteMeters":meters,
                "turn":{"maneuver":maneuver,"label":"fixture","verification":"documented"},
                "coordinates":coordinates[0],"code":101 if maneuver=="entrance" else 12})
        segments.append({"sequence":i,"continuityGroup":0,"vertexDistancesMeters":offsets,
          "distanceBasis":"geometry_estimate","coordinates":coordinates,"name":name,"description":None,
          "distanceMeters":line.length,"timeSeconds":line.length/10,"roadType":0 if rank=="101" else 1,
          "facilityType":FACILITIES.get(kind),"traffic":[]})
        meters+=line.length
    return {"id":hashlib.sha256(label.encode()).hexdigest(),"source":{"provider":"TMAP","option":3,
            "coordinateSystem":"WGS84","verification":"schema_validated"},"segments":segments,"points":points,
            "summaries":[{"option":3,"distanceMeters":meters,"timeSeconds":meters/10,"totalFare":None}]}


def reference(matcher, route):
    return {"route":route,"match":matcher.match_route(route),"merge":matcher.merge_context(route),
            "signs":matcher.signs_near_route(route)}


def main():
    p=Path("../data/processed/step09-roads.sqlite")
    with closing(SpatialIndex(p)) as index:
        data,_=select_sample(index.connection,p.parent/index.metadata["source_run"])
        matcher=RoadMatcher(index)
        incoming={}
        outgoing={}
        for link in data["links"]:
            if link[6]=="1":
                continue
            incoming.setdefault(link[2],[]).append(link)
            outgoing.setdefault(link[1],[]).append(link)
        casebook={}
        for source,kind,*_ in data["nodes"]:
            if kind!="106" or source not in incoming or source not in outgoing:
                continue
            for a in incoming[source][:2]:
                for b in outgoing[source][:2]:
                    if a[0]==b[0] or a[6]!="0" or b[6]!="0":
                        continue
                    route=make_route(matcher,[a,b],"merge", "entrance")
                    if route and matcher.merge_context(route):
                        casebook["merge"]=reference(matcher,route)
                        break
                if "merge" in casebook:
                    break
            if "merge" in casebook:
                break
        for item in data["links"][::20]:
            if not item[3] or item[5]!="000" or item[6]!="0":
                continue
            route=make_route(matcher,[item],"named","left")
            if route:
                case=reference(matcher,route)
                if case["match"]["samples"] and all(s["status"]=="verified" for s in case["match"]["samples"]):
                    casebook["named"]=case
                    break
        if set(casebook)!={"merge","named"}:
            raise ValueError("casebook coverage unavailable")
        by_id = {row[0]:row for row in data["links"] if row[6]=="0"}
        for row in data["turninfo"]:
            _,node,a,b,*args = row
            if args[-1]!="matched" or a not in by_id or b not in by_id:
                continue
            route=make_route(matcher,[by_id[a],by_id[b]],"turninfo","left")
            if route:
                case=reference(matcher,route)
                if any(turn["status"]=="verified" for turn in case["match"]["turn_records"]):
                    casebook["turninfo"]=case
                    break
        for _,key,*_ in data["multilink"]:
            if key not in by_id:
                continue
            route=make_route(matcher,[by_id[key]],"multilink","left")
            if route:
                case=reference(matcher,route)
                if any(s["status"]=="verified" and s["candidate"]["link_id"]==key for s in case["match"]["samples"]):
                    casebook["multilink"]=case
                    break
        for shape in data["safety"]:
            for candidate in matcher.candidates(from_wkb(shape[-1]), radius=60)[:3]:
                if candidate.link_id not in by_id:
                    continue
                route=make_route(matcher,[by_id[candidate.link_id]],"safety","left")
                if route:
                    case=reference(matcher,route)
                    if case["signs"]["safety"]["count"] and any(s["status"]=="verified" for s in case["match"]["samples"]):
                        casebook["safety"]=case
                        break
            if "safety" in casebook:
                break
        outside=json.loads(json.dumps(casebook["named"]["route"]))
        outside["id"]=hashlib.sha256(b"outside").hexdigest()
        outside["segments"][0]["coordinates"]=[{"lat":36.4,"lon":129.37},{"lat":36.4004,"lon":129.37}]
        casebook["outside"]=reference(matcher,outside)
        Path(sys.argv[1]).write_text(json.dumps(casebook,ensure_ascii=False),encoding="utf-8")


if __name__=="__main__":
    main()
