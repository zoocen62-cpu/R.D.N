const segments = `
  SELECT r.*, ST_Transform(ST_SetSRID(ST_GeomFromGeoJSON(r.shape),4326),5179) AS line
  FROM jsonb_to_recordset($1::jsonb) AS r(ordinal int, continuity int, start_m float8, end_m float8, name text, facility int, shape json)
`;

export const routeCandidatesQuery = `
WITH metadata AS (
  SELECT jsonb_object_agg(key,value) AS values
  FROM rdn_poc03b.metadata WHERE key IN ('id_encoding','dataset_scope','source_release','crs')
), segments AS (${segments}), sized AS (
  SELECT segments.*, ST_Length(line) AS length, ceil(ST_Length(line)/25)::int AS count FROM segments
  CROSS JOIN metadata m WHERE m.values->>'id_encoding'=$2 AND m.values->>'dataset_scope'='sample' AND m.values->>'crs'='EPSG:5179'
), total AS (SELECT COALESCE(sum(count),0) AS count FROM sized), probes AS (
  SELECT s.*, n, (n+.5)*s.length/s.count AS along
  FROM sized s CROSS JOIN total t CROSS JOIN LATERAL generate_series(0, CASE WHEN t.count<=1800 THEN s.count-1 ELSE -1 END) n
  WHERE s.length>0
), samples AS (
  SELECT *, ST_LineInterpolatePoint(line,along/length) AS point,
    degrees(ST_Azimuth(ST_LineInterpolatePoint(line,greatest(0,along-5)/length),
                        ST_LineInterpolatePoint(line,least(length,along+5)/length))) AS direction
  FROM probes
)
SELECT (SELECT count FROM total)::int AS samples_requested,(SELECT values FROM metadata) AS metadata,
  COALESCE((SELECT jsonb_agg(jsonb_build_object('group',s.continuity,'meters',s.start_m+(s.end_m-s.start_m)*s.along/s.length,
      'candidates', COALESCE(neighbors.rows,'[]') ) ORDER BY s.ordinal,s.n)
    FROM samples s LEFT JOIN LATERAL (
      SELECT jsonb_agg(row_to_json(c)) AS rows FROM (
        SELECT l.source_id AS id,l.from_node AS "from",l.to_node AS "to",l.name,l.kind,s.name AS route_name,s.facility,
          ST_Distance(s.point,g.shape) AS distance,g.length,
          located.fraction*g.length AS along,
          CASE WHEN least(e.fwd,e.bwd)<=40 AND abs(e.fwd-e.bwd)>=2 THEN
            abs(mod((degrees(ST_Azimuth(
              ST_LineInterpolatePoint(g.shape,greatest(0,located.fraction-5/NULLIF(g.length,0))),
              ST_LineInterpolatePoint(g.shape,least(1,located.fraction+5/NULLIF(g.length,0)))))
              -s.direction+540)::numeric,360)-180)::float8
          END AS angle
        FROM rdn_poc03b.links l
        JOIN rdn_poc03b.nodes a ON a.source_id=l.from_node JOIN rdn_poc03b.nodes b ON b.source_id=l.to_node
        CROSS JOIN LATERAL (SELECT CASE WHEN GeometryType(l.geom)='LINESTRING' THEN l.geom ELSE ST_LineMerge(l.geom) END raw) m
        CROSS JOIN LATERAL (SELECT ST_Distance(ST_StartPoint(m.raw),a.geom)+ST_Distance(ST_EndPoint(m.raw),b.geom) fwd,
                                   ST_Distance(ST_StartPoint(m.raw),b.geom)+ST_Distance(ST_EndPoint(m.raw),a.geom) bwd) e
        CROSS JOIN LATERAL (SELECT CASE WHEN e.bwd<e.fwd THEN ST_Reverse(m.raw) ELSE m.raw END shape,ST_Length(m.raw) length) g
        CROSS JOIN LATERAL (SELECT CASE WHEN GeometryType(g.shape)='LINESTRING' AND g.length>0
                                  THEN ST_LineLocatePoint(g.shape,s.point) END fraction) located
        WHERE l.use_code IS DISTINCT FROM true AND ST_DWithin(l.geom,s.point,40) AND located.fraction IS NOT NULL
        ORDER BY distance,id LIMIT 81
      ) c
    ) neighbors ON true),'[]') AS samples
`;

