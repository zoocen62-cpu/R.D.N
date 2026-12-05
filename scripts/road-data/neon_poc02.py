"""Explicit, bounded sample import. Run with the existing road-data Python environment."""

import argparse
from collections import Counter
from contextlib import closing
import hashlib
import json
import os
from pathlib import Path
import statistics
import struct
import time
from urllib.parse import parse_qs, urlsplit, unquote

import pyarrow.parquet as pq
from shapely import from_wkb
from shapely.geometry import Point
from shapely.strtree import STRtree

from spatial_index import SpatialIndex, TO_METERS

SCHEMA = "rdn_poc02"
AREAS = {
    "seoul_dense": (126.978, 37.5665), "seoul_parallel_corridor": (127.048, 37.528),
    "gyeonggi_outer": (127.105, 37.354), "daejeon": (127.3845, 36.3504),
    "gwangju": (126.8526, 35.1595), "busan": (129.0756, 35.1796),
    "gangwon_mountain": (128.706, 37.687), "chungju": (127.926, 36.991),
    "jeonju": (127.148, 35.824), "jeju": (126.5312, 33.4996),
    "daegu": (128.6014, 35.8714),
}
GEO = ("nodes", "links", "safety", "direction")
COLUMNS = {
    "nodes": "source_id,kind,name,geom",
    "links": "source_id,from_node,to_node,name,road_number,kind,use_code,road_rank,connector_code,geom",
    "turninfo": "source_row,node_id,incoming_link_id,outgoing_link_id,turn_sequence,turn_type_code,turn_operation_code,association_status",
    "multilink": "source_row,link_id,attribute_sequence,road_rank_code,road_type_code,road_number,road_name,association_status",
    "safety": "source_id,name,road_number,direction_code,kind,description,duplicate_identity,source_date,geom",
    "direction": "source_id,kind,geom",
    "sign_classes": "source_row,sign_id,category,evidence_status",
    "metadata": "key,value",
}
DEFS = {
    "nodes": "source_id text NOT NULL,kind text,name text,geom geometry(Point,5179) NOT NULL",
    "links": "source_id text NOT NULL,from_node text NOT NULL,to_node text NOT NULL,name text,road_number text,kind text,use_code text,road_rank text,connector_code text,geom geometry(Geometry,5179) NOT NULL CHECK (GeometryType(geom) IN ('LINESTRING','MULTILINESTRING'))",
    "turninfo": "source_row integer NOT NULL,node_id text NOT NULL,incoming_link_id text NOT NULL,outgoing_link_id text NOT NULL,turn_sequence text,turn_type_code text,turn_operation_code text,association_status text",
    "multilink": "source_row integer NOT NULL,link_id text NOT NULL,attribute_sequence text,road_rank_code text,road_type_code text,road_number text,road_name text,association_status text",
    "safety": "source_id text NOT NULL,name text,road_number text,direction_code text,kind text,description text,duplicate_identity text,source_date text,geom geometry(Point,5179) NOT NULL",
    "direction": "source_id text NOT NULL,kind text,geom geometry(Point,5179) NOT NULL",
    "sign_classes": "source_row integer NOT NULL,sign_id text NOT NULL,category text,evidence_status text",
    "metadata": "key text NOT NULL,value text NOT NULL",
}
REFS = {
    "links": {"from_node": "nodes", "to_node": "nodes"},
    "turninfo": {"node_id": "nodes", "incoming_link_id": "links", "outgoing_link_id": "links"},
    "multilink": {"link_id": "links"},
    "sign_classes": {"sign_id": "safety"},
}


def parquet_rows(path, columns):
    files = sorted(path.glob("part-*.parquet")) if path.is_dir() else [path]
    for file in files:
        for batch in pq.ParquetFile(file).iter_batches(batch_size=32768, columns=columns):
            yield from batch.to_pylist()


def filtered_source(path, columns, predicate):
    return [(n, *(row[key] for key in columns))
            for n, row in enumerate(parquet_rows(path, columns), 1) if predicate(row)]


