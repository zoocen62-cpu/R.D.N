"""Storage-only PoC. All database experiments use temporary tables and roll back."""

from argparse import ArgumentParser
from collections import Counter
import json
import os
from pathlib import Path
import re
import sqlite3
import statistics
import time
from urllib.parse import parse_qs, unquote, urlsplit

import pyarrow.parquet as pq
from shapely import from_wkb, get_num_coordinates

BASE = "rdn_poc02"
GEO = ("nodes", "links", "safety", "direction")
KEYS = {"nodes": "source_id", "links": "source_id", "turninfo": "source_row", "multilink": "source_row",
        "safety": "source_id", "direction": "source_id", "sign_classes": "source_row", "metadata": "key"}
BIG = {"nodes": {"source_id"}, "links": {"source_id", "from_node", "to_node"},
       "turninfo": {"node_id", "incoming_link_id", "outgoing_link_id"}, "multilink": {"link_id"}}
CODE = {"nodes": {"kind"}, "links": {"kind", "road_rank"}, "multilink": {"road_rank_code", "road_type_code"}}
FLAG = {"links": {"use_code", "connector_code"}}
INDEXES = (("links", "from_node", "from_node"), ("links", "to_node", "to_node"),
           ("turninfo", "pair", "incoming_link_id,outgoing_link_id"), ("multilink", "link", "link_id"),
           ("sign_classes", "sign", "sign_id"))
ID_OFFSET = 2147483648


def local_profile():
    path = Path("../data/processed/step09-roads.sqlite")
    sqlite = sqlite3.connect(path.resolve().as_uri() + "?mode=ro", uri=True)
    tables = {}
    for table in GEO:
        column_rows = sqlite.execute(f"PRAGMA table_info({table})").fetchall()
        names = [row[1] for row in column_rows if row[1] not in ("id", "geom")]
        rows = sqlite.execute(f"SELECT {','.join(names)},geom FROM {table}")
        counts = Counter()
        lengths = Counter()
        domains = {name: set() for name in ("kind", "use_code") if name in names}
        ids = {"min": None, "max": None, "invalid": 0, "widths": set()}
        for batch in iter(lambda: rows.fetchmany(8192), []):
            points = get_num_coordinates(from_wkb([row[-1] for row in batch]))
            counts.update(rows=len(batch), vertices=int(points.sum()), wkb=sum(len(row[-1]) for row in batch))
            counts["max_vertices"] = max(counts["max_vertices"], int(points.max()))
            for row in batch:
                for name,value in zip(names,row[:-1],strict=True):
                    if value is not None:
                        lengths[name] += len(str(value).encode())
                    if name in domains:
                        domains[name].add(value)
                    if name == "source_id" and table in ("nodes", "links"):
                        if not value or not re.fullmatch("[1-9][0-9]*",value) or int(value)>2**63-1:
                            ids["invalid"] += 1
                        else:
                            v = int(value)
                            ids["min"] = v if ids["min"] is None else min(v,ids["min"])
                            ids["max"] = v if ids["max"] is None else max(v,ids["max"])
                            ids["widths"].add(len(value))
        if table in ("nodes","links"):
            ids["widths"] = sorted(ids["widths"])
            ids["numeric_collisions"] = sqlite.execute(
                f"SELECT count(*)-count(DISTINCT CAST(source_id AS INTEGER)) FROM {table}").fetchone()[0]
        tables[table] = {"geometry":dict(counts),"attribute_utf8_bytes":dict(lengths),
                         "code_domains":{key:sorted(values,key=str) for key,values in domains.items()},
                         "id":ids if table in ("nodes","links") else None}
    release = Path("../data/processed") / json.loads(sqlite.execute(
        "SELECT value FROM metadata WHERE key='source_run'").fetchone()[0])
    sqlite.close()
    rank = set()
    connector = set()
    for file in sorted((release/"moct_link").glob("part-*.parquet")):
        for batch in pq.ParquetFile(file).iter_batches(columns=["road_rank_code","connector_code"]):
            rank.update(batch.column(0).unique().to_pylist())
            connector.update(batch.column(1).unique().to_pylist())
    tables["links"]["code_domains"].update(road_rank=sorted(rank,key=str),connector_code=sorted(connector,key=str))
    multi = pq.read_table(release/"multilink.parquet",columns=["link_id","road_rank_code","road_type_code"])
    turn = pq.read_table(release/"turninfo.parquet",columns=["node_id","incoming_link_id","outgoing_link_id"])
    for name,table,ref_columns in (("multilink",multi,("link_id",)),("turninfo",turn,turn.schema.names)):
        tables[name] = {"geometry":{"rows":table.num_rows},"refs":{},"code_domains":{}}
        for k in ref_columns:
            values = table[k].unique().to_pylist()
            tables[name]["refs"][k] = sum(v is not None and not re.fullmatch("[1-9][0-9]{0,17}",v) for v in values)
        if name=="multilink":
            tables[name]["code_domains"] = {k:sorted(table[k].unique().to_pylist(),key=str) for k in table.schema.names[1:]}
    return tables


