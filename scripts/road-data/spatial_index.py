"""Build and open the local read-only spatial index for a completed STEP 08 run."""

import json
from contextlib import closing
from pathlib import Path
import sqlite3
from uuid import uuid4

import pyarrow.parquet as pq
from pyproj import Transformer
import shapely

CRS = 5179
TO_METERS = Transformer.from_crs(4326, CRS, always_xy=True)

LAYERS = {
    "nodes": ("moct_node", {
        "node_id": "source_id", "node_type_code": "kind", "node_name": "name",
    }),
    "links": ("moct_link", {
        "link_id": "source_id", "from_node": "from_node", "to_node": "to_node",
        "road_name": "name", "road_number": "road_number", "road_type_code": "kind",
        "road_use_code": "use_code",
    }),
    "safety": ("safety_signs.parquet", {
        "source_row": "source_id", "도로노선명": "name", "도로노선번호": "road_number",
        "도로노선방향": "direction_code", "안전표지종별일련번호": "kind", "안전표지설명": "description",
        "duplicate_identity": "duplicate_identity",
    }),
    "direction": ("direction_signs.parquet", {
        "source_row": "source_id", "sign_type": "kind",
    }),
}


def batches(path, columns):
    files = sorted(path.glob("part-*.parquet")) if path.is_dir() else [path]
    if not files:
        raise ValueError(f"No data files in {path}")
    for file in files:
        yield from pq.ParquetFile(file).iter_batches(batch_size=32768, columns=columns)


def add_layer(connection, source, layer, columns):
    names = list(columns.values())
    attributes = ", ".join(f"{name} TEXT" for name in names)
    connection.execute(f"CREATE TABLE {layer} (id INTEGER PRIMARY KEY, {attributes}, geom BLOB NOT NULL)")
    connection.execute(f"CREATE VIRTUAL TABLE {layer}_rtree USING rtree(id, minx, maxx, miny, maxy)")
    count = 0
    for batch in batches(source, [*columns, "geometry"]):
        values = batch.to_pydict()
        geometries = shapely.from_wkb(values.pop("geometry"))
        projected = shapely.transform(geometries, TO_METERS.transform, interleaved=False)
        bounds = shapely.bounds(projected)
        encoded = shapely.to_wkb(projected)
        data_rows, index_rows = [], []
        for i, (minx, miny, maxx, maxy) in enumerate(bounds):
            if encoded[i] is None:
                continue
            count += 1
            data_rows.append((count, *(values[field][i] for field in columns), encoded[i]))
            index_rows.append((count, float(minx), float(maxx), float(miny), float(maxy)))
        parameters = ",".join("?" for _ in range(len(names) + 2))
        connection.executemany(f"INSERT INTO {layer} VALUES ({parameters})", data_rows)
        connection.executemany(f"INSERT INTO {layer}_rtree VALUES (?, ?, ?, ?, ?)", index_rows)
    connection.execute(f"CREATE UNIQUE INDEX {layer}_source_id ON {layer}(source_id)")
    return count


def build(source, target):
    source, target = source.resolve(), target.resolve()
    if target.is_relative_to(source) or target.suffix != ".sqlite" or target.exists():
        raise ValueError("Choose a new .sqlite path outside the completed STEP 08 directory")
    report = json.loads((source / "quality_report.json").read_text(encoding="utf-8"))
    target.parent.mkdir(parents=True, exist_ok=True)
    temporary = target.with_name(f".{target.name}.{uuid4().hex}.partial")
    counts = {}
    with closing(sqlite3.connect(temporary)) as database, database:
        database.execute("PRAGMA journal_mode=OFF")
        database.execute("PRAGMA synchronous=OFF")
        database.execute("PRAGMA application_id=1162103092")
        database.execute("PRAGMA user_version=1")
        database.execute("CREATE TABLE metadata (key TEXT PRIMARY KEY, value TEXT NOT NULL)")
        for layer, (name, fields) in LAYERS.items():
            counts[layer] = add_layer(database, source / name, layer, fields)
            print(f"{layer}: {counts[layer]}", flush=True)
        database.executescript("""
            CREATE INDEX links_from_node ON links(from_node);
            CREATE INDEX links_to_node ON links(to_node);
            CREATE TABLE turns (node_id TEXT, incoming_link_id TEXT, outgoing_link_id TEXT,
                turn_type_code TEXT, turn_type_label TEXT, turn_operation_code TEXT, association_status TEXT);
            CREATE TABLE classes (source_row TEXT, category TEXT, evidence_status TEXT);
        """)
        for table, filename, fields in (
            ("turns", "turninfo.parquet", ["node_id", "incoming_link_id", "outgoing_link_id", "turn_type_code",
                                         "turn_type_label", "turn_operation_code", "association_status"]),
            ("classes", "safety_sign_classes.parquet", ["source_row", "category", "evidence_status"]),
        ):
            counts[table] = 0
            for batch in batches(source / filename, fields):
                data = batch.to_pydict()
                database.executemany(f"INSERT INTO {table} VALUES ({','.join('?' for _ in fields)})",
                                     zip(*(data[field] for field in fields), strict=True))
                counts[table] += batch.num_rows
        database.executescript("""
            CREATE INDEX turns_pair ON turns(incoming_link_id, outgoing_link_id);
            CREATE INDEX classes_sign ON classes(source_row);
        """)
        for key, value in {"source_run": source.name, "release": report["release"],
                           "crs": CRS, "counts": counts}.items():
            database.execute("INSERT INTO metadata VALUES (?, ?)", (key, json.dumps(value)))
        assert counts["links"] == report["links"]["counts"]["output"]
        assert counts["nodes"] == report["nodes"]["counts"]["output"]
        database.execute("ANALYZE")
    # Existing completed database files are never replaced.
    temporary.rename(target)
    return counts


class SpatialIndex:
    def __init__(self, path: Path):
        self.connection = sqlite3.connect(path.resolve().as_uri() + "?mode=ro", uri=True)
        self.connection.row_factory = sqlite3.Row
        self.metadata = {row["key"]: json.loads(row["value"])
                         for row in self.connection.execute("SELECT * FROM metadata")}

    def close(self):
        self.connection.close()

    def near(self, layer, point, radius):
        if layer not in LAYERS:
            raise ValueError("Unknown layer")
        x, y = point.x, point.y
        return self.connection.execute(
            f"""SELECT feature.* FROM {layer}_rtree AS box CROSS JOIN {layer} AS feature
            WHERE box.minx <= ? AND box.maxx >= ? AND box.miny <= ? AND box.maxy >= ? AND feature.id=box.id""",
            (x + radius, x - radius, y + radius, y - radius),
        )

    def get(self, layer, source_id):
        if layer not in LAYERS:
            raise ValueError("Unknown layer")
        return self.connection.execute(f"SELECT * FROM {layer} WHERE source_id=?", (str(source_id),)).fetchone()