def select_sample(db, release):
    links = {}
    stats = {}
    for name, (lon, lat) in AREAS.items():
        x, y = TO_METERS.transform(lon, lat)
        rows = db.execute("""SELECT l.* FROM links_rtree r CROSS JOIN links l ON l.id=r.id
            WHERE r.minx <= ?+12000 AND r.maxx >= ?-12000 AND r.miny <= ?+12000 AND r.maxy >= ?-12000
            ORDER BY (r.minx/2+r.maxx/2-?)*(r.minx/2+r.maxx/2-?) +
                     (r.miny/2+r.maxy/2-?)*(r.miny/2+r.maxy/2-?), l.id LIMIT 1360""", (x,x,y,y,x,x,y,y)).fetchall()
        stats[name] = sum(row["source_id"] not in links for row in rows)
        links.update((row["source_id"], row) for row in rows)
    for kind in ("001", "002", "004"):
        for row in db.execute("SELECT * FROM links WHERE kind=? AND id % 7=0 ORDER BY id", (kind,)):
            if row["source_id"] not in links:
                links[row["source_id"]] = row
                stats[kind] = stats.get(kind, 0) + 1
            if stats.get(kind, 0) >= 225:
                break
    # Add both sides of existing turn records near the sample before closing over endpoint nodes.
    turns = list(db.execute("SELECT * FROM turns"))
    added = 0
    for turn in turns:
        if added >= 200:
            break
        a, b = turn["incoming_link_id"], turn["outgoing_link_id"]
        if (a in links) != (b in links):
            missing = b if a in links else a
            row = db.execute("SELECT * FROM links WHERE source_id=?", (missing,)).fetchone()
            if row:
                links[missing] = row
                added += 1
    stats["turn_neighbor_links"] = added
    nodes = {}
    errors = Counter()
    id_cache = {}
    for key, link in tuple(links.items()):
        pair = (link["from_node"], link["to_node"])
        for node in pair:
            if node not in id_cache:
                id_cache[node] = db.execute("SELECT * FROM nodes WHERE source_id=?", (node,)).fetchone()
        if not all(id_cache[node] is not None for node in pair):
            del links[key]
            errors["link_missing_endpoint_excluded"] += 1
            continue
        nodes.update((node,id_cache[node]) for node in pair)
    link_meta = {}
    profile = {}
    columns = ["link_id", "road_rank_code", "connector_code", "road_type_code", "geometry", "road_name"]
    for row in parquet_rows(release / "moct_link", columns):
        kind = row["road_type_code"]
        group = profile.setdefault(kind, [0,0,0])
        group[0] += 1
        group[1] += len(row["geometry"] or b"")
        group[2] += len((row["road_name"] or "").encode())
        if row["link_id"] in links:
            link_meta[row["link_id"]] = (row["road_rank_code"], row["connector_code"])
    if links.keys() != link_meta.keys():
        raise ValueError("Link attributes missing")
    tree = STRtree([from_wkb(row["geom"]) for row in links.values()])
    related = {}
    for table in ("safety","direction"):
        related[table] = [row for row in db.execute(f"SELECT * FROM {table}") if
                          len(tree.query(from_wkb(row["geom"]), predicate="dwithin", distance=60))]
    safety_keys = {row["source_id"] for row in related["safety"]}
    dates = {str(row["source_row"]):row["데이터기준일자"] for row in
             parquet_rows(release / "safety_signs.parquet", ["source_row","데이터기준일자"])
             if str(row["source_row"]) in safety_keys}
    turn_cols = COLUMNS["turninfo"].split(",")[1:]
    multi_cols = COLUMNS["multilink"].split(",")[1:]
    selected_turns = filtered_source(release / "turninfo.parquet", turn_cols,
        lambda row: row["incoming_link_id"] in links and row["outgoing_link_id"] in links and row["node_id"] in nodes)
    errors["turn_pairs_with_missing_sample_node"] = sum(t["incoming_link_id"] in links and t["outgoing_link_id"] in links
                                                        and t["node_id"] not in nodes for t in turns)
    excluded_geometry = {}
    data = {
        "nodes": [tuple(row[k] for k in ("source_id","kind","name","geom")) for row in nodes.values()],
        "links": [tuple(row[k] for k in ("source_id","from_node","to_node","name","road_number","kind","use_code"))
                  + link_meta[key] + (row["geom"],) for key,row in links.items()],
        "turninfo": selected_turns,
        "multilink": filtered_source(release / "multilink.parquet", multi_cols, lambda row: row["link_id"] in links),
        "safety": [tuple(row[k] for k in ("source_id","name","road_number","direction_code","kind","description","duplicate_identity"))
                   + (dates.get(row["source_id"]), row["geom"]) for row in related["safety"]],
        "direction": [(row["source_id"], row["kind"], row["geom"]) for row in related["direction"]],
        "sign_classes": [(i,*tuple(row)) for i,row in enumerate(db.execute(
            "SELECT source_row,category,evidence_status FROM classes ORDER BY rowid"),1) if row["source_row"] in safety_keys],
        "metadata": [("source_release",release.name),("crs","EPSG:5179"),("sign_matching","unverified"),
                     ("purpose","isolated representative sample"),("direction_inventory_reference","2025-04-17")],
    }
    for name in GEO:
        excluded_geometry[name] = sum(not from_wkb(row[-1]).is_valid for row in data[name])
    return data, {"strata_new_links":stats, "link_kind":dict(Counter(r[5] for r in data["links"])),
                  "link_rank":dict(Counter(r[7] for r in data["links"])), "connector":dict(Counter(r[8] for r in data["links"])),
                  "errors":dict(errors), "geometry_invalid":excluded_geometry, "national_kind_profile":profile,
                  "source_counts":{key:len(value) for key,value in data.items()},
                  "geometry_bytes":{key:sum(len(r[-1]) for r in data[key]) for key in GEO},
                  "sample_kind_profile":{kind:[sum(row[5]==kind for row in data["links"]),
                    sum(len(row[-1]) for row in data["links"] if row[5]==kind)] for kind in profile}}