def create(c, prefix, compact, shifted=False):
    for table,key in KEYS.items():
        columns = [r[0] for r in c.execute("""SELECT column_name FROM information_schema.columns
                  WHERE table_schema=%s AND table_name=%s ORDER BY ordinal_position""",(BASE,table))]
        types = BIG.get(table,set())
        codes = CODE.get(table,set()) if compact else set()
        flags = FLAG.get(table,set()) if compact else set()
        # Keep fixed-width fields before variable fields to reduce alignment overhead.
        if compact:
            columns.sort(key=lambda k:0 if k in types or k in codes or k in flags or k=="source_row" and table not in GEO else 1)
        expression = {**{k:(f"({k}::bigint - {ID_OFFSET})::integer" if shifted else f"{k}::bigint") for k in types}, **{k:f"{k}::smallint" for k in codes},
                      **{k:f"{k}::boolean" for k in flags}}
        projection = ",".join(f"{expression.get(k,k)} AS {k}" for k in columns)
        c.execute(f"CREATE TEMP TABLE {prefix}_{table} ON COMMIT DROP AS SELECT {projection} FROM {BASE}.{table}")
        c.execute(f"ALTER TABLE {prefix}_{table} ADD PRIMARY KEY ({key})")
        # PostgreSQL TEMP tables are in the same current session and schema.
        refs = {"links":{"from_node":"nodes","to_node":"nodes"},
                "turninfo":{"node_id":"nodes","incoming_link_id":"links","outgoing_link_id":"links"},
                "multilink":{"link_id":"links"},"sign_classes":{"sign_id":"safety"}}
        for field,parent in refs.get(table,{}).items():
            c.execute(f"ALTER TABLE {prefix}_{table} ADD FOREIGN KEY ({field}) REFERENCES {prefix}_{parent}(source_id)")
    for table,suffix,columns in INDEXES:
        c.execute(f"CREATE INDEX {prefix}_{table}_{suffix} ON {prefix}_{table} ({columns})")
    for table in ("links","safety","direction"):
        c.execute(f"CREATE INDEX {prefix}_{table}_geom_gist ON {prefix}_{table} USING gist (geom)")
    for table in KEYS:
        c.execute(f"ANALYZE {prefix}_{table}")


