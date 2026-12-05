"""Read-only nationwide road preprocessing. Run with Python 3.13 or 3.14."""

import argparse
from collections import Counter
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import re
from uuid import uuid4

import geopandas as gpd
import numpy as np
import pandas as pd
import pyogrio

from sign_rules import direction_type, safety_classifications

REGIONS = {
    "서울": "서울특별시", "부산": "부산광역시", "대구": "대구광역시", "인천": "인천광역시",
    "광주": "광주광역시", "대전": "대전광역시", "울산": "울산광역시", "세종": "세종특별자치시",
    "경기": "경기도", "강원": "강원특별자치도", "충북": "충청북도", "충남": "충청남도",
    "전북": "전북특별자치도", "전남": "전라남도", "경북": "경상북도", "경남": "경상남도",
    "제주": "제주특별자치도",
}
REGION_NAMES = {name: name for name in REGIONS.values()} | {
    "강원도": "강원특별자치도", "전라북도": "전북특별자치도", "제주도": "제주특별자치도",
    "전남광주통합특별시": "전남광주통합특별시", "광주특별시": "전남광주통합특별시",
} | REGIONS
REPORT_REGIONS = (*REGIONS.values(), "전남광주통합특별시")

# Local official construction standard, sections 4.1, 5.2 and 5.3.
REGION_PREFIXES = {
    "서울": range(100, 125), "부산": range(130, 146), "대구": range(150, 158),
    "인천": (163, 164, 165, *range(167, 175)), "광주": range(175, 180),
    "대전": range(183, 188), "울산": range(192, 197), "세종": (413,),
    "경기": (*range(200, 210), *range(213, 228), *range(229, 246)), "강원": range(250, 268),
    "충북": range(270, 285), "충남": range(286, 303), "전북": range(305, 320),
    "전남": range(324, 346), "경북": range(350, 374),
    "경남": (381, *range(383, 399), *range(414, 419)), "제주": (405, 406),
}
PREFIX_TO_REGION = {str(prefix): REGIONS[region] for region, prefixes in REGION_PREFIXES.items() for prefix in prefixes}
ROAD_RANK = dict(zip(
    ("101", "102", "103", "104", "105", "106", "107", "108"),
    ("고속국도", "도시고속국도", "일반국도", "특별·광역시도", "국가지원지방도", "지방도", "시·군도", "기타"),
    strict=True,
))
ROAD_TYPE = {"000": "일반도로", "001": "고가차도", "002": "지하차도", "003": "교량", "004": "터널"}
CONNECT = {"0": "연결로 없음", "1": "연결로 있음"}
TURN_TYPE = {
    "001": "비보호회전", "002": "버스만 회전", "003": "회전금지",
    "011": "유턴 유형", "012": "P턴 유형", "101": "좌회전금지", "102": "직진금지", "103": "우회전금지",
}
TURN_OPER = {"0": "전일제", "1": "시간제"}
NODE_TYPE = {"101": "교차로 시·종점", "102": "도로 시·종점", "103": "속성변화점", "104": "도로시설물",
             "105": "행정경계", "106": "연결로 접속부", "107": "최소 노드 배치점", "109": "기타"}