def ewkb(raw):
    order = "<" if raw[0] == 1 else ">"
    kind = struct.unpack_from(order+"I", raw, 1)[0]
    return (raw[:1] + struct.pack(order+"II",kind | 0x20000000,5179) + raw[5:]).hex()


def snapshot(connection):
    database = connection.execute("SELECT pg_database_size(current_database())").fetchone()[0]
    rows = connection.execute("""SELECT c.relname, pg_table_size(c.oid), pg_indexes_size(c.oid),
        CASE WHEN c.reltoastrelid <> 0 THEN pg_total_relation_size(c.reltoastrelid) ELSE 0 END
        FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
        WHERE n.nspname=%s AND c.relkind='r' ORDER BY c.relname""", (SCHEMA,)).fetchall()
    return {"database_bytes":database,"relations":{name:{"heap_and_aux":heap-toast,"toast":toast,"indexes":ix}
            for name,heap,ix,toast in rows}}


def verify_rows(connection, data):
    report = {}
    for table, rows in data.items():
        columns = COLUMNS[table].split(",")
        values = ",".join(columns[:-1]+["ST_AsBinary(geom,'NDR')"]) if table in GEO else COLUMNS[table]
        loaded = connection.execute(f"SELECT {values} FROM {SCHEMA}.{table}").fetchall()
        def normalized(records):
            return Counter(tuple(None if x is None else bytes(x) if isinstance(x,(bytes,memoryview)) else str(x)
                                 for x in row) for row in records)
        same = normalized(rows) == normalized(loaded)
        metric = {"count":len(loaded),"exact_source_rows":same,
                  "nulls":dict(zip(columns,(sum(r[i] is None for r in loaded) for i in range(len(columns))),strict=True))}
        if table in GEO:
            metric["invalid_or_wrong_srid"],metric["geometry_column_bytes"] = connection.execute(
                f"SELECT count(*) FILTER (WHERE NOT ST_IsValid(geom) OR ST_SRID(geom)<>5179), sum(pg_column_size(geom)) FROM {SCHEMA}.{table}").fetchone()
        if not same:
            raise ValueError(f"Source row mismatch: {table}")
        report[table] = metric
    report["turn_topology"] = dict(connection.execute(f"""SELECT t.association_status,count(*) FILTER
        (WHERE a.to_node=t.node_id AND b.from_node=t.node_id)
        FROM {SCHEMA}.turninfo t JOIN {SCHEMA}.links a ON t.incoming_link_id=a.source_id
        JOIN {SCHEMA}.links b ON t.outgoing_link_id=b.source_id GROUP BY 1""").fetchall())
    return report