def storage(c,prefix):
    result = {}
    for table in KEYS:
        name = f"{prefix}{table}"
        row = c.execute("""SELECT pg_table_size(oid),pg_indexes_size(oid),
                        CASE WHEN reltoastrelid<>0 THEN pg_total_relation_size(reltoastrelid) ELSE 0 END
                        FROM pg_class WHERE oid=to_regclass(%s)""",(name,)).fetchone()
        geometry = c.execute(f"SELECT sum(pg_column_size(geom)),sum(ST_NPoints(geom)) FROM {name}").fetchone() if table in GEO else (0,0)
        indexes = c.execute("""SELECT i.relname,am.amname,pg_relation_size(i.oid),pg_get_indexdef(i.oid),ix.indisprimary
          FROM pg_index ix JOIN pg_class i ON i.oid=ix.indexrelid JOIN pg_am am ON am.oid=i.relam
          WHERE ix.indrelid=to_regclass(%s) ORDER BY 1""",(name,)).fetchall()
        attributes = c.execute("SELECT "+",".join(f"COALESCE(sum(octet_length({col}::text)),0)" for col in
                ("name","road_number") if col=="name" or table=="links")+f" FROM {name}").fetchone() if table in ("nodes","links") else ()
        result[table]={"count":c.execute(f"SELECT count(*) FROM {name}").fetchone()[0],
                       "heap":row[0]-row[2],"toast":row[2],"indexes":indexes,"total":row[0]+row[1],
                       "geometry":geometry[0],"vertices":geometry[1],"name_number_bytes":attributes}
    return result


def verify(c,prefix,compact,shifted=False):
    report = {}
    for table in KEYS:
        cols = [r[0] for r in c.execute("""SELECT column_name FROM information_schema.columns
            WHERE table_schema=%s AND table_name=%s ORDER BY ordinal_position""",(BASE,table))]
        codes = CODE.get(table,set()) if compact else set()
        flags = FLAG.get(table,set()) if compact else set()
        left = ",".join(f"ST_AsBinary({k},'NDR')" if k=="geom" else f"{k}::text" for k in cols)
        right = ",".join(f"ST_AsBinary({k},'NDR')" if k=="geom" else
                         f"lpad({k}::text,3,'0')" if k in codes else f"({k}::int)::text" if k in flags else
                         f"({k}::bigint+{ID_OFFSET})::text" if shifted and k in BIG.get(table,set()) else f"{k}::text" for k in cols)
        a=f"SELECT {left} FROM {BASE}.{table}"
        b=f"SELECT {right} FROM {prefix}_{table}"
        differences=c.execute(f"SELECT count(*) FROM (({a} EXCEPT ALL {b}) UNION ALL ({b} EXCEPT ALL {a})) d").fetchone()[0]
        invalid=c.execute(f"SELECT count(*) FROM {prefix}_{table} WHERE ST_SRID(geom)<>5179 OR NOT ST_IsValid(geom)").fetchone()[0] if table in GEO else 0
        report[table]={"row_differences":differences,"invalid_or_srid":invalid}
    if any(item["row_differences"] or item["invalid_or_srid"] for item in report.values()):
        raise ValueError("roundtrip_guard")
    return report


def explain(c,query,args=()):
    document = c.execute("EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) "+query,args).fetchone()[0][0]
    def plan(node):
        return [(node.get("Node Type"),node.get("Index Name"))] + [
            item for child in node.get("Plans",[]) for item in plan(child)]
    return {"server_ms":document["Execution Time"],"planning_ms":document["Planning Time"],"plan":plan(document["Plan"])}


def probes(c):
    raw=c.execute(f"""WITH ordered AS (SELECT ST_AsBinary(geom,'NDR') wkb,
       row_number() OVER (ORDER BY ctid)-1 AS i, count(*) OVER () AS cnt FROM {BASE}.links)
       SELECT wkb FROM generate_series(0,299) AS p(n) JOIN ordered ON ordered.i=(p.n*ordered.cnt)/300 ORDER BY p.n""").fetchall()
    return [(i, p.x, p.y) for i,(wkb,) in enumerate(raw)
            for p in [from_wkb(wkb).interpolate(.5,normalized=True)]]


def range_query(c,table,probe_set,shifted=False):
    source = f"(l.source_id::bigint+{ID_OFFSET})::text" if shifted else "l.source_id::text"
    query=f"""WITH p AS (SELECT (r->>0)::int id,
      ST_SetSRID(ST_MakePoint((r->>1)::float8,(r->>2)::float8),5179) pt FROM jsonb_array_elements(%s::jsonb) r)
      SELECT p.id,{source} FROM p JOIN {table} l ON ST_DWithin(l.geom,p.pt,40)"""
    args=(json.dumps(probe_set),)
    timings=[]
    result=None
    for _ in range(3):
        start=time.perf_counter()
        result=set(c.execute(query,args).fetchall())
        timings.append((time.perf_counter()-start)*1000)
    evidence=explain(c,query,args)
    evidence.update(rows=len(result),client_ms=timings,median_ms=statistics.median(timings))
    return result,evidence