export const topologyQuery = `
WITH segments AS (${segments}), pairs AS (
  SELECT DISTINCT * FROM jsonb_to_recordset($2::jsonb) AS p(incoming int,outgoing int,node int)
), used_links AS (SELECT value::int AS id FROM jsonb_array_elements_text($3::jsonb)),
used_nodes AS (
  SELECT l.from_node AS node FROM used_links u JOIN rdn_poc03b.links l ON u.id=l.source_id
  UNION SELECT l.to_node FROM used_links u JOIN rdn_poc03b.links l ON u.id=l.source_id
),
adjacency AS (
  SELECT p.node, n.kind, count(DISTINCT CASE WHEN l.from_node=p.node THEN l.to_node ELSE l.from_node END)::int AS arms
  FROM used_nodes p JOIN rdn_poc03b.nodes n ON n.source_id=p.node LEFT JOIN rdn_poc03b.links l
    ON (l.from_node=p.node OR l.to_node=p.node) AND l.use_code=false GROUP BY p.node,n.kind
), signs AS (
  SELECT 'safety' AS layer,s.source_id,s.kind,s.geom FROM rdn_poc03b.safety s
    WHERE EXISTS (SELECT FROM segments l WHERE ST_DWithin(s.geom,l.line,45))
  UNION ALL SELECT 'direction',s.source_id,s.kind,s.geom FROM rdn_poc03b.direction s
    WHERE EXISTS (SELECT FROM segments l WHERE ST_DWithin(s.geom,l.line,45))
), sign_evidence AS (
  SELECT DISTINCT ON (s.layer,s.source_id) s.layer,s.source_id,s.kind,
    ST_Distance(s.geom,l.line) AS distance, ST_Intersects(s.geom,l.line) AS intersects,
    l.start_m + (l.end_m-l.start_m)*ST_LineLocatePoint(l.line, ST_ClosestPoint(l.line,s.geom)) AS meters
  FROM signs s JOIN segments l ON ST_DWithin(s.geom,l.line,45)
  ORDER BY s.layer,s.source_id,distance, l.ordinal
)
SELECT COALESCE((SELECT jsonb_agg(row_to_json(a) ORDER BY a.node) FROM adjacency a),'[]') AS nodes,
       COALESCE((SELECT jsonb_agg(row_to_json(t) ORDER BY t.source_row) FROM rdn_poc03b.turninfo t
          JOIN pairs p ON t.incoming_link_id=p.incoming AND t.outgoing_link_id=p.outgoing),'[]') AS turns,
       COALESCE((SELECT jsonb_agg(row_to_json(m) ORDER BY m.source_row) FROM rdn_poc03b.multilink m
          JOIN used_links u ON m.link_id=u.id),'[]') AS multilink,
       COALESCE((SELECT jsonb_agg(row_to_json(s) ORDER BY s.layer,s.distance,s.source_id)
          FROM (SELECT * FROM sign_evidence ORDER BY distance, layer, source_id LIMIT 60) s),'[]') AS signs
`;

export const nationalRouteCandidatesQuery = routeCandidatesQuery
  .replaceAll("rdn_poc03b.", "rdn_national.")
  .replace("->>'dataset_scope'='sample'", "->>'dataset_scope'='nationwide'")
  .replace("->>'crs'='EPSG:5179'", "->>'crs'='EPSG:5179' AND m.values->>'integrity_verified'='1'")
  .replace("'source_release','crs'", "'source_release','crs','integrity_verified'");
export const nationalTopologyQuery = topologyQuery.replaceAll("rdn_poc03b.", "rdn_national.");

export const nationalJunctionQuery = `
WITH actions AS (
  SELECT a.*, n.kind, n.geom
  FROM jsonb_to_recordset($1::jsonb) AS a(sequence int, node int, incoming int, outgoing int, lon float8, lat float8, arms int)
  JOIN rdn_national.nodes n ON n.source_id=a.node
  WHERE (n.kind=106 OR (n.kind=101 AND a.arms>=3))
    AND ST_DWithin(n.geom,ST_Transform(ST_SetSRID(ST_MakePoint(a.lon,a.lat),4326),5179),45)
)
SELECT a.sequence,a.node,a.incoming,a.outgoing,a.arms,
  ((SELECT count(*) FROM rdn_national.safety s WHERE ST_DWithin(s.geom,a.geom,100)) +
   (SELECT count(*) FROM rdn_national.direction s WHERE ST_DWithin(s.geom,a.geom,100)))::int AS "nearbySigns"
FROM actions a ORDER BY a.sequence
`;