def spatial_check(connection, db, data):
    probes = []
    for start in range(3):
        for offset in range(100):
            shape = from_wkb(data["links"][(start*100+offset)*len(data["links"])//300][-1])
            point = shape.interpolate(.5,normalized=True)
            probes.append((len(probes),point.x,point.y))
    identifiers = {row[0] for row in data["links"]}
    query = f"""WITH probes AS (SELECT (p->>0)::int AS id,
       ST_SetSRID(ST_MakePoint((p->>1)::float8,(p->>2)::float8),5179) pt
       FROM jsonb_array_elements(%s::jsonb) p)
       SELECT p.id,l.source_id FROM probes p JOIN {SCHEMA}.links l ON ST_DWithin(l.geom,p.pt,40)"""
    payload = (json.dumps(probes),)
    sqlite_times,pg_times = [],[]
    for _ in range(3):
        begin = time.perf_counter()
        sqlite_pairs = set()
        for index,x,y in probes:
            for key,wkb in db.execute("""SELECT l.source_id,l.geom FROM links_rtree r CROSS JOIN links l ON l.id=r.id
              WHERE r.minx<=? AND r.maxx>=? AND r.miny<=? AND r.maxy>=?""",(x+40,x-40,y+40,y-40)):
                if key in identifiers:
                    if from_wkb(wkb).distance(Point(x,y)) <= 40:
                        sqlite_pairs.add((index,key))
        sqlite_times.append((time.perf_counter()-begin)*1000)
        begin = time.perf_counter()
        pg_pairs = set(connection.execute(query,payload).fetchall())
        pg_times.append((time.perf_counter()-begin)*1000)
    plan = connection.execute("EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) "+query,payload).fetchone()[0][0]
    def indexes(node):
        return ([node["Index Name"]] if "Index Name" in node else []) + [x for child in node.get("Plans", []) for x in indexes(child)]
    functions = connection.execute(f"""WITH line AS (SELECT ST_SetSRID(ST_MakeLine(ST_MakePoint(0,0),ST_MakePoint(100,0)),5179) g),
      point AS (SELECT ST_SetSRID(ST_MakePoint(25,5),5179) p)
      SELECT ST_Distance(g,p), ST_Intersects(g,ST_Translate(p,0,-5)), ST_LineLocatePoint(g,p),
      ST_Distance(ST_ClosestPoint(g,p),p), ST_Azimuth(ST_StartPoint(g),ST_EndPoint(g)),
      (SELECT count(*) FROM {SCHEMA}.nodes n JOIN (SELECT geom FROM {SCHEMA}.nodes LIMIT 1) a
        ON ST_DWithin(a.geom,n.geom,100)),
      (SELECT count(*) FROM {SCHEMA}.safety s JOIN (SELECT geom FROM {SCHEMA}.safety LIMIT 1) b
        ON ST_DWithin(b.geom,s.geom,100)) FROM line,point""").fetchone()
    return {"pairs":len(pg_pairs),"missing_vs_sqlite":len(sqlite_pairs-pg_pairs),"extra_vs_sqlite":len(pg_pairs-sqlite_pairs),
            "sqlite_ms":sqlite_times,"postgres_ms":pg_times,"sqlite_median_ms":statistics.median(sqlite_times),
            "postgres_median_ms":statistics.median(pg_times),"server_execution_ms":plan.get("Execution Time"),
            "indexes":sorted(set(indexes(plan["Plan"]))),"geometry_functions_and_nodes_safety_counts":functions}


def load(db, data):
    import psycopg
    dsn = os.environ["DATABASE_URL_UNPOOLED"]
    url = urlsplit(dsn)
    settings = parse_qs(url.query)
    if ("ap-southeast-1" not in url.hostname or not url.hostname.endswith(".neon.tech")
        or url.hostname.split(".")[0].endswith("-pooler") or unquote(url.path) != "/easydrive"
        or unquote(url.username) != "easydrive_owner" or settings.get("channel_binding") != ["require"]
        or settings.get("sslmode",[None])[0] not in ("require","verify-ca","verify-full")):
        raise ValueError("Direct target guard")
    with psycopg.connect(dsn,connect_timeout=12,application_name="rdn_poc02") as c:
        sql_db, role, pg, postgis = c.execute("SELECT current_database(), current_user, current_setting('server_version_num'), postgis_lib_version()").fetchone()
        if (sql_db,role) != ("easydrive","easydrive_owner") or not pg.startswith("17") or postgis != "3.5.7":
            raise ValueError("Database identity guard")
        c.execute("SET LOCAL statement_timeout = '60s'")
        c.execute("SET LOCAL lock_timeout = '5s'")
        c.execute("SET LOCAL idle_in_transaction_session_timeout = '90s'")
        stages = {}
        def measure(label):
            stages[label] = current = snapshot(c)
            if current["database_bytes"] >= 100_000_000:
                raise ValueError("Sample storage guard")
        measure("before")
        c.execute(f"CREATE SCHEMA {SCHEMA}")
        for table,d in DEFS.items():
            c.execute(f"CREATE TABLE {SCHEMA}.{table} ({d})")
            with c.cursor().copy(f"COPY {SCHEMA}.{table} ({COLUMNS[table]}) FROM STDIN") as copy:
                for row in data[table]:
                    copy.write_row((*row[:-1],ewkb(row[-1])) if table in GEO else row)
        measure("after_heap")
        for table in DEFS:
            key = "key" if table=="metadata" else "source_id" if table in GEO else "source_row"
            c.execute(f"ALTER TABLE {SCHEMA}.{table} ADD PRIMARY KEY ({key})")
        for table,refs in REFS.items():
            for field, parent in refs.items():
                c.execute(f"ALTER TABLE {SCHEMA}.{table} ADD FOREIGN KEY ({field}) REFERENCES {SCHEMA}.{parent}(source_id)")
        for table,name,cols in [("links","links_from_node","from_node"),("links","links_to_node","to_node"),
            ("turninfo","turninfo_pair","incoming_link_id,outgoing_link_id"),("multilink","multilink_link","link_id"),
            ("sign_classes","sign_classes_sign","sign_id")]:
            c.execute(f"CREATE INDEX {name} ON {SCHEMA}.{table} ({cols})")
        measure("after_btree")
        for table in ("links","safety","direction"):
            c.execute(f"CREATE INDEX {table}_geom_gist ON {SCHEMA}.{table} USING gist (geom)")
        measure("after_gist")
        for table in DEFS:
            c.execute(f"ANALYZE {SCHEMA}.{table}")
        rows = verify_rows(c,data)
        spatial = spatial_check(c,db,data)
        measure("after_analyze_and_validation")
        ix = c.execute("""SELECT t.relname,i.relname,am.amname,pg_relation_size(i.oid)
          FROM pg_index ix JOIN pg_class i ON i.oid=ix.indexrelid JOIN pg_class t ON t.oid=ix.indrelid
          JOIN pg_am am ON am.oid=i.relam JOIN pg_namespace n ON n.oid=t.relnamespace WHERE n.nspname=%s ORDER BY 1,2""", (SCHEMA,)).fetchall()
        if spatial["missing_vs_sqlite"] or spatial["extra_vs_sqlite"]:
            raise ValueError("Spatial result disagreement")
        return {"confirmed":True,"postgres":pg,"postgis":postgis,"stages":stages,"rows":rows,"spatial":spatial,"indexes":ix}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--load-approved-sample", action="store_true")
    parser.add_argument("--report", type=Path, required=True)
    args = parser.parse_args()
    path = Path("../data/processed/step09-roads.sqlite")
    with closing(SpatialIndex(path)) as index:
        db = index.connection
        data, report = select_sample(db,path.parent/index.metadata["source_run"])
        if not 12000 <= len(data["links"]) <= 17000:
            raise ValueError("Link sample size guard")
        if args.load_approved_sample:
            try:
                report["neon"] = load(db,data)
            except Exception as error:
                # Database exceptions can include connection information or SQL row data.
                report["error"] = {"type": type(error).__name__, "sqlstate": getattr(error,"sqlstate",None)}
        args.report.write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding="utf-8")
        if "error" in report:
            raise SystemExit(1)


if __name__ == "__main__":
    main()
