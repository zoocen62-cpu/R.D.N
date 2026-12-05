"""Provision and verify the nationwide loader and runtime logins."""

import os
from pathlib import Path
import secrets
from urllib.parse import unquote, urlsplit, urlunsplit

import psycopg

from neon_national import SCHEMA, direct_dsn, emit

ENV_FILE = Path(".env.neon.local")
RUNTIME = "easydrive_runtime"
LOADER = "easydrive_loader"
READ_TABLES = ("nodes", "links", "turninfo", "multilink", "safety", "direction", "sign_classes", "metadata")


def with_login(dsn, role, password):
    url = urlsplit(dsn)
    return urlunsplit(url._replace(netloc=f"{role}:{password}@{url.netloc.rsplit('@', 1)[-1]}"))


def provision():
    direct = direct_dsn()
    pooled = os.environ["DATABASE_URL"]
    direct_host = urlsplit(direct).hostname
    pool_url = urlsplit(pooled)
    host_label, suffix = direct_host.split(".", 1)
    if (pool_url.hostname != f"{host_label}-pooler.{suffix}" or unquote(pool_url.path) != "/easydrive"
            or unquote(pool_url.username or "") != "easydrive_owner"):
        raise ValueError("pool_target_guard")
    with psycopg.connect(direct, connect_timeout=15) as admin:
        admin.execute("SET LOCAL statement_timeout='30s'; SET LOCAL lock_timeout='4s'")
        if admin.execute(f"SELECT value FROM {SCHEMA}.metadata WHERE key='integrity_verified'").fetchone() != ("1",):
            raise ValueError("integrity_gate")
        existing = {row[0] for row in admin.execute("SELECT rolname FROM pg_roles WHERE rolname IN (%s,%s)", (RUNTIME, LOADER))}
        if ENV_FILE.exists():
            values = dict(line.split("=", 1) for line in ENV_FILE.read_text("utf-8").splitlines() if line)
            runtime_url = values["DATABASE_URL"]
            loader_url = values["DATABASE_URL_UNPOOLED"]
        else:
            if existing:
                raise ValueError("existing_roles_without_local_credentials")
            runtime_url = with_login(pooled, RUNTIME, secrets.token_hex(36))
            loader_url = with_login(direct, LOADER, secrets.token_hex(36))
            with ENV_FILE.open("x", encoding="utf-8") as file:
                file.write(f"DATABASE_URL={runtime_url}\nDATABASE_URL_UNPOOLED={loader_url}\n")
        for role, uri, expected_host in ((RUNTIME,runtime_url,pool_url.hostname), (LOADER,loader_url,direct_host)):
            url = urlsplit(uri)
            if url.hostname != expected_host or url.username != role or url.path != "/easydrive" or not url.password:
                raise ValueError("local_role_credential_guard")
            if role not in existing:
                log_settings = admin.execute("""SELECT current_setting('log_statement'),
                    current_setting('log_min_duration_statement'), current_setting('log_min_duration_sample'),
                    current_setting('log_parameter_max_length_on_error'),
                    current_setting('pg_stat_statements.track',true)""").fetchone()
                if log_settings[:4] != ("none","-1","-1","0") or log_settings[4] not in (None,"top","none"):
                    raise ValueError("role_secret_logging_guard")
                # Neon accepts plaintext through SQL. Keep it outside the outer statement text and top-level query history.
                admin.execute("SELECT length(set_config('rdn.role_password',%s,true)),set_config('rdn.role_name',%s,true)",
                              (url.password,role))
                admin.execute("""DO $role$
                    BEGIN
                      EXECUTE format('CREATE ROLE %I LOGIN NOINHERIT NOCREATEDB NOCREATEROLE PASSWORD %L',
                                     current_setting('rdn.role_name'),current_setting('rdn.role_password'));
                    END $role$""")
                admin.execute("SELECT set_config('rdn.role_password','',true)")
        admin.execute(f"GRANT CONNECT ON DATABASE easydrive TO {RUNTIME},{LOADER}")
        admin.execute(f"GRANT USAGE ON SCHEMA {SCHEMA} TO {RUNTIME},{LOADER}")
        admin.execute(f"GRANT CREATE ON SCHEMA {SCHEMA} TO {LOADER}")
        tables = ",".join(f"{SCHEMA}.{table}" for table in READ_TABLES)
        admin.execute(f"GRANT SELECT ON {tables} TO {RUNTIME}")
        admin.execute(f"GRANT SELECT,INSERT,UPDATE,DELETE,REFERENCES ON {tables} TO {LOADER}")
        admin.execute(f"ALTER ROLE {RUNTIME} SET default_transaction_read_only=on")
        admin.execute(f"ALTER ROLE {RUNTIME} SET statement_timeout='5s'")
    return runtime_url, loader_url


def verify(runtime_url, loader_url):
    with psycopg.connect(runtime_url, connect_timeout=15, autocommit=True) as runtime:
        with runtime.transaction():
            # Force a read-write transaction to exercise ACLs independently of the read-only default.
            runtime.execute("SET TRANSACTION READ WRITE")
            flags = runtime.execute(f"""SELECT current_user, current_database(),
              has_schema_privilege(current_user,'{SCHEMA}','USAGE'), has_schema_privilege(current_user,'{SCHEMA}','CREATE'),
              has_schema_privilege(current_user,'public','CREATE'),
              has_table_privilege(current_user,'{SCHEMA}.links','SELECT'),
              has_table_privilege(current_user,'{SCHEMA}.links','INSERT,UPDATE,DELETE,TRUNCATE'),
              pg_has_role(current_user,'easydrive_owner','MEMBER')""").fetchone()
            if flags != (RUNTIME, "easydrive", True, False, False, True, False, False):
                raise ValueError("runtime_permissions")
            if runtime.execute(f"SELECT source_id FROM {SCHEMA}.links LIMIT 1").fetchone() is None:
                raise ValueError("runtime_select")
            for verb in ("UPDATE", "DELETE", "CREATE"):
                try:
                    with runtime.transaction():
                        if verb == "UPDATE":
                            runtime.execute(f"UPDATE {SCHEMA}.links SET name=name WHERE FALSE")
                        elif verb == "DELETE":
                            runtime.execute(f"DELETE FROM {SCHEMA}.links WHERE FALSE")
                        else:
                            runtime.execute(f"CREATE TABLE {SCHEMA}.__runtime_permission_check (id int)")
                        raise ValueError("runtime_write_was_allowed")
                except psycopg.errors.InsufficientPrivilege:
                    continue
    with psycopg.connect(loader_url, connect_timeout=15, autocommit=True) as loader:
        if loader.execute(f"""SELECT current_user,has_schema_privilege(current_user,'{SCHEMA}','CREATE'),
            has_table_privilege(current_user,'{SCHEMA}.links','INSERT'),
            pg_has_role(current_user,'easydrive_owner','MEMBER')""").fetchone() != (LOADER, True,True,False):
            raise ValueError("loader_permissions")
    emit(stage="roles_verified", pooled_runtime_select=True, update_delete_ddl_denied=True, direct_loader_permissions=True)


if __name__ == "__main__":
    try:
        verify(*provision())
    except Exception as error:
        emit(stage="roles_failed", error=type(error).__name__, sqlstate=getattr(error, "sqlstate", None))
        raise SystemExit(1)
