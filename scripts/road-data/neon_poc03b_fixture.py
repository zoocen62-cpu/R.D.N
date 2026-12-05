"""Materialize the approved PoC-02 sample using the PoC-03-A compact layout."""

import os
from urllib.parse import parse_qs, urlsplit, unquote
import json

import psycopg

from neon_poc02 import REFS
from neon_poc03a import BASE, KEYS, create, verify

TARGET = "rdn_poc03b"
TEMP_PREFIX = "adapter_sample"


def main():
    dsn = os.environ["DATABASE_URL_UNPOOLED"]
    url = urlsplit(dsn)
    params = parse_qs(url.query)
    if ("ap-southeast-1" not in url.hostname or not url.hostname.endswith(".neon.tech")
        or url.hostname.split(".")[0].endswith("-pooler") or unquote(url.path) != "/easydrive"
        or unquote(url.username) != "easydrive_owner" or params.get("channel_binding") != ["require"]
        or params.get("sslmode",[None])[0] not in ("require","verify-ca","verify-full")):
        raise ValueError("direct_target_guard")
    with psycopg.connect(dsn, connect_timeout=15) as c:
        c.execute("SET LOCAL statement_timeout='30s'")
        c.execute("SET LOCAL lock_timeout='4s'")
        database, role, version, before = c.execute(
            "SELECT current_database(),current_user,postgis_lib_version(),pg_database_size(current_database())").fetchone()
        if (database,role,version)!=("easydrive","easydrive_owner","3.5.7") or before>=60_000_000:
            raise ValueError("target_guard")
        if c.execute(f"SELECT count(*) FROM {BASE}.links").fetchone()[0] != 15702:
            raise ValueError("sample_guard")
        c.execute(f"CREATE SCHEMA {TARGET}")
        create(c,TEMP_PREFIX,True,shifted=True)
        checks = verify(c,TEMP_PREFIX,True,shifted=True)
        for table in KEYS:
            c.execute(f"CREATE TABLE {TARGET}.{table} (LIKE {TEMP_PREFIX}_{table} INCLUDING ALL)")
            c.execute(f"INSERT INTO {TARGET}.{table} SELECT * FROM {TEMP_PREFIX}_{table}")
        for table, refs in REFS.items():
            for field,parent in refs.items():
                c.execute(f"ALTER TABLE {TARGET}.{table} ADD FOREIGN KEY ({field}) REFERENCES {TARGET}.{parent}(source_id)")
        for table in KEYS:
            c.execute(f"ANALYZE {TARGET}.{table}")
        c.execute(f"""INSERT INTO {TARGET}.metadata VALUES ('dataset_scope','sample'),
                  ('id_encoding','uint32-offset-v1')""")
        result={"before_bytes":before,"after_bytes":c.execute(
            "SELECT pg_database_size(current_database())").fetchone()[0],
            "verified_tables":len(checks),"fixture_links":15702}
    print(json.dumps(result))


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        print(json.dumps({"error":type(error).__name__,"sqlstate":getattr(error,"sqlstate",None)}))
        raise SystemExit(1)
