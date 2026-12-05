# STEP 09 공간 DB와 도로 매칭

## 로컬 실행

STEP 08 Python 가상환경을 사용한다. 기본 공간 DB는 `C:/EasyDrive/data/processed/step09-roads.sqlite`다. 인덱스 빌드는 `step08_latest.json`이 가리키는 완료본을 사용한다. 다른 배포본으로 빌드할 때는 `--db`로 새 출력 파일을 지정하고 `build --source`에 해당 배포본 디렉터리를 전달한다.

```powershell
.\.venv-step08\Scripts\python.exe scripts/road-data/match.py build
.\.venv-step08\Scripts\python.exe scripts/road-data/match.py status
.\.venv-step08\Scripts\python.exe scripts/road-data/match.py route - --candidate 0
.\.venv-step08\Scripts\python.exe scripts/road-data/match.py safety <STEP08-source_row>
.\.venv-step08\Scripts\python.exe scripts/road-data/match.py direction <STEP08-source_row>
```

`route -`는 정규화된 TMAP 경로 객체 또는 앱의 `/api/tmap` 경로 비교 응답을 표준 입력에서 읽는다. `--include-signs`는 두 표지 인덱스에서 경로 주변 후보의 개수와 종류별 최대 30개를 추가한다. 표지 ID 인자는 원본의 품목 일련번호 대신 STEP 08의 `source_row` 값이다. 명령 출력에는 공급자 인증키가 들어가지 않는다. 기본 분석에는 경로 응답을 파일에 저장할 필요가 없으며 앱은 GPS 위치를 브라우저 안에서 현재 경로와 비교한다.