def shifted_experiment(c):
    ps=probes(c)
    original,baseline=range_query(c,f"{BASE}.links",ps)
    if len(ps)!=300 or len(original)!=2382:
        raise ValueError("baseline_guard")
    create(c,"shifted",True,shifted=True)
    sizes=storage(c,"shifted_")
    integrity=verify(c,"shifted",True,shifted=True)
    candidates,benchmark=range_query(c,"shifted_links",ps,shifted=True)
    if candidates!=original:
        raise ValueError("candidate_guard")
    return {"shifted":sizes,"integrity":integrity,"benchmark":benchmark,"baseline_benchmark":baseline}


def experiments(c):
    ps=probes(c)
    original,baseline=range_query(c,f"{BASE}.links",ps)
    if len(ps)!=300 or len(original)!=2382:
        raise ValueError("baseline_guard")
    before=storage(c,BASE+".")
    create(c,"wide",False)
    wide=storage(c,"wide_")
    wide_verify=verify(c,"wide",False)
    wide_pairs,wide_bench=range_query(c,"wide_links",ps)
    for table in reversed(KEYS):
        c.execute(f"DROP TABLE wide_{table}")
    create(c,"packed",True)
    packed=storage(c,"packed_")
    packed_verify=verify(c,"packed",True)
    packed_pairs,packed_bench=range_query(c,"packed_links",ps)
    if wide_pairs!=original or packed_pairs!=original:
        raise ValueError("candidate_guard")
    index_checks={}
    for table,suffix,column in (("links","from_node","from_node"),("links","to_node","to_node"),
                                ("turninfo","pair","incoming_link_id"),("multilink","link","link_id"),
                                ("sign_classes","sign","sign_id")):
        value=c.execute(f"SELECT {column},count(*) n FROM packed_{table} GROUP BY 1 ORDER BY n DESC,1 LIMIT 1").fetchone()[0]
        where=f"{column}=%s"
        args=(value,)
        if table=="turninfo":
            other=c.execute("SELECT outgoing_link_id FROM packed_turninfo WHERE incoming_link_id=%s LIMIT 1",(value,)).fetchone()[0]
            where+=" AND outgoing_link_id=%s"
            args=(value,other)
        sql=f"SELECT * FROM packed_{table} WHERE {where}"
        kept=explain(c,sql,args)
        c.execute("SAVEPOINT ablation")
        c.execute(f"DROP INDEX packed_{table}_{suffix}")
        absent=explain(c,sql,args)
        c.execute("ROLLBACK TO SAVEPOINT ablation")
        c.execute("RELEASE SAVEPOINT ablation")
        index_checks[f"{table}_{suffix}"]={"kept":kept,"without":absent}
    lookup={}
    for table in ("nodes","safety","direction"):
        origin=c.execute(f"SELECT ST_AsBinary(geom) FROM packed_{table} ORDER BY source_id LIMIT 1").fetchone()[0]
        query=f"SELECT source_id FROM packed_{table} WHERE ST_DWithin(geom,ST_GeomFromWKB(%s,5179),100)"
        args=(bytes(origin),)
        kept=explain(c,query,args)
        left=set(c.execute(query,args).fetchall())
        c.execute("SAVEPOINT space")
        if table=="nodes":
            c.execute("CREATE INDEX packed_nodes_geom_gist ON packed_nodes USING gist (geom)")
            index_bytes=c.execute("SELECT pg_relation_size('packed_nodes_geom_gist')").fetchone()[0]
        else:
            index_bytes=c.execute(f"SELECT pg_relation_size('packed_{table}_geom_gist')").fetchone()[0]
            c.execute(f"DROP INDEX packed_{table}_geom_gist")
        alternative=explain(c,query,args)
        candidate=set(c.execute(query,args).fetchall())
        c.execute("ROLLBACK TO SAVEPOINT space")
        c.execute("RELEASE SAVEPOINT space")
        if left!=candidate:
            raise ValueError("lookup_guard")
        lookup[table]={"current":kept,"alternative":alternative,"rows":len(left),"index_bytes":index_bytes}
    branches=c.execute("""SELECT t.association_status,count(*),
        count(*) FILTER(WHERE a.to_node=t.node_id AND b.from_node=t.node_id)
        FROM packed_turninfo t JOIN packed_links a ON a.source_id=t.incoming_link_id
        JOIN packed_links b ON b.source_id=t.outgoing_link_id GROUP BY 1 ORDER BY 1""").fetchall()
    shared=c.execute("""SELECT count(*) FILTER(WHERE n.kind=101 AND degree.arms>=4),
        count(*) FILTER(WHERE n.kind=106) FROM packed_nodes n JOIN (
          SELECT node,count(DISTINCT other) arms FROM (
             SELECT from_node node,to_node other FROM packed_links
             UNION ALL SELECT to_node,from_node FROM packed_links) q GROUP BY node) degree ON n.source_id=degree.node""").fetchone()
    return {"baseline":before,"bigint":wide,"compact":packed,"integrity":{"bigint":wide_verify,"compact":packed_verify},
            "performance":{"baseline":baseline,"bigint":wide_bench,"compact":packed_bench},
            "index_checks":index_checks,"spatial_index_checks":lookup,"turns":branches,"junctions":shared}