LINK_FIELDS = {
    "LINK_ID": "link_id", "F_NODE": "from_node", "T_NODE": "to_node", "LANES": "lanes",
    "ROAD_RANK": "road_rank_code", "ROAD_TYPE": "road_type_code", "ROAD_NO": "road_number",
    "ROAD_NAME": "road_name", "ROAD_USE": "road_use_code", "MULTI_LINK": "multi_link_code",
    "CONNECT": "connector_code", "MAX_SPD": "speed_limit_kph", "LENGTH": "length_m",
    "REST_VEH": "restricted_vehicle_code", "REST_W": "restricted_weight_raw", "REST_H": "restricted_height_raw",
    "UPDATEDATE": "updated_at_raw", "REMARK": "remark", "HIST_TYPE": "history_type",
    "HISTREMARK": "history_remark", "C-ITS": "c_its_raw",
}
NODE_FIELDS = {
    "NODE_ID": "node_id", "NODE_TYPE": "node_type_code", "NODE_NAME": "node_name",
    "TURN_P": "turn_presence_code", "UPDATEDATE": "updated_at_raw", "REMARK": "remark",
    "HIST_TYPE": "history_type", "HISTREMARK": "history_remark",
}
MULTI_FIELDS = {
    "LINK_ID": "link_id", "MULTI_ID": "attribute_sequence", "ROAD_RANK": "road_rank_code",
    "ROAD_TYPE": "road_type_code", "ROAD_NO": "road_number", "ROAD_NAME": "road_name", "REMARK": "remark",
}
TURN_FIELDS = {
    "NODE_ID": "node_id", "TURN_ID": "turn_sequence", "ST_LINK": "incoming_link_id",
    "ED_LINK": "outgoing_link_id", "TURN_TYPE": "turn_type_code", "TURN_OPER": "turn_operation_code",
    "REMARK": "remark",
}


def fingerprint(path):
    with path.open("rb") as stream:
        digest = hashlib.file_digest(stream, "sha256").hexdigest()
    return {"path": str(path), "bytes": path.stat().st_size, "sha256": digest}


def only(paths, name):
    found = sorted(set(paths))
    if len(found) != 1:
        raise ValueError(f"{name}: expected one source, found {found}")
    return found[0]


def read_csv(path):
    for encoding in ("utf-8-sig", "cp949"):
        try:
            frame = pd.read_csv(path, encoding=encoding, dtype="string", keep_default_na=False)
            return frame.apply(lambda col: col.str.strip().replace("", pd.NA)), encoding
        except UnicodeDecodeError:
            continue
    raise ValueError(f"Unsupported CSV encoding: {path}")


def clean(frame, renames):
    missing = set(renames).difference(frame.columns)
    if missing:
        raise ValueError(f"Missing source columns: {sorted(missing)}")
    return frame[list(renames)].rename(columns=renames).apply(
        lambda col: col.astype("string").str.strip().replace("", pd.NA),
    )


def counts(values):
    return {str(key): int(value) for key, value in values.fillna("<missing>").value_counts().items()}


def apply_codes(frame, pairs, observations):
    for name, book in pairs.items():
        frame[name.replace("_code", "_label")] = frame[name].map(book).astype("string")
        observations.setdefault(name, Counter()).update(counts(frame[name]))
        unrecognized = frame[name].where(frame[name].notna() & ~frame[name].isin(book)).dropna()
        observations.setdefault(f"{name}_unmapped", Counter()).update(counts(unrecognized))


def numeric(frame, col, integral=False, minimum=0):
    values = pd.to_numeric(frame[col], errors="coerce")
    valid = np.isfinite(values) & (values >= minimum)
    if integral:
        valid &= values.mod(1).eq(0)
    raw = frame[col]
    frame[col] = values.where(valid).astype("Int64" if integral else "Float64")
    return int((raw.notna() & frame[col].isna()).sum())


def read_dbf(path, fields):
    return clean(pyogrio.read_dataframe(path, encoding="CP949", columns=list(fields)), fields)


def geometry_ok(frame, shape_types):
    geom = frame.geometry
    bounds = geom.bounds
    return (geom.notna() & ~geom.is_empty & geom.is_valid & geom.geom_type.isin(shape_types)
            & np.isfinite(bounds).all(axis=1) & bounds.minx.ge(124) & bounds.maxx.le(132)
            & bounds.miny.ge(32) & bounds.maxy.le(40))


