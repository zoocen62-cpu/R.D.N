# R.D.N V2.0 후속 개발 계획

기존 STEP 01~18의 번호를 유지한다. 대한민국 전국을 대상으로 기존 Next.js 프로젝트, 로컬 Node.js 환경, GitHub 저장소와 Vercel 배포 계획을 이어간다. AGENTS.md의 데이터 검증 원칙을 적용한다.

## STEP 16-A 모바일과 PWA 기반

사용자 승인에 따라 기존 화면에서 구현과 브라우저 검증을 진행했다. 실기기 체크리스트는 [STEP 16-A 모바일·PWA 기록](MOBILE_PWA.md)에 둔다.

- Web App Manifest, Service Worker, 홈 화면 설치 지원을 연결한다. 오프라인 대체 화면과 업데이트 동작을 정의하고 공급자 API 응답, GPS 위치, 경로와 인증 정보를 Service Worker 캐시 대상에서 제외한다.
- 기존 Screen Wake Lock, 모바일 GPS 권한 및 음성 기록을 이어서 검증한다. 화면 복귀, 권한 거부와 재허용, 네트워크 단절·복구와 백그라운드 제약을 확인한다.
- Safe Area와 터치 조작, 작은 화면 레이아웃, 설치 전후 동작을 iOS Safari와 Android Chrome을 중심으로 확인한다. 주요 PC 브라우저도 회귀 점검한다.

## STEP 16-B Google Stitch 디자인 적용

승인된 Stitch HTML과 디자인 시스템을 기존 화면에 통합했다. 로컬 브라우저 모의 검증, 반응형 범위와 적용 제약은 [STEP 16-B 통합 기록](design/STITCH_INTEGRATION.md)에 기록한다.

- 모바일 지도와 검색·경로 하단 패널, PC 분할 화면, 주간·야간 토큰을 적용했다.
- 기존 경로 추천 및 주행 상태를 디자인에 연결했다. 실기기 설치·권한·주행 및 실제 공급자 응답의 통합 검증은 STEP 17에 남긴다.
- STEP 17의 MVP 핵심 검증 결과는 [최종 테스트 기록](TEST_REPORT.md)에 둔다.

## STEP 17 통합 테스트

### STEP 17-A 로컬 핵심 검증

로컬 통합 시험, 실제 TMAP 재탐색 및 배포 전 보안·환경 점검을 완료했다. 세부 결과와 당시 미확인 항목은 [최종 테스트 기록](TEST_REPORT.md)에 남긴다.

### STEP 17-B 실제 스마트폰 및 주행 검증