def main():
    parser=ArgumentParser()
    parser.add_argument("--report", type=Path, required=True)
    parser.add_argument("--local-only",action="store_true")
    parser.add_argument("--shifted-only",action="store_true")
    args=parser.parse_args()
    result={}
    try:
        if args.local_only:
            result["national"]=local_profile()
        else:
            import psycopg
            dsn=os.environ["DATABASE_URL_UNPOOLED"]
            url=urlsplit(dsn)
            params=parse_qs(url.query)
            if (not url.hostname.endswith(".neon.tech") or "ap-southeast-1" not in url.hostname
                or url.hostname.split(".")[0].endswith("-pooler") or unquote(url.path)!="/easydrive"
                or unquote(url.username)!="easydrive_owner" or params.get("channel_binding")!=["require"]
                or params.get("sslmode",[None])[0] not in ("require","verify-ca","verify-full")):
                raise ValueError("connection_guard")
            begin=time.perf_counter()
            with psycopg.connect(dsn,connect_timeout=15) as c:
                result["connect_ms"]=(time.perf_counter()-begin)*1000
                begin=time.perf_counter()
                db,role,pg,postgis,size=c.execute("""SELECT current_database(),current_user,
                    current_setting('server_version_num'),postgis_lib_version(),pg_database_size(current_database())""").fetchone()
                result["first_query_ms"]=(time.perf_counter()-begin)*1000
                result["sql_before"]=size
                if (db,role)!=("easydrive","easydrive_owner") or not pg.startswith("17") or postgis!="3.5.7" or size>=60_000_000:
                    raise ValueError("database_guard")
                c.execute("SET LOCAL statement_timeout='25s'")
                c.execute("SET LOCAL lock_timeout='4s'")
                payload=shifted_experiment(c) if args.shifted_only else experiments(c)
                result.update(payload)
                result["during_temp_sql"]=c.execute("SELECT pg_database_size(current_database())").fetchone()[0]
                c.rollback()
                result["temp_absent"],result["sql_after"]=c.execute(
                    "SELECT to_regclass('pg_temp.packed_links') IS NULL,pg_database_size(current_database())").fetchone()
    except Exception as error:
        result["error"]={"type":type(error).__name__,"sqlstate":getattr(error,"sqlstate",None)}
    args.report.write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding="utf-8")
    if "error" in result:
        raise SystemExit(1)


if __name__=="__main__":
    main()
