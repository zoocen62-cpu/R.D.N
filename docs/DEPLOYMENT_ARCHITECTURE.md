# R.D.N 전국 공간 분석 배포 설계

검토일 2026-12-05 KST. 기존 Windows SQLite의 읽기 전용 계측과 공개 공식 문서를 근거로 작성했다. 아키텍처 제안과 비용·처리량은 아직 검증할 가정이다.

Neon Launch 전환 후 전국 적재, 읽기 역할과 실제 PostGIS 비교 결과는 [PoC-04~06 결과](NEON_POC.md#poc-0406-전국-적재-및-운영-준비)에 기록한다. 아래 Free 한도 및 추정치는 초기 설계의 기준이다.

## 1. 결론과 목표 구조

Neon PostgreSQL + PostGIS는 **Vercel의 요청 경로에서 Windows Python·SQLite 의존을 제거하는 데 적합**하다. 전국 서비스와 기존 Next.js·React·TypeScript·Tailwind·GitHub를 유지한다. 로컬 Python·GeoPandas·Pyogrio는 배포본 검증, 정규화, 전처리, 검토된 근거 생성 및 다음 릴리스 준비를 담당한다. Vercel Node.js Route Handler는 PostGIS에서 후보와 기하 측정 결과를 일괄 조회하며 TypeScript가 방향·연결성 랭킹, 근거 판정 및 안내 이벤트를 조립한다. 브라우저 GPS 진행·이탈·음성, 기존 난이도 점수와 경로 추천 알고리즘은 현재 위치에서 유지한다.

**Free는 최적화한 전국 단일 스냅샷 검증 후보이며 전국 운영 용량으로 채택하기에는 여유가 부족하다.** 현 SQLite는 709,656,576 bytes이고, PostgreSQL 초기 적재량 추정은 0.72–0.98 GB, 운영 여유 포함 0.86–1.28 GB다. 병행 전량 갱신 시 두 사본만 약 1.43–1.96 GB가 필요할 수 있다. Free 도입 판단은 승인 후 실제 PostgreSQL 적재 계측과 Neon의 논리 스토리지 집계로 확정한다. 저장 공간과 별도로 월 100 CU-hours·5 GB 전송 제한도 운영 가용성에 영향을 준다.

## 2. 기존 구현과 실제 데이터

파일은 `C:/EasyDrive/data/processed/step09-roads.sqlite`이며 709,656,576 bytes(709.66 MB, 676.78 MiB)다. 메타데이터는 `[2026-12-01]NODELINKDATA` 및 `step08-20261204T160617Z-04320abc`를 가리킨다. 4,096-byte 페이지 173,256개, freelist 0개다. `COUNT(*)`, `SUM(length(geom))` 및 읽기 전용 파일의 B-tree·overflow 페이지 순회로 측정했다. venv SQLite는 `dbstat`를 제공하지 않아 구조 페이지를 직접 합산했으며, 중복 없이 파일 전체를 설명했다. 아래 바이트에는 각 구조의 내부 페이지 여유가 포함되고 WKB는 테이블 할당량에 이미 포함된다.

| SQLite 구조 | 건수 | 테이블 할당 bytes | 일반 인덱스 bytes | R-tree bytes | WKB bytes |
| --- | ---: | ---: | ---: | ---: | ---: |
| nodes | 1,196,087 | 78,217,216 | 22,818,816 | 65,810,432 | 25,117,827 |
| links | 1,583,274 | 325,033,984 | 90,599,424 | 87,199,744 | 203,857,834 |
| turns | 44,108 | 3,604,480 | 1,306,624 | 0 | 0 |
| safety | 49,942 | 3,960,832 | 659,456 | 2,678,784 | 1,048,782 |
| direction | 223,932 | 11,722,752 | 3,235,840 | 12,177,408 | 4,702,572 |
| classes | 10,358 | 475,136 | 139,264 | 0 | 0 |
| metadata / sqlite_stat1 / sqlite_schema | 4 / 21 / 시스템 | 12,288 | 4,096 | 0 | 0 |
| 합계 | | 423,026,688 | 118,763,520 | 167,866,368 | 234,727,015 |

- MULTILINK는 SQLite에 적재돼 있지 않다. STEP 08 산출물 `multilink.parquet`에서 19,597건, 파일 230,773 bytes를 확인했다. TURNINFO 원본 정규화 Parquet는 44,108건, 1,952,335 bytes이며 SQLite는 필요한 열만 사용한다. 공공 안전표지 범위와 결측 상태는 기존 STEP 08 품질 보고서에 따른다. 건수는 배포본의 실측이며 전국 모든 표지가 확보됐다는 의미는 아니다.
- SQLite는 Geometry를 EPSG:5179(미터)의 순수 WKB BLOB으로 저장하고 SRID를 메타데이터로 관리한다. 입력 WGS84는 항상 X=경도, Y=위도로 투영한다. 링크·노드·안전표지·도로표지마다 별도 R-tree가 있고 node·parent·rowid 섀도 테이블을 사용한다. 4개 R-tree의 건수는 각 레이어와 일치했다. 조회 계획은 R-tree 경계 후보 조회 후 정수 PK로 원본 행을 가져온다. 링크 시작·종료 노드, 원천 ID, 턴 링크 쌍, 표지 분류에 B-tree를 쓴다.

| 기능 | 실제 의존과 이전 경계 |
| --- | --- |
| STEP 08 전처리 | `scripts/road-data/preprocess.py`, `sign_rules.py` 및 관련 Python 모듈. GeoPandas·Pyogrio·Shapely·PyArrow와 Parquet 배포본, 분류 코드·설명·품질 보고서를 재사용한다. |
| STEP 09 공간 조회 | `spatial_index.py`가 R-tree와 WKB를 생성하고 SQLite 읽기 전용 조회를 제공한다. `road_matching.py`는 투영, WKB 해석, 일정 간격 경로 표본, 링크 방향·도로명·오프셋·시설 코드·진행 연결성으로 후보를 평가한다. |
| 안전표지·도로표지·비보호 좌회전 | Python이 공간 후보와 연결을 평가한다. 비보호 좌회전은 별도 리뷰, 코드와 설명, 방향, 접근/출구 링크와 좌회전 연결을 검증한다. 검토 파일 `step09-verified-signs.json`은 이번 계측 시 없음. 도로표지 접근 방향 미확인 후보는 경로 안내 근거로 격상하지 않는다. |
| 합류·분기 | Python이 진출입점 전후 표준 링크와 공유 노드·교차로 구조 및 인근 표지를 검증한다. TypeScript `route-traffic.ts`가 이를 TMAP 경로의 방향·진입 후 혼잡과 결합한다. |
| 실시간 Python 연결 | `src/lib/server/merge-context.ts`가 `.venv-step08/Scripts/python.exe`와 `match.py merge-context`를 실행한다. Windows 개발 환경 전용, 동시 프로세스 2개, 제한 8초. `/api/route-conditions`는 메모리에 남은 정규화 경로를 사용하며 Vercel에서는 로컬 분석을 unavailable로 처리한다. |
| 운전 난이도·Action Margin·GPS | `action-margin.ts`, `driving-difficulty.ts`, `route-recommendation.ts`, `live-navigation.ts`, `route-position.ts`, `route-departure.ts`는 TypeScript다. Python과 DB는 선택적 검증 근거만 공급한다. 사고·기상·경로 API는 기존 흐름을 유지한다. |

## 3. Neon 공식 기능과 제약

다음 수치는 2026-12-05 KST 확인 기준이다. 0.5 GB 또는 50 CU-hours를 안내하는 과거 자료 대신 현재 가격표와 플랜 문서를 적용했다.

| 항목 | 확인 결과 |
| --- | --- |
| Free 저장·컴퓨팅·전송 | DB 1 GB/프로젝트, 계정 합계 20 GB, 프로젝트 최대 100개. 월 100 CU-hours/프로젝트, 최대 2 CU, 공개 egress 월 5 GB/프로젝트(해당 프로젝트 서비스 공유). 월 CU·전송량을 소진하면 다음 청구 기간 또는 업그레이드까지 compute가 중지된다. 저장 초과 시 저장을 증가시키는 작업이 실패한다. Free를 유지한 채 유료 초과 사용이 자동 적용된다고 가정하지 않는다. [요금표](https://neon.com/pricing) · [플랜 문서](https://neon.com/docs/introduction/plans) |
| 연결 | 관리형 PgBouncer transaction pooling, pooled 호스트에 `-pooler`. 최대 10,000 풀 클라이언트 연결이며 실행 가능한 DB 쿼리 수는 compute와 풀 한도로 제한된다. 문서 예시의 0.25 CU 직접 최대 설정은 112개이고 예약 슬롯 때문에 실제 앱 사용량은 더 적다. 풀은 user/database마다 일반적으로 설정된 `max_connections`의 90%를 상한으로 사용한다. 계정별 실제 값은 후속 PoC에서 확인한다. [연결 풀링](https://neon.com/docs/connect/connection-pooling) |
| Scale to Zero | Free는 유휴 5분 후 suspend를 비활성화할 수 없다. 공급자는 보통 수백 ms 재개로 안내하지만 요청 지연 보장이 아니다. Vercel 함수 기동, TLS, 풀 대기, 차가운 DB 페이지는 따로 계측한다. [플랜 문서](https://neon.com/docs/introduction/plans) · [요금·재개 FAQ](https://neon.com/pricing) |
| PostGIS | 공식 확장 표 기준 PG14–16은 3.3.10, PG17은 3.5.7, PG18은 3.6.4, PG19 열은 3.7.0이다. 신규 적용 후보는 PostgreSQL 17이며, 계정에서 선택할 수 있는 엔진과 실제 버전은 승인 후 `pg_available_extensions`와 `PostGIS_Full_Version()`으로 확인한다. [확장 목록](https://neon.com/docs/extensions/pg-extensions) |
| 브랜치·복구 | Free는 프로젝트당 10개 브랜치, 수동 스냅샷 1개, Instant Restore 최대 6시간 또는 변경량 1 GB 제한이다. 예약 백업을 Free 운영 요건으로 간주하지 않는다. 브랜치는 copy-on-write이나 갱신으로 갈라진 데이터와 compute가 사용량을 늘린다. 복구 기간을 넘는 보존은 기존 공개 배포본·Parquet 및 승인된 독립 백업으로 설계한다. [플랜 문서](https://neon.com/docs/introduction/plans) · [브랜치](https://neon.com/branching) |
| 리전 | 신규 Postgres AWS는 버지니아, 오하이오, 오리건, 프랑크푸르트, 런던, 싱가포르, 시드니, 상파울루. 문서에 서울은 없으며 Azure의 기재된 리전은 신규 프로젝트를 받지 않는다. 후보는 Neon AWS 싱가포르와 Vercel 함수 `sin1`을 함께 배치하고, 국내 단말→서울 `icn1`→싱가포르 교차 구성과 비교한다. 플랜별 실제 선택 가능 여부는 배포 승인 후 확인한다. [Neon 리전](https://neon.com/docs/introduction/regions) · [Vercel 리전](https://vercel.com/docs/regions) |
| Vercel 연동과 약관 | Marketplace Vercel-managed 연동은 프로비저닝·환경변수·Preview 브랜치가 가능하다. 초기에는 명시적으로 분리된 비밀값·Preview 읽기 권한을 검토하고 자동 프로비저닝은 별도 승인 대상으로 둔다. Neon 약관은 Databricks의 제품별 부속약관 및 계약을 참조한다. 정부 데이터와 TMAP의 원천 제공 계약을 별도로 확인하고 해외 리전 전송과 데이터 보존 정책을 확정한다. [Vercel 연동](https://neon.com/docs/guides/vercel-managed-integration) · [Neon 제품 약관](https://neon.com/platform-terms) · [TMAP 약관](https://tmapapi.tmapmobility.com/terms.html) |

## 4. PostgreSQL 예상 저장 공간과 최적화

**PoC-02 후속 실측**에서 단일 릴리스 전체 DB 예상 범위는 **858–989 MB**, 일반 추정은 **900 MB**로 갱신됐다. 운영 여유 20%를 두면 **1,029–1,186 MB**를 예상한다. 아래 표는 적재 전 설계 가정이며 판단은 [PoC-02 최종 검증](NEON_POC.md#poc-02-대표-표본-적재-최종-검증)을 따른다.

**PoC-03-A 후속 검증**에서 원천 ID의 무손실 32비트 오프셋 표현과 코드 저장 구조를 적용한 임시 후보는 표본 실측 **6,955,008 bytes**로 PoC-02 기준 대비 **12.83%** 줄었다. 전국 추정은 **756–868 MB**, 일반 **792 MB**, 20% 운영 여유 포함 **907–1,041 MB**다. 800 MB 목표는 일반 초기 추정에서만 충족한다. Free 1GB의 실제 프로젝트 저장량·갱신 피크 및 전체 어댑터 동등성은 후속 검증 대상이다. [PoC-03-A 저장 구조 및 인덱스 최적화](NEON_POC.md#poc-03-a-저장-구조-및-인덱스-최적화)

**PoC-03-B**에서 SQLite를 기본으로 유지하면서 Next.js의 `postgis-poc` 명시 선택을 연결했다. 추가 인덱스 없이 동일한 약 1% 표본을 최적화 스키마에 복제했으며 SQL DB는 복제 말미 약 **31.78MB**였다. 대표 링크 ID는 일치했고 합류 안내는 네트워크 누락 가능성으로 차이가 확인됐다. 운영 전 전체 후보/교차로 증거 동등성, 읽기 전용 운영 역할, Neon 청구 저장량 및 리허설 피크를 확인해야 한다. [PoC-03-B 구현 및 검증](NEON_POC.md#poc-03-b-명시적-postgis-테스트-어댑터)

아래는 **예상치**이며 1 MB=1,000,000 bytes로 표시했다. 전체 행 수와 실측 WKB를 기준으로 PostgreSQL 페이지·행 헤더, null bitmap·정렬, PostGIS Geometry 헤더 및 필요 시 TOAST, GiST와 B-tree 할당을 범위로 잡았다. Geometry를 별도 행으로 적재한다는 뜻이 아니며, 중복 합산을 피하기 위해 용량표에서만 분리했다. 인덱스 크기 가정의 기준은 SQLite 실측 B-tree 약 119 MB, R-tree 약 168 MB이며 PostgreSQL의 fillfactor와 페이지 분할에 따라 달라진다.

| PostgreSQL 구성 | 예상 MB | 산정 기준 |
| --- | ---: | --- |
| 노드 속성·행 | 60–82 | 약 1.20M행 × 50–69 bytes |
| 링크 속성·행 | 140–200 | 약 1.58M행 × 88–126 bytes |
| TURNINFO | 4–8 | 44,108행, 코드·연결과 검증 상태 |
| MULTILINK | 2–4 | 19,597행, 코드·참조 속성. SQLite에는 없음 |
| 안전표지 속성·행 | 4–8 | 49,942행, 원천 식별·방향·설명 |
| 도로표지 속성·행 | 12–21 | 223,932행, 유형·원천 식별 |
| 사전 계산 분석 및 분류 | 1–3 | 기존 10,358 분류 및 초기 검토 근거. 대규모 사전 계산은 별도 |
| Geometry 및 직렬화 여유 | 252–305 | 실측 WKB 234.73 MB + 약 7–30% |
| 공간 인덱스 | 125–180 | GiST, 필요한 레이어만 생성 |
| 일반 인덱스 | 115–165 | 참조·PK·조인·유효 릴리스 인덱스 |
| 메타데이터와 시스템 여유 | 2–5 | 릴리스·통계·카탈로그 여유 |
| **초기 합계** | **717–981** | fresh load, 단일 릴리스 |
| **운영 합계** | **860–1,275** | 초기 합계에 20–30% 여유 적용. 전체 두 번째 릴리스와 복구 이력 별도 |

공개 배포 전 `pg_total_relation_size`, `pg_relation_size`, `pg_indexes_size`, `pg_column_size`와 Neon 논리 저장량을 비교한다. Free라면 운영 여유 20% 및 계획된 갱신을 포함해 1 GB 미만이 실제로 검증되어야 한다. 데이터 유지에 충분해도 CU와 egress가 고갈되면 전국 공간검색이 중단되므로 운영 비용 계획이 필요하다.

SHP·DBF·CSV, 사진, 소스 설명 중 런타임에 불필요한 긴 텍스트와 GIS 중간 산출물은 기존 로컬에 보존한다. 중복·미승인 매핑은 배포본 기준으로 검토하고 이력과 제외 사유를 남긴다. 자주 조인하는 참조 키는 숫자형이 실제 범위·선행 0·원천 규격을 보존하는지 확인한 뒤 `bigint` 또는 별도 내부 ID를 쓴다. 분류·상태는 작은 코드와 사전으로 저장하며 원천 ID가 문자열이어야 하면 그대로 유지한다. 링크는 GiST 하나와 시작·종료 노드용 B-tree를 우선 테스트한다. 현재 핫패스에서 PK로 접근하는 노드용 GiST는 실제 쿼리 계획을 확인한 뒤 필요시 추가한다. 방향·길이·교차로 분기 수처럼 원천자료로 재현 가능한 값은 전처리에서 버전 관리한다. 공간 매칭용 링크의 원래 Geometry와 정점 순서를 보존한다. 화면용 단순화는 별도이고, 램프·평행도로·고가도로·교차로 골든 테스트에서 차이가 없어야 한다. 대한민국 전국 링크·노드 범위는 유지한다.

## 5. 질의, 테이블, 어댑터 설계

| 제안 테이블 | 핵심 데이터 및 제약 |
| --- | --- |
| dataset_releases | 릴리스·원본 해시·배포본·좌표계·승인/활성 상태, 유효 데이터 버전 원자적 전환 |
| road_nodes / road_links | 릴리스와 원천 ID, 연결 노드 FK, 도로·시설 코드, 방향 확인 상태, `geometry(Point,5179)` 및 링크 `geometry(LineString,5179)`. 멀티라인은 기존 연결성 검증을 통과한 경우만 라인으로 병합하고 불연속 기하는 별도 보존·미확인 처리 |
| turn_rules / multilink_attributes | incoming/outgoing 링크·접속 노드, 순서, 코드, association 상태 및 증거. MULTILINK는 부속 속성으로 보존 |
| safety_signs / direction_signs / sign_classes | 릴리스·원천 행/기관·원천 코드·정규화 코드·방향·공간포인트·분류 근거 |
| reviewed_sign_applications / junction_context | 배포본·표지·접근/출구 링크·진행 방향·검토 출처와 상태·승인 기록. 교차로·분기 연결 및 국소 구조. 불확실·미확인 별도 |

공통 인터페이스는 서버 전용 `analyzeRouteContext(route, release, signal)`과 내부 배치 후보 조회를 계약으로 두고 기존 `MergeAnalysis`와 동일한 상태 및 출처를 유지한다. 로컬 `sqlite` 어댑터는 기존 Python CLI와 DB를 그대로 호출하고, `postgis` 어댑터는 Node.js Route Handler에서 매개변수화된 쿼리를 실행한다. `disabled`는 검증된 공간 근거가 없는 배포용 상태로 사용한다. `SPATIAL_DB_PROVIDER=sqlite|postgis|disabled`를 서버에서 검증한다. 사용자 기본값인 전국 `SERVICE_REGION`은 DB 접속 리전과 별도다. 변경 범위는 신규 저장소 인터페이스·PostGIS 질의/스키마, 기존 `merge-context.ts` 경계·route-conditions 연결 및 동등성 테스트다. 난이도, 추천, Action Margin 및 PWA 계약은 유지한다.

1. 좌표 입력은 WGS84 순서 확인 후 `ST_Transform`으로 EPSG:5179로 바꾼다. 인덱스가 있는 저장 컬럼에는 요청마다 변환을 적용하지 않는다.
2. 경로별 표본을 ordinal·continuity group과 함께 한 번에 보내고 `ST_DWithin` 및 GiST로 반경 후보를 좁힌다. 레퍼런스 동등성 단계에서는 기존 bounding box 후보와 GEOS 거리 판정 결과를 각각 기록한다. `ST_Distance`는 미터 거리, `ST_ClosestPoint`와 `ST_LineLocatePoint`는 투영점과 링크 진행 비율 계산에 쓴다. `ST_Azimuth`는 국소 접선 각도를 반환하므로 라디안→도 변환, 방위 래핑 및 영거리 처리를 고정한다. `ST_Intersects`는 형상 교차 후보용이며 평면 교차만으로 고가·지하나 연결 여부를 확정할 수 없다. [PostGIS 함수 및 인덱스 참조](https://postgis.net/docs/manual-3.4/reference.html)
3. TypeScript로 Python의 후보 랭킹과 인접 전이, 불확실성과 근거 판정을 재현한다. 순위만으로 비보호 좌회전, 적용 차선 또는 신호 현시를 추정하지 않는다. TOP K는 거리순 고정 대신 방향·도로 등급·노드 관계를 고려한 후 적용하고 컷오프로 정답 후보가 빠지지 않는지 검증한다.
4. GPS fix마다 DB를 호출하지 않는다. 비교 3개는 한 요청·제한된 DB 배치로 분석하며 선택 경로 상세와 재탐색만 추가 분석한다. 같은 경로·릴리스 작업은 짧은 프로세스 메모리에서 합치고 TMAP 보존 정책과 기존 사용 기한을 적용한다. DB 지연 시 기존 경로와 일반 안내를 유지하고 공간 근거를 미확인으로 표시한다.

## 6. 성능과 예상 비용

Windows 로컬 venv, 읽기 전용 DB, 단일 프로세스, 반복 전 워밍업 기준이다. 전국 8곳(서울·부산·대전·광주·속초·제주 등)에서 각 시나리오 96회, 실제 레이어 위치에서 160회 계측했다. 공급자 호출, Python 프로세스 시작, 전체 경로 파싱 및 네트워크를 포함하지 않는다.

| 조회 | p50 / p95 ms | 경계 |
| --- | ---: | --- |
| 링크 40m R-tree | 0.063 / 0.080 | 8개 지점 bbox, 조회 후보 0–6 |
| 안전표지 100m R-tree | 0.058 / 0.203 | 일반 표본 모두 결과 없음. 실제 표지점은 0.122 / 0.309, 6–85건 |
| 도로표지 100m R-tree | 0.058 / 0.073 | 일반 표본 0–2건. 실제 표지점은 0.066 / 0.087, 1–8건 |
| 링크 40m 방향 평가 | 0.186 / 0.517 | 실제 링크 위치와 고정 방향 90도, 0–8건 |
| 3개 후보 × 100개 지점 조회 대용 | 24.89 / 33.63 | 300개 bbox 조회 반복. 실제 후보 3개 전체 분석 시간과 별도 |

Neon/Vercel 실측은 없다. PoC 초기 검증 목표는 같은 리전 기준 공간검색 hot p95 ≤500ms(3개 후보 묶음, 300표본), cold p95 ≤2초, 쿼리 예산 1.5초, 공급자 경로 API 시간은 별도다. 합류·복잡 교차로 쿼리는 bbox/GiST 후보에서 공유 노드 집계, 비보호 좌회전은 검토 레코드의 접근·출구 키 조인, 재탐색은 새 경로만 재평가한다. 긴 경로·도심 후보 과밀·멀티라인 처리·결과 전송·풀 대기를 계측한다. 요청당 작은 DTO를 반환하고 동일 경로 작업을 합치며, 쿼리 타임아웃과 동시 분석 제한을 둔다. 1·5·20 동시 요청, 5분 유휴 후 첫 요청, 재탐색 급증, 릴리스 교체 중 조회에서 p50/p95/p99·오류·CU·전송량을 비교한다. 예를 들어 DB→앱 30 KB/분석이면 5 GB는 이론상 약 16.7만 분석 응답 분량이며 기타 쿼리·응답 크기·공유 egress는 별도로 차감한다.

Launch 추정은 `CU-hours × $0.106 + GB-month × $0.35 + 복구 이력 GB-month × $0.20`다. 평균 스토리지 1.2 GB와 이력 0.5 GB를 가정하면 월 25 / 100 / 250 CU-hours에서 **$3.17 / $11.12 / $27.02**다. 500 GB 초과 공개 egress $0.09/GB, 추가 브랜치·스냅샷·Vercel·TMAP·세금 및 환율은 예시에서 제외한다. Free는 모든 한도 충족 시 $0이고 초과 시 기능 중단 가능성이 있다. [Neon 플랜 가격표](https://neon.com/docs/introduction/plans)

## 7. 이전과 동등성 검증 계획

1. 사용자 승인 후 동일 전국 배포본의 행 수·해시·유효 Geometry·원천 코드·중복/제외 사유를 고정한다. 원본과 SQLite를 유지한다.
2. 별도로 승인된 PoC에서 PostgreSQL·PostGIS 버전과 EPSG:5179/PROJ를 확인한다. DDL과 스테이징 테이블을 준비하고, 검증된 Parquet를 스트리밍 배치로 변환해 direct 연결의 COPY로 적재한다. 인덱스는 대량 삽입 후 생성하고 통계를 수집한다. 스테이징과 이전 릴리스를 함께 둘 때 필요한 쓰기 공간을 사전에 확인한다.
3. 전국 건수·원천 ID·고유성·참조 무결성·분류 상태·좌표 대조를 자동화한다. 기존 도로 방향, 접속 순서, 투영점과 차이를 비교한다. 허용오차 초안은 동일 입력에서 오프셋/투영 0.5m, 방향 1°이며 후보 누락·정반대 방향·검증 상태 승격은 실패로 본다. 골든 샘플에는 도심, 도서, 평행·역방향 링크, 고가·지하차도, 터널, 나들목·램프, 3지/4지 교차로, 오류·경계 좌표와 끊어진 멀티라인을 넣는다.
4. SQLite와 PostGIS 어댑터를 같은 입력으로 병행 비교한다. 후보 ID, 점수 순서, 방향/연결 근거, 비보호 좌회전·정체 합류 이벤트와 기존 난이도 결과를 확인한다. 리뷰 데이터가 없는 경우 양쪽 모두 비보호 안내를 생성하지 않아야 한다. 허용된 실제 TMAP 응답은 사용 허용 기간·범위에서만 비교하고 나머지는 모의 입력과 공공 GIS를 사용한다. 누락·타임아웃·DB 중단·한도·단절 상황을 별도 재현한다.
5. 저장량과 갱신 피크를 실측하고 Preview에서 읽기 전용 역할로 성능·오류와 모니터링을 확인한다. 승인 후 릴리스 참조를 원자적으로 전환하고 문제가 생기면 이전 릴리스 또는 공간 기능 비활성 상태로 되돌린다. 기존 SQLite를 로컬 회귀 기준으로 보존한다.

예상 작업시간은 승인 후 1인 기준 **5–9 작업일**이다. 추출·스키마/측정 1–2일, SQL·TypeScript 어댑터 2–3일, 동등성·부하·복구 2–4일이다. 실제 스마트폰 주행 일정과 추가 데이터 승인·정제 기간은 별도다.

## 8. 보안, 대안 및 승인 항목

- `DATABASE_URL`은 서버 런타임 pooled 읽기 전용 계정, `DATABASE_URL_UNPOOLED`는 승인된 적재·관리의 제한된 direct 역할 전용이다. 런타임이 direct 비밀을 갖지 않도록 분리하고 TLS 및 최소 권한, Preview/Production 자격증명 분리·회전을 적용한다. 서버 로그에 연결 문자열, 요청 좌표나 쿼리 인자를 기록하지 않는다. 공급자 응답, GPS, 민감 위치 이력을 Neon에 영구 저장하지 않는다. 기존 `.env.local`, `.gitignore`와 AGENTS.md를 그대로 사용하며 이번 검토에서 환경변수를 변경하지 않았다.
- Free가 부족하면 ① 전국 필수 컬럼과 실제 쓰는 인덱스만 더 줄여 단일 릴리스를 재측정 ② 승인된 유료 Launch에서 전국·갱신 여유 확보 ③ 관리형 PostGIS의 서울 리전 또는 기존 인프라의 PostgreSQL/PostGIS를 비교 ④ 공간 분석을 로컬 SQLite로 계속 검증하면서 Vercel에서는 미확인 상태로 제공하는 단계 배포를 비교한다. 별도 프로젝트에 지역을 분할해 무료 한도를 맞추는 방안은 운영 후보에서 제외한다.
- 사용자 결정이 필요한 사항은 PoC 착수와 사용할 환경, 싱가포르 해외 리전 허용 또는 국내 리전 우선 여부, 전국 운영 비용 상한과 갱신/복구 요건, Preview 데이터 접근 방식이다. 유료 가입·외부 연결·적재·배포·Push는 각 단계 승인 후 진행한다.
- STEP 16-A는 조건부 완료, STEP 16-B는 Stitch 확정까지 보류한다. STEP 17은 실제 TMAP 재탐색 전체 파이프라인과 실제 스마트폰 주행을 필수로 유지하며, PostGIS PoC가 승인된 경우에만 SQLite 동등성과 지연·실패 검증을 추가한다. STEP 18의 Vercel 배포는 별도 승인과 용량·보안·복구 검증을 전제로 한다. STEP 01~18 번호는 유지한다.

이번 검토에서 계정 또는 프로젝트 생성, DB 연결 및 확장 활성화, 데이터 이전, 서비스 가입과 배포를 수행하지 않았다.
