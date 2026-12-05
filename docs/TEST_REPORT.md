# STEP 17 MVP 최종 핵심 검증

검증일은 2026-12-05다. 대한민국 전국 서비스와 기존 데이터 판정 기준을 유지했다. STEP 16의 [모의 통합 결과](design/STITCH_INTEGRATION.md)와 [PoC-03 결과](NEON_POC.md)를 재사용했다.

## 핵심 흐름과 실제 TMAP

| 범위 | 결과 |
| --- | --- |
| 기존 STEP 16 모의 브라우저 결과 | 지도·검색, 두 후보의 지도·카드 전환, 선호도·난이도·Action Margin, 사고·기상·교통 및 공간 데이터 상태, GPS·음성·재탐색·도착·종료, PWA를 확인했다. |
| STEP 17 실응답 재탐색 | 초기 경로·검색·지도 바탕·GPS를 대역으로 설정했다. 사용자에게 Free 잔여량을 확인한 뒤 이탈 GPS를 새 출발점으로 사용해 브라우저 재탐색 1회, TMAP POST 3건만 진행했다. 앱 응답 HTTP 200, 옵션 3·0·2 성공, 고유 경로 2개, 서비스 오류 0건이었다. |
| 신규 경로 처리 | WGS84 선형·지점 및 요약 정규화, 목적지와 추가시간 0분 선호 적용, 지도 경로선 갱신, 새 난이도·Action Margin 상세, 이전 음성 취소, 신규 우회전 시각 안내와 음성 호출을 확인했다. 브라우저 콘솔 오류는 0건이었다. 종료 후 위치감시와 Wake Lock을 해제했다. |
| 교통·표지·사고 | 선택 경로의 문서 확인 교통 구간 6개를 관찰했다. 같은 경로 ID로 로컬 SQLite/Python 공간 분석을 재실행해 `ok`를 받았다. 해당 경로의 확인된 합류·표지 안내는 0건이어서 특수 안내의 발화를 확인할 사례는 없었다. 같은 선형이 사고 조회에 전달되는 것을 확인했고 사고 응답은 대역이었다. |
| 검증 경계 | 실제 지도 SDK·지도 바탕, 기상·사고 제공자, 실제 기기 음성·GPS·도로 주행과 Vercel 환경은 이번에 실검증하지 않았다. GPS 테스트는 모의 좌표를 사용했다. |

Node 26건, Python 11건, ESLint, TypeScript, 프로덕션 빌드 및 로컬 HTTP 200을 확인했다. 프로덕션 추적에서 발견한 Windows Python 실행 파일과 로컬 분석 스크립트를 `/api/route-conditions`의 배포 추적에서 제외했다. Node 런타임의 PostGIS 경로와 Windows 개발용 SQLite 경로에는 동작 변경이 없다.

## 배포 전 보안과 환경