def process_shape(path, output, batch_size, fields, key, node_ids=None, referenced=None):
    # Attribute-only pass isolates every ambiguous ID, including across batches.
    identifiers = pyogrio.read_dataframe(path, columns=[next(iter(fields))], encoding="CP949", read_geometry=False)
    id_values = identifiers.iloc[:, 0].astype("string").str.strip()
    ambiguous = set(id_values[id_values.duplicated(keep=False)].dropna())
    del identifiers, id_values
    (output / path.stem.lower()).mkdir()
    totals, missing, prefixes, region_counts, code_counts = Counter(), Counter(), Counter(), Counter(), {}
    ids, endpoints, multi_ids = set(), {}, set()
    reject_path = output / f"{path.stem.lower()}_rejected.csv"
    with pyogrio.open_arrow(path, columns=list(fields), encoding="CP949", use_pyarrow=True,
                           batch_size=batch_size, return_fids=True) as (meta, reader):
        for index, batch in enumerate(reader):
            table = batch.to_pandas()
            frame = clean(table, fields)
            frame["source_fid"] = table[meta["fid_column"]]
            geom_column = meta["geometry_name"] or "wkb_geometry"
            geo = gpd.GeoDataFrame(frame, geometry=gpd.GeoSeries.from_wkb(
                table[geom_column], crs=meta["crs"], on_invalid="ignore",
            )).to_crs(4326)
            totals["rows"] += len(geo)
            missing.update({k: int(v) for k, v in frame[list(fields.values())].isna().sum().items()})
            reason = pd.Series(pd.NA, index=geo.index, dtype="string")
            if node_ids is None:
                pairs = {"node_type_code": NODE_TYPE, "turn_presence_code": {"0": "없음", "1": "있음"}}
                shape_types = ("Point",)
            else:
                pairs = {
                    "road_rank_code": ROAD_RANK, "road_type_code": ROAD_TYPE, "connector_code": CONNECT,
                    "road_use_code": {"0": "사용", "1": "미사용"},
                    "multi_link_code": {"0": "독립구간", "1": "중용구간"},
                }
                shape_types = ("LineString", "MultiLineString")
                for col, integer in (("lanes", True), ("length_m", False), ("speed_limit_kph", True)):
                    totals[f"invalid_{col}"] += numeric(geo, col, integer, minimum=1 if integer else 0)
                reason.loc[~geo.from_node.isin(node_ids) | ~geo.to_node.isin(node_ids)] = "unresolved_node"
            apply_codes(geo, pairs, code_counts)
            reason.loc[~geometry_ok(geo, shape_types)] = "invalid_geometry_or_bounds"
            reason.loc[geo[key].isin(ambiguous)] = "ambiguous_duplicate_id"
            reason.loc[geo[key].isna()] = "missing_id"
            rejects = geo.loc[reason.notna(), ["source_fid", key]].assign(reason=reason.dropna())
            rejects.to_csv(reject_path, mode="a", header=index == 0, index=False, encoding="utf-8")
            totals.update(counts(rejects.reason))
            valid = geo.loc[reason.isna()].copy()
            valid["code_label_basis"] = "local_official_construction_standard"
            id_prefix = valid[key].str[:3]
            valid["region_from_identifier"] = id_prefix.map(PREFIX_TO_REGION).astype("string")
            totals["output"] += len(valid)
            prefixes.update(counts(id_prefix))
            region_counts.update(counts(valid.region_from_identifier))
            ids.update(valid[key])
            if node_ids is not None:
                selected = valid.loc[valid[key].isin(referenced), [key, "from_node", "to_node"]]
                endpoints.update((link, (start, end)) for link, start, end in selected.itertuples(index=False, name=None))
                multi_ids.update(valid.loc[valid.multi_link_code.eq("1"), key])
            if not valid.empty:
                valid.to_parquet(output / path.stem.lower() / f"part-{index:04d}.parquet", index=False)
    return ids, endpoints, multi_ids, {
        "counts": totals, "missing": missing, "source_columns": list(fields),
        "code_counts": code_counts, "id_prefix_counts": prefixes, "source_crs": meta["crs"],
        "region_from_identifier": region_counts,
        "duplicate_ids": len(ambiguous),
    }


