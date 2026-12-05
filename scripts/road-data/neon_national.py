"""Load the completed nationwide STEP 08/09 release using one direct Neon session."""

import argparse
from contextlib import closing
import hashlib
import json
import os
from pathlib import Path
import sqlite3
import time
from urllib.parse import parse_qs, unquote, urlsplit

import psycopg

from neon_poc02 import COLUMNS, DEFS, REFS, ewkb, parquet_rows
from neon_poc03a import BIG, CODE, FLAG, GEO, ID_OFFSET, INDEXES, KEYS

SCHEMA = "rdn_national"
COUNTS = {
    "nodes": 1196087, "links": 1583274, "turninfo": 44108, "multilink": 19597,
    "safety": 49942, "direction": 223932, "sign_classes": 10358,
}


def emit(**data):
    print(json.dumps(data), flush=True)


def direct_dsn():
    dsn = os.environ["DATABASE_URL_UNPOOLED"]
    url = urlsplit(dsn)
    host = url.hostname or ""
    params = parse_qs(url.query)
    if (url.scheme not in ("postgresql", "postgres")
            or not host.endswith(".ap-southeast-1.aws.neon.tech")
            or host.split(".")[0].endswith("-pooler")
            or unquote(url.path) != "/easydrive" or unquote(url.username or "") != "easydrive_owner"
            or params.get("channel_binding") != ["require"]
            or params.get("sslmode", [None])[0] not in ("require", "verify-ca", "verify-full")):
        raise ValueError("direct_target_guard")
    return dsn


def source_id(value):
    if not isinstance(value, str) or len(value) != 10 or not value.isascii() or not value.isdecimal():
        raise ValueError("source_id_format")
    number = int(value)
    if str(number) != value or not 0 <= number < 2**32:
        raise ValueError("source_id_range")
    return number - ID_OFFSET


def flag(value):
    if value not in (None, "0", "1"):
        raise ValueError("unexpected_flag")
    return None if value is None else value == "1"


def ddl(table):
    fields = DEFS[table]
    for name in BIG.get(table, ()):
        fields = fields.replace(f"{name} text", f"{name} integer")
    for name in CODE.get(table, ()):
        fields = fields.replace(f"{name} text", f"{name} smallint")
    for name in FLAG.get(table, ()):
        fields = fields.replace(f"{name} text", f"{name} boolean")
    if table == "links":
        return ("source_id integer NOT NULL, from_node integer NOT NULL, to_node integer NOT NULL, "
                "kind smallint, use_code boolean, road_rank smallint, connector_code boolean, "
                "name text, road_number text, geom geometry(Geometry,5179) NOT NULL "
                "CHECK (GeometryType(geom) IN ('LINESTRING','MULTILINESTRING'))")
    return fields


def rows(db, release, table):
    columns = COLUMNS[table].split(",")
    if table == "links":
        fields = ["link_id", "road_rank_code", "connector_code"]
        attrs = {r["link_id"]: (r["road_rank_code"], r["connector_code"])
                 for r in parquet_rows(release / "moct_link", fields)}
        if len(attrs) != COUNTS[table]:
            raise ValueError("link_attribute_count")
        for row in db.execute("SELECT source_id,from_node,to_node,name,road_number,kind,use_code,geom FROM links"):
            yield (*row[:-1], *attrs.pop(row[0]), row[-1])
        if attrs:
            raise ValueError("unmatched_link_attributes")
    elif table == "safety":
        fields = ["source_row", "데이터기준일자"]
        dates = {str(r["source_row"]): r[fields[1]] for r in parquet_rows(release / "safety_signs.parquet", fields)}
        for row in db.execute("SELECT " + ",".join(c for c in columns if c != "source_date") + " FROM safety"):
            yield (*row[:-1], dates[row[0]], row[-1])
    elif table in ("turninfo", "multilink"):
        for index, row in enumerate(parquet_rows(release / f"{table}.parquet", columns[1:]), 1):
            yield (index, *(row[column] for column in columns[1:]))
    elif table == "sign_classes":
        for index, row in enumerate(db.execute("SELECT source_row,category,evidence_status FROM classes ORDER BY rowid"), 1):
            yield (index, *row)
    else:
        yield from db.execute(f"SELECT {COLUMNS[table]} FROM {table}")


def transformed(row, table, fingerprint):
    fields = COLUMNS[table].split(",")
    values = dict(zip(fields, row, strict=True))
    for name in BIG.get(table, ()):
        values[name] = source_id(values[name])
    for name in CODE.get(table, ()):
        values[name] = int(values[name]) if values[name] is not None else None
    for name in FLAG.get(table, ()):
        values[name] = flag(values[name])
    if table in GEO:
        raw = values["geom"]
        if raw[0] != 1:
            raise ValueError("unexpected_wkb_endianness")
        fingerprint[0] ^= int.from_bytes(hashlib.md5(raw, usedforsecurity=False).digest()[:8])
        values["geom"] = ewkb(raw)
    return tuple(values.values())