- Git 저장소의 현재 체크아웃에 커밋·추적 파일·remote가 없다. 총 166개 기존 커밋 후보 중 검사 대상 텍스트 158개에서 로컬 인증정보와 일치하거나 개인 키·Neon 인증 URI 형식에 해당하는 값을 발견하지 않았다. `.env.local`, 레거시 이름, 로컬 Python과 SQLite·GIS 파일의 제외 규칙을 확인했다. GitHub의 원격 기록과 권한은 기존 저장소 주소를 확보한 뒤 확인한다. 첫 스테이징 전에 같은 검사를 반복한다.
- Preview·Production 런타임 변수는 `TMAP_API_KEY`, `TAAS_API_KEY` 또는 승인 상품별 TAAS 키, `KMA_API_KEY`, 필요 시 실제 발급처에 맞는 `TAAS_KEY_ISSUER`·`KMA_KEY_ISSUER`다. `SERVICE_REGION` 기본값은 전국이다. 운영 어댑터 준비 후 `DATABASE_URL`에는 읽기 전용 역할의 pooled URI를 넣고 어댑터 선택에는 `SPATIAL_DB_PROVIDER`를 사용한다. `DATABASE_URL_UNPOOLED`와 소유자 연결은 로컬 관리·적재에만 둔다. Windows 경로·로컬 Python 및 개발 진단 변수는 Preview·Production에 등록하지 않는다. 로컬 진단 URL은 HTTP 404였고 프로덕션 진단은 코드에서 차단된다. [Vercel 환경변수](https://vercel.com/docs/environment-variables)
- Vector 공개 키는 로컬에서도 미설정이다. 현재 구성은 서버 키와 별도의 `NEXT_PUBLIC_TMAP_MAP_KEY` 그리고 승인된 대상의 `TMAP_MAP_ALLOWED_ORIGINS`를 요구한다. Origin 제한은 앱의 키 반환 조건이다. 브라우저에 전달된 SDK 키의 재사용 제한을 보장하는 공급자 설정은 확인되지 않았다. 공개 Vector 사용 조건을 계정·상품에서 확인하고, 키가 없으면 기존 서버 키 기반 Static Map 경로를 Preview에서 검증한다. 공개 약관의 경로 일 1,000건과 데이터 보존 24시간 제한을 적용한다. [TMAP 공식 약관](https://tmapapi.tmapmobility.com/terms.html)
- 앱은 요청 형식·크기·Origin을 검사하고, 공급자별 인메모리 예산·타임아웃·제한 재시도와 중복 억제를 적용한다. 인메모리 예산은 여러 인스턴스에서 공유되지 않는다. 보호된 Preview에서 먼저 확인하고 공개 Production 전에는 공유 호출 제한이나 배포 방화벽으로 실제 쿼터와 악용을 관리한다. `/api/route-conditions`가 사용하는 최근 경로도 인메모리 참조이므로 Preview에서 별도 함수/인스턴스와 유휴 복귀 시 정상 연결되는지 확인한다. 참조 소실이 재현되면 공급자 조건에 맞는 만료형 전달 방식을 적용한 뒤 공개한다. [Vercel 함수 실행 모델](https://vercel.com/docs/functions)
- GPS 지속 감시와 음성은 브라우저에서 동작한다. 경로 이탈 시 새 출발점은 TMAP 요청에 사용하고, 검색·경로 처리에 필요한 좌표는 앱 서버로 전송된다. 실시간 GPS 이력의 영구 저장은 구현돼 있지 않으며 최근 검색 장소는 브라우저에 저장되고 화면에서 삭제할 수 있다. 실좌표 및 요청 본문의 로그 보존 여부는 Preview의 실제 운영 로그에서도 확인한다.
- `pg`를 사용하는 PoC 어댑터는 Node 런타임에서 빌드됐다. 현재 Production에서는 `postgis-poc`이 차단되며, Vercel에서 로컬 SQLite/Python 분석은 비활성이다. 전국 운영 어댑터와 역할, Preview의 실제 호환성은 배포 준비 작업으로 남아 있다.

## 전국 적재 준비와 비용

사용자가 전환한 Neon Launch를 현재 조건으로 반영했다. 과거 Free 실측 기록은 비교 기준으로 남긴다. 전국 적재·검증·권한 분리를 [개발 계획](DEVELOPMENT_PLAN.md#전국-postgis-구축-및-운영-준비)에 통합했다. 실제 적재나 Neon 연결은 이번 검증에서 수행하지 않았다.

기존 0.25–2 CU로 COPY·인덱스 생성·검증을 1–3시간 안에 수행한다는 가정에서 0.25–6 CU-hours, 초기 compute **약 US$0.03–0.64**다. PoC-03의 SQL 추정 756–868MB를 청구 저장량의 거친 대용치로 한 달 환산하면 약 US$0.26–0.30이며, 실제 청구는 Neon의 사용량 계량을 따른다. 미계측 변경 이력에는 공개 단가 US$0.20/GB-month, 공개 전송은 포함량 500GB/월 초과분 US$0.09/GB가 적용될 수 있다. 초기 적재의 실제 청구액과 소요시간은 미확인이다. 작업 전 사용자 계정 단가·기존 사용량을 확인하고 단일 배치로 진행하며, 예상 시간이나 CU를 넘기면 중단하고 확인한다. [Neon Launch 공개 요금](https://neon.com/pricing) · [Neon 집계와 사용량 경보](https://neon.com/docs/introduction/plans)

## Preview 실기기 체크리스트

- Android Chrome과 iOS Safari에서 HTTPS 접속, 홈 화면 설치, standalone 실행 및 주간·야간 가독성을 확인한다.
- 경로를 조회하고 실제 위치 권한, GPS 위치 갱신, 한국어 음성, 화면 켜짐 유지를 확인한다.
- 안전한 시험 경로에서 이탈 및 실제 재탐색, 연결 단절·복구, 도착·종료와 자원 해제를 기록한다.
- 조작과 기록은 동승자 또는 정차 상태에서 수행한다. 실제 주행 검증 전 앱을 상용 내비게이션 대체품으로 안내하지 않는다.

전국 DB 구축 작업은 별도 승인 후 착수할 수 있다. GitHub 연결, Preview와 Production은 뒤따르는 별도 단계다.