def process_associations(multi, turns, link_ids, endpoints, multi_ids, output):
    multi_dup = multi.duplicated(["link_id", "attribute_sequence"], keep=False)
    turn_dup = turns.duplicated(["node_id", "turn_sequence"], keep=False)
    multi["association_status"] = pd.Series(np.select(
        [multi.link_id.isna() | multi.attribute_sequence.isna(), multi_dup, ~multi.link_id.isin(link_ids),
         ~multi.link_id.isin(multi_ids)],
        ["missing_key", "ambiguous_key", "unresolved_link", "link_multi_flag_not_set"], default="matched",
    ), dtype="string")
    from_nodes = {link: start for link, (start, _) in endpoints.items()}
    to_nodes = {link: end for link, (_, end) in endpoints.items()}
    incoming = turns.incoming_link_id.map(to_nodes).astype("string")
    outgoing = turns.outgoing_link_id.map(from_nodes).astype("string")
    turns["incoming_terminal_node_id"] = incoming
    turns["outgoing_start_node_id"] = outgoing
    matching = incoming.eq(turns.node_id) & outgoing.eq(turns.node_id)
    # The official 10-digit identifier ends in a two-digit extension.
    # A shared base identifies related nodes, without proving a turn path.
    base = turns.node_id.str[:8]
    same_junction = np.logical_and.reduce([
        values.str.fullmatch(r"\d{10}", na=False).to_numpy(dtype=bool)
        for values in (turns.node_id, incoming, outgoing)
    ] + [values.str[:8].eq(base).to_numpy(dtype=bool, na_value=False) for values in (incoming, outgoing)])
    turns["association_status"] = pd.Series(np.select(
        [turns.node_id.isna() | turns.turn_sequence.isna(), turn_dup, incoming.isna() | outgoing.isna(),
         matching.fillna(False), same_junction],
        ["missing_key", "ambiguous_key", "unresolved_link", "matched", "shared_base_junction"],
        default="direction_mismatch",
    ), dtype="string")
    summaries = {}
    for name, frame, pairs in (
        ("multilink", multi, {"road_rank_code": ROAD_RANK, "road_type_code": ROAD_TYPE}),
        ("turninfo", turns, {"turn_type_code": TURN_TYPE, "turn_operation_code": TURN_OPER}),
    ):
        observed = {}
        apply_codes(frame, pairs, observed)
        frame["code_label_basis"] = "local_official_construction_standard"
        frame.to_parquet(output / f"{name}.parquet", index=False)
        summaries[name] = {"rows": len(frame), "columns": list(frame.columns), "code_counts": observed,
                           "association_status": counts(frame.association_status)}
    summaries["missing_multilink_for_flagged_links"] = len(multi_ids.difference(multi.link_id.dropna()))
    return summaries


def locate_signs(frame, longitude, latitude):
    x = pd.to_numeric(frame[longitude], errors="coerce").astype("Float64")
    y = pd.to_numeric(frame[latitude], errors="coerce").astype("Float64")
    valid = (x.between(124, 132) & y.between(32, 40)).fillna(False)
    swapped = (y.between(124, 132) & x.between(32, 40)).fillna(False)
    frame["coordinate_status"] = pd.Series(np.select(
        [valid, swapped, frame[longitude].isna() | frame[latitude].isna()],
        ["plausible_degree_pair", "possible_swapped_axes", "missing"], default="invalid_or_outside_bounds",
    ), dtype="string")
    frame["longitude"] = x.where(valid)
    frame["latitude"] = y.where(valid)
    geo = gpd.GeoDataFrame(frame, geometry=gpd.points_from_xy(x.fillna(0), y.fillna(0), crs=4326))
    geo.loc[~valid, "geometry"] = None
    return geo


def csv_audit(path, frame, encoding):
    return {
        "source": fingerprint(path), "encoding": encoding, "rows": len(frame), "columns": list(frame.columns),
        "missing": {name: int(value) for name, value in frame.isna().sum().items()},
        "exact_duplicate_rows": int(frame.duplicated().sum()),
    }