def load_table(connection, db, release, table):
    started = time.monotonic()
    fingerprint = [0]
    with connection.transaction():
        connection.execute(f"CREATE TABLE {SCHEMA}.{table} ({ddl(table)})")
        with connection.cursor().copy(f"COPY {SCHEMA}.{table} ({COLUMNS[table]}) FROM STDIN") as copy:
            count = 0
            for row in rows(db, release, table):
                copy.write_row(transformed(row, table, fingerprint))
                count += 1
                if count % 250000 == 0:
                    emit(stage="copy_progress", table=table, rows=count)
        if count != COUNTS[table]:
            raise ValueError("source_count_mismatch")
        connection.execute(f"INSERT INTO {SCHEMA}.metadata VALUES (%s,%s), (%s,%s)",
                           (f"count_{table}", str(count), f"wkb_{table}", f"{fingerprint[0]:016x}"))
    emit(stage="copied", table=table, rows=count, elapsed_seconds=round(time.monotonic()-started, 1))


def finalize(connection, deadline):
    for table, key in KEYS.items():
        remaining = int(deadline - time.monotonic())
        if remaining < 1:
            raise TimeoutError("load_window")
        with connection.transaction():
            connection.execute("SELECT set_config('statement_timeout', %s, true)", (f"{min(remaining, 600)}s",))
            if connection.execute(f"SELECT 1 FROM {SCHEMA}.metadata WHERE key=%s", (f"indexed_{table}",)).fetchone():
                continue
            connection.execute(f"ALTER TABLE {SCHEMA}.{table} ADD PRIMARY KEY ({key})")
            for field, parent in REFS.get(table, {}).items():
                # Existing source exceptions are preserved and explicitly checked below.
                legacy = (table == "turninfo" and field != "node_id") or table == "sign_classes"
                connection.execute(f"ALTER TABLE {SCHEMA}.{table} ADD FOREIGN KEY ({field}) "
                                   f"REFERENCES {SCHEMA}.{parent}(source_id)" + (" NOT VALID" if legacy else ""))
            for target, name, columns in INDEXES:
                if target == table:
                    connection.execute(f"CREATE INDEX {table}_{name} ON {SCHEMA}.{table} ({columns})")
            if table in ("links", "safety", "direction"):
                connection.execute(f"CREATE INDEX {table}_geom_gist ON {SCHEMA}.{table} USING gist (geom)")
            connection.execute(f"ANALYZE {SCHEMA}.{table}")
            connection.execute(f"INSERT INTO {SCHEMA}.metadata VALUES (%s,'1')", (f"indexed_{table}",))
        emit(stage="indexed", table=table)