| 방식 | 적용 범위 |
| --- | --- |
| PostgreSQL/PostGIS | 서비스 운영 우선 후보. 정규화 지오메트리의 SRID를 5179로 통일하고 `GiST`와 `ST_DWithin`으로 후보를 조회한다. 방향·노드·회전 키에는 B-tree를 사용한다. 이 개발환경에서 가동 중인 PostGIS는 확인되지 않았다. [PostGIS ST_DWithin](https://postgis.net/docs/ST_DWithin.html) |
| SQLite R*Tree + Shapely | 현재 구현. STEP 08 GeoParquet을 배치로 읽어 외부 로컬 DB에 저장한다. 대략적인 공간 범위를 R*Tree로 검색하고 Shapely로 미터 단위 실제 형상 거리를 계산한다. 빌드가 끝난 DB는 읽기 전용으로 연다. [SQLite R*Tree](https://sqlite.org/rtree.html) |
| GeoParquet + 공간 라이브러리 | 배치 전처리, 공유 및 DB 적재 원본에 적합하다. 현재 파티션 파일만으로 대화형 요청을 처리하면 요청마다 후보 파일을 읽어야 하므로 로컬 분석의 검색 인덱스로는 SQLite를 사용한다. |

### 배포 경계

Vercel은 Next.js UI와 기존 서버 API를 실행한다. 전국 원본, GeoParquet 및 SQLite 인덱스는 프로젝트 외부에서 관리한다. 향후 PostGIS 또는 상시 구동 분석 서비스는 별도 실행환경에 두고 서버 전용 HTTPS 연결로 경로 ID, 필요한 좌표, 배포본과 분석 근거를 주고받을 수 있다. 연결이 없으면 현재와 같이 브라우저의 GPS–TMAP 경로 매칭과 기존 화면을 사용한다. 로컬 Python의 도로망·표지 분석 결과는 현재 Vercel UI에 전달되지 않는다. [Vercel 런타임 파일시스템](https://vercel.com/docs/functions/runtimes)

## 매칭 판단

- TMAP 경로를 진행 방향으로 최대 25m 간격의 표본으로 분석한다. 각 표본에서 거리, 링크의 시작·종료 노드로 확인한 방향, 도로명, 고가·지하차도·교량·터널 등 시설 구조, 인접 표본의 방향 연결성을 함께 비교한다. 양쪽 진행 차선이나 평행 도로 후보가 충분히 구분되지 않거나 인접 결과가 단절되면 신뢰도를 낮춘다. 표본별 `margin`은 후보 점수 차이다.
- GPS는 최근 위치 정확도, 사용할 수 있는 진행 방향, 이전 확정 위치와 다음 위치가 이어질 수 있는 거리·경로 그룹을 비교한다. 서로 다른 경로 후보가 가깝거나 허용 이동 범위를 벗어나면 실시간 준비 여유 계산을 보류한다. 주행 미리보기의 기존 GPS 켜기 동작에서 적용한다.
- 안전표지는 거리, 도로명, 노선번호를 사용해 링크 후보를 제공한다. 공개된 행정안전부 「공공데이터 제공 표준」의 도로안전표지 항목 5에서는 `도로노선방향`을 `01` 상행(종점→기점), `02` 하행(기점→종점), `03` 양방향으로 정의한다. 이 값은 개별 링크의 `F_NODE→T_NODE`나 GPS 방위와 자동 등치할 수 없다. 실제 적용 방향 및 동일 노선 기·종점 근거를 별도로 검증해야 한다. 20차 개정 공지의 첨부 HWPX 본문은 이 환경에서 확인하지 못했다. [도로안전표지 표준 데이터셋](https://www.data.go.kr/data/15028194/standard.do) · [공공데이터 제공 표준 20차 개정 공지](https://www.data.go.kr/bbs/rcr/selectRecsroom.do?originId=PDS_0000000001252) · [행정안전부 표준 안내](https://www.mois.go.kr/frt/sub/a06/b02/openData_3/screen.do)
- 비보호 좌회전은 공식 329 코드와 설명 일치, 동일 배포본·표지 행·정확한 진입/진출 링크와 적용 방향의 별도 검토 기록, 두 링크의 직접 연결, TMAP 좌회전 지시와 링크 형상의 좌회전이 모두 필요하다. `safety --route <경로 JSON> --reviews <검토기록 JSON>`에서만 검토기록을 사용한다. 운영자가 검증한 배열의 필드는 `source_run`, `source_row`, `approach_link`, `exit_link`, `verified_direction_code`, `review_status`, `official_reference`다. 현재 실제 검토기록은 확보하지 않았다.
- 도로표지는 표지 종류, 교차로·연결로 노드 유형, 인접 링크 연결 구조와 거리로 후보를 좁힌다. 해당 설치 방향과 접근로가 확인되기 전에는 후보 상태로 제공한다. TURNINFO는 확정된 연속 링크 순서와 직접 연결 노드를 사용해 결합하고 원 코드, 운영시간 코드, 연결 검증 상태를 포함한다. 시간제 일정과 교차로 확장 노드의 통행 가능성이 확인되지 않은 상태에서 새 안내를 활성화하지 않는다.

`verified`는 해당 알고리즘의 근거 기준 충족을 뜻한다. 현장 검증이나 확률 보정으로 얻은 신뢰도가 아니다. `uncertain`은 후보가 있으나 구분 근거가 부족한 상태이고, `unconfirmed`는 유효 후보나 증거가 없는 상태다. 신규 주행 특화 안내에는 별도 `guidance_eligible`가 필요하다. GPS는 `verified`일 때만 Action Margin에 연결한다.

## 검증 결과

- 전국 DB에서 링크 1,583,274개, 노드 1,196,087개, 유효 좌표 안전표지 49,942개, 도로표지 223,932개와 TURNINFO 44,108개를 확인했다. SQLite 무결성 검사, 레이어별 R*Tree 개수 대조 및 실행계획의 공간 인덱스 사용 검사를 통과했다.
- 조회한 부산 TMAP 옵션 0·2·3이 동일 후보를 반환했다. 경로 표본 218개는 검증 완료 143개, 불확실 26개, 미확인 49개였다. 도로표지 주변 후보 39건이 있었고, 확정 링크 순서에 결합된 TURNINFO는 이 경로에서 없었다. 회전 결합과 시간제 안내 차단은 별도 회귀 테스트에서 확인했다.
- 서울·대전·전남광주통합특별시 광주권·강릉·제주 시가지와 서귀포에서 실제 링크 후보를 확인했다. 제주공항 인근의 첫 시험 좌표는 125m 범위에 링크가 없어, 반경을 넓혀 최근접 링크가 약 253m임을 확인했다. 실제 안전표지와 분기점표지는 후보를 반환했으며 해당 방향에 대한 신규 안내는 활성화되지 않았다.
- Python 11건, Node.js 5건, ESLint, TypeScript 및 Next.js 프로덕션 빌드가 통과했다. 실제 차량 GPS 신뢰도와 비보호 좌회전 적용 방향, PostGIS 적재·배포 연결은 후속 검증이 필요하다.