def regional_counts(region):
    sizes = counts(region)
    return {name: sizes.pop(name, 0) for name in REPORT_REGIONS} | {"unknown": sizes.get("<missing>", 0)}


def process_safety(path, output):
    frame, encoding = read_csv(path)
    audit = csv_audit(path, frame, encoding)
    source = frame.drop_duplicates().copy()
    geo = locate_signs(source, "경도", "위도")
    addresses = geo["소재지도로명주소"].fillna("").str.split().str[0].map(REGION_NAMES)
    lots = geo["소재지지번주소"].fillna("").str.split().str[0].map(REGION_NAMES)
    geo["region_from_address"] = addresses.fillna(lots).astype("string")
    geo["source_row"] = geo.index + 2
    identity = ["제공기관코드", "안전표지일련번호"]
    geo["duplicate_identity"] = geo[identity].notna().all(axis=1) & geo.duplicated(identity, keep=False)
    evidence = []
    for row, code, description, agency in geo[["source_row", "안전표지종별일련번호", "안전표지설명", "제공기관코드"]].fillna("").itertuples(index=False, name=None):
        for kind, status in safety_classifications(code, description):
            evidence.append((row, kind, status, code, description, agency))
    classes = pd.DataFrame(evidence, columns=["source_row", "category", "evidence_status", "raw_code", "description", "agency_code"])
    classes["verified_for_driving"] = False  # Direction and approach link have not been validated.
    classes.to_parquet(output / "safety_sign_classes.parquet", index=False)
    dated = pd.to_datetime(frame["데이터기준일자"], format="%Y-%m-%d", errors="coerce")
    audit.update({
        "output_rows": len(geo), "coordinates": counts(geo.coordinate_status),
        "region_from_address": regional_counts(geo.region_from_address),
        "region_with_coordinates": regional_counts(geo.loc[geo.geometry.notna(), "region_from_address"]),
        "providers": counts(frame["제공기관명"]), "provider_codes": counts(frame["제공기관코드"]),
        "data_date_range": [str(dated.min().date()), str(dated.max().date())],
        "invalid_or_missing_data_date": int(dated.isna().sum()),
        "duplicate_identity_rows": int(geo.duplicate_identity.sum()),
        "classification_counts": {kind: counts(group.evidence_status) for kind, group in classes.groupby("category")},
        "matches_portal_50000_grid_record_limit": len(frame) == 50_000,
        "source_coverage_complete": None,
    })
    geo.to_parquet(output / "safety_signs.parquet", index=False)
    return audit