def verify(connection):
    result = {}
    for table, expected in COUNTS.items():
        name = f"{SCHEMA}.{table}"
        columns = ("count(*),count(*) FILTER (WHERE ST_SRID(geom)<>5179 OR NOT ST_IsValid(geom)),"
                   "to_hex(bit_xor(('x'||substr(md5(ST_AsBinary(geom,'NDR')),1,16))::bit(64)::bigint))") if table in GEO else "count(*)"
        actual = connection.execute(f"SELECT {columns} FROM {name}").fetchone()
        if actual[0] != expected:
            raise ValueError("remote_count_mismatch")
        if table in GEO:
            digest = connection.execute(f"SELECT value FROM {SCHEMA}.metadata WHERE key=%s", (f"wkb_{table}",)).fetchone()[0]
            if actual[1] or actual[2].zfill(16) != digest:
                raise ValueError("geometry_integrity")
        sizes = connection.execute("SELECT pg_table_size(%s),pg_indexes_size(%s)", (name, name)).fetchone()
        result[table] = {"rows": actual[0], "heap_bytes": sizes[0], "index_bytes": sizes[1],
                         **({"geometry_invalid": actual[1], "wkb_matches": True} if table in GEO else {})}
    source_status = dict(connection.execute(f"SELECT association_status,count(*) FROM {SCHEMA}.turninfo GROUP BY 1"))
    links = connection.execute(f"""SELECT count(*) FROM {SCHEMA}.turninfo t
        JOIN {SCHEMA}.links a ON a.source_id=t.incoming_link_id
        JOIN {SCHEMA}.links b ON b.source_id=t.outgoing_link_id
        WHERE t.association_status='matched' AND (a.to_node<>t.node_id OR b.from_node<>t.node_id)""").fetchone()[0]
    if links:
        raise ValueError("verified_turn_direction_mismatch")
    turn_gaps = connection.execute(f"""SELECT count(*), count(*) FILTER (WHERE a.source_id IS NULL),
        count(*) FILTER (WHERE b.source_id IS NULL),
        count(*) FILTER (WHERE t.association_status IS DISTINCT FROM 'unresolved_link')
        FROM {SCHEMA}.turninfo t LEFT JOIN {SCHEMA}.links a ON a.source_id=t.incoming_link_id
        LEFT JOIN {SCHEMA}.links b ON b.source_id=t.outgoing_link_id
        WHERE a.source_id IS NULL OR b.source_id IS NULL""").fetchone()
    class_gaps = connection.execute(f"""SELECT count(*) FROM {SCHEMA}.sign_classes c
        LEFT JOIN {SCHEMA}.safety s ON s.source_id=c.sign_id WHERE s.source_id IS NULL""").fetchone()[0]
    if turn_gaps != (14, 12, 13, 0) or class_gaps != 6:
        raise ValueError("source_reference_exceptions_changed")
    indexes = dict(connection.execute("""SELECT c.relname,pg_relation_size(c.oid)
        FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
        JOIN pg_am am ON am.oid=c.relam WHERE n.nspname=%s AND am.amname='gist'""", (SCHEMA,)))
    if set(indexes) != {"links_geom_gist", "safety_geom_gist", "direction_geom_gist"}:
        raise ValueError("spatial_indexes")
    connection.execute(f"INSERT INTO {SCHEMA}.metadata VALUES ('integrity_verified','1') ON CONFLICT (key) DO NOTHING")
    result["metadata"] = {"rows": connection.execute(f"SELECT count(*) FROM {SCHEMA}.metadata").fetchone()[0]}
    emit(stage="verified", tables=result, turn_status=source_status, turn_reference_exceptions=turn_gaps, class_gaps=class_gaps, gist_bytes=indexes,
         database_bytes=connection.execute("SELECT pg_database_size(current_database())").fetchone()[0])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, default=Path("../data/processed/step09-roads.sqlite"))
    parser.add_argument("--load", action="store_true")
    args = parser.parse_args()
    started = time.monotonic()
    deadline = started + 3 * 3600
    with closing(sqlite3.connect(args.source.resolve().as_uri()+"?mode=ro", uri=True)) as db:
        local = {key: json.loads(value) for key, value in db.execute("SELECT * FROM metadata")}
        release = args.source.parent / local["source_run"]
        if local["crs"] != 5179 or any(local["counts"][key] != COUNTS[key] for key in GEO):
            raise ValueError("unexpected_sqlite_release")
        emit(stage="source", release=release.name, sqlite_bytes=args.source.stat().st_size, expected=COUNTS)
        with psycopg.connect(direct_dsn(), connect_timeout=15, autocommit=True) as connection:
            connection.execute("SET lock_timeout='5s'; SET statement_timeout='10min'; SET idle_in_transaction_session_timeout='3min'")
            database, user, version, postgis, before = connection.execute("""SELECT current_database(),current_user,
                current_setting('server_version'),postgis_lib_version(),pg_database_size(current_database())""").fetchone()
            if (database,user) != ("easydrive","easydrive_owner") or not version.startswith("17."):
                raise ValueError("database_identity")
            emit(stage="target", server_version=version, postgis_version=postgis, database_bytes=before)
            if not args.load:
                return
            if not connection.execute("SELECT pg_try_advisory_lock(41065179)").fetchone()[0]:
                raise RuntimeError("load_in_progress")
            expected_meta = {"source_release": local["release"], "source_run": release.name, "crs": "EPSG:5179",
                             "id_encoding": "uint32-offset-v1", "dataset_scope": "nationwide",
                             "sign_matching": "unverified", "direction_inventory_reference": "2025-04-17"}
            with connection.transaction():
                if not connection.execute("SELECT to_regnamespace(%s)", (SCHEMA,)).fetchone()[0]:
                    connection.execute(f"CREATE SCHEMA {SCHEMA}; CREATE TABLE {SCHEMA}.metadata ({ddl('metadata')})")
                    with connection.cursor() as cursor:
                        cursor.executemany(f"INSERT INTO {SCHEMA}.metadata VALUES (%s,%s)", expected_meta.items())
            remote_meta = dict(connection.execute(f"SELECT key,value FROM {SCHEMA}.metadata"))
            if any(remote_meta.get(key) != value for key,value in expected_meta.items()):
                raise ValueError("release_identity")
            for table in COUNTS:
                if f"count_{table}" not in remote_meta:
                    if time.monotonic() >= deadline:
                        raise TimeoutError("load_window")
                    load_table(connection, db, release, table)
            finalize(connection, deadline)
            verify(connection)
            emit(stage="completed", elapsed_seconds=round(time.monotonic()-started, 1))


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        emit(stage="failed", error=type(error).__name__, sqlstate=getattr(error, "sqlstate", None))
        raise SystemExit(1)