2차 실기기 결과를 바탕으로 Stitch 주행 A–E 상태와 GPS 초기 매칭을 재점검했다. [화면별 구현 점검표](design/STITCH_SCREEN_AUDIT.md)와 [모의 주행 검증 결과](TEST_REPORT.md#preview-iphone-재검증-추가-결과)를 참조한다. 별도 Preview에서 iPhone GPS·TMAP Vector 지도·음성 출력을 다시 확인하기 전까지 진행 중이다.

iPhone Safari에서 Production 실기기 검증을 진행했으며, GPS·지도·음성·주행 레이아웃 수정 및 iPhone 재검증을 진행 중이다. 수정본은 별도 Preview에서 검증한다. 실기기 결과는 사용자가 직접 제공하며, 검증이 끝날 때까지 [Production 운영 주소](https://r-d-n.vercel.app/)는 테스트용 MVP로 관리한다. [오류별 검증 기록](TEST_REPORT.md#step-17-b-iphone-safari-오류-조치)

- 이번 오류 수정본의 Preview를 준비한 뒤, iPhone 재검증 결과를 받기까지 추가 개발과 재배포를 보류한다.
- 결과를 받으면 사용에 지장을 주는 필수 오류만 수정한다. 수정은 별도 브랜치 또는 Preview에서 확인하고 사용자 승인 후 Production에 반영한다.
- 기존 기능 재개발, DB 재적재, 디자인 재작업, 반복 검증은 작업 범위에서 제외한다. 외부 공개 중에는 기존 API 호출 한도 및 비용 악용 방지 정책을 유지한다.
- 평행도로·고가·지하차도·터널·복잡한 교차로를 포함한 광범위한 도로 검증은 정식 서비스 공개 전에 별도로 수행한다.

### 전국 PostGIS 구축 및 운영 준비

PoC-04·05·06을 다음 한 작업으로 수행한다. Neon Launch 전환은 사용자 확인을 기준으로 반영한다. 기존 0.25–2 CU와 5분 유휴 Scale to Zero, PoC-03 구조 및 EPSG:5179를 사용한다. Compute 상향과 추가 유료 서비스는 별도 승인 사항이다. Free 1GB와 800MB 기준은 이전 PoC 기록의 당시 조건으로 보존한다.

1. SQLite·전처리 릴리스와 체크섬을 기록하고 현재 DB 복구 시점을 확보한다. 저장·서비스 이용조건이 미확인인 레이어는 출처별로 확인한다. 새 릴리스 스키마에 direct 적재 역할로 순차 적재하고 전국 노드·링크, TURNINFO, MULTILINK, 안전표지·도로방향표지와 분류 근거를 보존한다. 검증 전에 활성 스키마를 가리키는 설정은 바꾸지 않는다.
2. PoC-03-A의 32비트 오프셋 ID와 링크 Geometry, 양 끝 노드 연결용 B-tree, 링크·표지 GiST를 사용한다. COPY 후 인덱스를 만들고 ANALYZE한다. 레이어별 건수·키·참조·원천 ID 왕복, SRID·Geometry 유효성·정점 순서·방향·연결과 분류 근거를 확인한다. 위험 표지의 적용 방향과 회전 근거가 미확인인 상태는 유지한다.
3. 전국 데이터로 기존 사례의 매칭과 안내를 비교하고 합류 준비거리 160m·130m 차이가 재현되는 이유를 확인한다. 대표 경로의 후보 조회·분석, 인덱스 실행계획, 네트워크 왕복을 포함한 cold/warm 지연을 측정한다. 배포 환경의 Node.js 런타임과 함수 인스턴스 간 경로 전달은 교차 인스턴스 검증 항목으로 둔다.
4. 관리·적재·런타임 역할을 분리한다. 런타임에는 pooled URL과 필요한 스키마 USAGE·SELECT만 부여하고 쓰기·DDL 및 권한 상승이 거부되는지 확인한다. 운영용 어댑터가 검증된 전국 릴리스를 명시적으로 선택하도록 구성하며, 현재 `postgis-poc`의 표본 판정과 Production 차단은 보존한다.
5. 실패하면 단계별 적재를 중단하고 실패 릴리스만 격리한다. 최초 배포 전에는 승인된 이전 상태와 로컬 SQLite를 유지한다. 이후 정기 갱신은 새 릴리스 적재와 검증 후 전환하고, 문제가 생기면 직전 검증 릴리스로 되돌린다. 작업 시작·인덱스 생성 후·종료 시 CU, 저장량, History, 전송을 확인해 급증 시 중단한다. 초기 적재 비용 가정은 [테스트 보고서](TEST_REPORT.md#전국-적재-준비와-비용)에 둔다. 장기 비용 분석과 자동 갱신은 MVP 이후로 둔다.

전국 적재와 역할 분리를 완료했다. 대표 SQLite 동등성 검증과 실제 SQL 저장량은 [PoC-04~06 결과](NEON_POC.md#poc-0406-전국-적재-및-운영-준비)에 둔다.

## STEP 18 배포

### STEP 18-A GitHub 연결 및 기술적 배포 준비

완료. 기존 GitHub 저장소를 연결했고 배포 소스를 `rdn-preview` 브랜치에 게시했다. 후속 수정은 STEP 17-B의 검증 절차를 따른다. [R.D.N GitHub](https://github.com/zoocen62-cpu/R.D.N)

### STEP 18-B Vercel Production 배포

기술적 배포 완료. 2026-12-06 사용자 제공 Vercel Dashboard 확인 정보다.

| 항목 | 확인값 |
| --- | --- |
| 프로젝트 | R.D.N (Rookie Driver Navigation) |
| 운영 주소 | https://r-d-n.vercel.app/ |
| 환경 및 상태 | Production · Ready |
| 배포 커밋 | `a253ecc` |
| 최근 배포 소요시간 | 16초 |

배포 완료와 실제 스마트폰·도로 주행 검증 결과는 각각 기록한다. 실기기 검증 완료 전까지 테스트용 MVP로 운영한다.

### Vercel 환경변수

| 이름 | 설정 |
| --- | --- |
| `SPATIAL_DB_PROVIDER` | `postgis` |
| `DATABASE_URL` | 서버 전용 `easydrive_runtime` pooled 연결 |
| `TMAP_API_KEY`, `KMA_API_KEY`, `TAAS_API_KEY` | 승인된 서버용 키. 사고 상품별 키가 있는 경우 기존 변수명 유지 |
| `TAAS_KEY_ISSUER`, `KMA_KEY_ISSUER` | 기존 발급처 설정. 현재 기준은 각각 `koroad`, `data.go.kr` |
| `SERVICE_REGION` | `KR` |
| `NEXT_PUBLIC_TMAP_MAP_KEY`, `TMAP_MAP_ALLOWED_ORIGINS` | Vector 사용 조건을 확인한 경우 별도 브라우저용 키와 승인된 Origin을 설정한다. 키 미설정 시 Preview에서 Static Map을 확인한다. |

Preview와 Production의 환경변수 범위를 각각 지정한다. `DATABASE_URL_UNPOOLED`, 관리자·적재 역할, 로컬 GIS 경로 및 개발 진단 설정은 로컬 작업에서 사용한다. [Vercel 환경변수](https://vercel.com/docs/environment-variables)