def process_direction(path, seoul, output):
    frame, encoding = read_csv(path)
    audit = csv_audit(path, frame, encoding)
    geo = locate_signs(frame.drop_duplicates().copy(), "경도", "위도")
    geo["source_row"] = geo.index + 2
    geo["sign_type"] = geo["표지종별"].fillna("").map(direction_type).astype("string")
    geo["duplicate_identity"] = geo["표지일련번호"].notna() & geo["표지일련번호"].duplicated(keep=False)
    photos = [column for column in geo if re.fullmatch(r"(?:근거리|원거리)사진\d+", column)]
    refs = geo[photos].stack().dropna()
    urls = refs.str.match(r"(?i)^https?://")
    attachments = [item for item in path.parent.rglob("*")
                   if item.is_file() and item.suffix.lower() in {".jpg", ".jpeg", ".png", ".gif", ".bmp", ".zip"}]
    geo["photo_content_verified"] = False
    geo["destination_name"] = pd.Series(pd.NA, index=geo.index, dtype="string")
    geo["lane_direction"] = pd.Series(pd.NA, index=geo.index, dtype="string")
    audit.update({
        "output_rows": len(geo), "coordinates": counts(geo.coordinate_status), "types": counts(geo.sign_type),
        "source_types": counts(geo["표지종별"]), "duplicate_identity_rows": int(geo.duplicate_identity.sum()),
        "photo_references": len(refs), "photo_http_urls": int(urls.sum()),
        "photo_non_url_references": int((~urls).sum()), "local_image_or_archive_files": len(attachments),
        "photo_filename_like_references": int(refs.str.contains(
            r"\.(?:jpg|jpeg|png|gif|bmp|tiff?|webp|pdf)(?:[?#].*)?$", case=False,
        ).sum()),
        "photos_opened": 0,
        "regional_coverage": "no administrative area field; see separate Seoul key comparison",
        "source_bounds_of_accepted_points": [float(v) if np.isfinite(v) else None for v in geo.total_bounds],
    })
    if seoul:
        local, local_encoding = read_csv(seoul)
        key = "표지일련번호"
        matches = local[key].notna() & local[key].isin(geo[key].dropna())
        comparison = csv_audit(seoul, local, local_encoding)
        comparison_columns = [key, "표지종별", "경도", "위도"]
        comparable_local = local[comparison_columns].copy()
        comparable_national = geo[comparison_columns].copy()
        for comparison_frame in (comparable_local, comparable_national):
            for coordinate in ("경도", "위도"):
                comparison_frame[coordinate] = pd.to_numeric(comparison_frame[coordinate], errors="coerce")
        comparable_local = comparable_local.dropna()
        comparable_national = comparable_national.dropna()
        locality_keys = comparable_local.drop_duplicates()
        tagged = comparable_national.reset_index().merge(locality_keys, on=comparison_columns)
        comparable_national = comparable_national.drop_duplicates()
        same = comparable_local.reset_index().merge(comparable_national, on=comparison_columns).set_index("index")
        confirmed = local.index.isin(same.index)
        geo["seoul_inventory_key_match"] = geo.index.isin(tagged["index"])
        review = local.loc[~confirmed].copy()
        review["comparison_status"] = np.where(matches.loc[review.index], "same_id_needs_review", "id_not_in_national")
        review.to_parquet(output / "seoul_signs_review.parquet", index=False)
        comparison.update({"id_matches": int(matches.sum()), "unmatched_rows": int((~matches).sum()),
                           "same_identifier_type_and_coordinates": int(confirmed.sum()), "review_rows": len(review),
                           "national_matching_rows": int(geo.seoul_inventory_key_match.sum())})
        audit["seoul_comparison"] = comparison
    else:
        audit["seoul_comparison"] = "source not found"
    geo.to_parquet(output / "direction_signs.parquet", index=False)
    return audit


def write_json(path, data):
    path.write_text(json.dumps(data, indent=2, ensure_ascii=False, allow_nan=False) + "\n", encoding="utf-8")


def write_regional_coverage(output, report):
    region_rows = []
    for region, count in report["safety"]["region_from_address"].items():
        source_region = "<missing>" if region == "unknown" else region
        region_rows.append({"region": region, "safety_address_count": count,
                            "safety_address_with_coordinate_count": report["safety"]["region_with_coordinates"].get(region, 0),
                            "nodelink_nodes_by_identifier": report["nodes"]["region_from_identifier"].get(source_region, 0),
                            "nodelink_links_by_identifier": report["links"]["region_from_identifier"].get(source_region, 0),
                            "release_inventory_by_route_text": report["inventory"]["region_from_route_text"].get(region, 0)})
    pd.DataFrame(region_rows).to_csv(output / "regional_coverage.csv", index=False, encoding="utf-8-sig")


def run(raw, processed, batch_size):
    if processed.is_relative_to(raw) or raw.is_relative_to(processed):
        raise ValueError("Raw and processed paths must be disjoint")
    release = only((raw / name for name in ("nodelink_20261201", "[2026-12-01]NODELINKDATA")
                    if (raw / name).is_dir()), "2026-12-01 release directory")
    safety = only((raw / "road_safety_signs").glob("전국도로안전표지표준데이터.csv"), "safety CSV")
    direction = only((raw / "road_direction_signs").glob("전국 도로표지 속성파일(20250417).csv"), "direction CSV")
    seoul_name = "서울특별시 도로표지 설치현황(20250417).csv"
    seoul = next((path for path in (direction.parent / seoul_name, raw.parent / "backup" / seoul_name)
                  if path.is_file()), None)
    run_id = f"step08-{datetime.now(timezone.utc):%Y%m%dT%H%M%SZ}-{uuid4().hex[:8]}"
    processed.mkdir(parents=True, exist_ok=True)
    staging = processed / f".{run_id}.partial"
    staging.mkdir()
    source_files = sorted(path for path in release.iterdir() if path.is_file())
    inputs = [fingerprint(path) for path in source_files]
    print("Processing source CSVs", flush=True)
    report = {"release": release.name, "source_files": inputs, "output_crs": "EPSG:4326",
              "csv_coordinate_crs": "longitude/latitude assigned EPSG:4326 for analysis; original datum unconfirmed",
              "vms": "deferred: facility inventory, not live traffic"}
    report["safety"] = process_safety(safety, staging)
    report["direction"] = process_direction(direction, seoul, staging)
    if isinstance(report["direction"]["seoul_comparison"], dict):
        report["direction"]["regional_coverage"] = {
            "서울특별시": report["direction"]["seoul_comparison"]["national_matching_rows"],
            "not_region_assigned": report["direction"]["output_rows"]
            - report["direction"]["seoul_comparison"]["national_matching_rows"],
        }
    inventory, encoding = read_csv(release / "내역서.csv")
    report["inventory"] = csv_audit(release / "내역서.csv", inventory, encoding)
    report["inventory"]["scope"] = "release change list; not a census of total network coverage"
    inventory_regions = inventory["노선명"].str.extract(
        "(" + "|".join(sorted(REGION_NAMES, key=len, reverse=True)) + r")(?=\s)", expand=False,
    ).map(REGION_NAMES)
    report["inventory"]["region_from_route_text"] = regional_counts(inventory_regions)
    inventory.to_parquet(staging / "release_inventory.parquet", index=False)
    multi = read_dbf(release / "MULTILINK.dbf", MULTI_FIELDS)
    turns = read_dbf(release / "TURNINFO.dbf", TURN_FIELDS)
    referenced = set(turns.incoming_link_id.dropna()) | set(turns.outgoing_link_id.dropna())
    print("Processing nodes", flush=True)
    node_ids, _, _, report["nodes"] = process_shape(
        release / "MOCT_NODE.shp", staging, batch_size, NODE_FIELDS, "node_id",
    )
    print("Processing links", flush=True)
    link_ids, endpoints, multi_ids, report["links"] = process_shape(
        release / "MOCT_LINK.shp", staging, batch_size, LINK_FIELDS, "link_id", node_ids, referenced,
    )
    report["associations"] = process_associations(multi, turns, link_ids, endpoints, multi_ids, staging)
    write_regional_coverage(staging, report)
    write_json(staging / "quality_report.json", report)
    # Publish a new immutable run only after all artifacts are complete.
    destination = processed / run_id
    staging.rename(destination)
    pointer = processed / f".{run_id}.json"
    write_json(pointer, {"run": run_id, "report": f"{run_id}/quality_report.json"})
    pointer.replace(processed / "step08_latest.json")
    print(destination, flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--raw", type=Path, default=Path("C:/EasyDrive/data/raw"))
    parser.add_argument("--processed", type=Path, default=Path("C:/EasyDrive/data/processed"))
    parser.add_argument("--batch-size", type=int, default=65_536)
    args = parser.parse_args()
    if args.batch_size < 1:
        parser.error("--batch-size must be positive")
    run(args.raw.resolve(), args.processed.resolve(), args.batch_size)


if __name__ == "__main__":
    main()
