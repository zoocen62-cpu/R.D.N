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

## Vercel 공간 분석 경로 전달

배포 주소에서 새 자동차 경로를 조회한 직후 공간 분석이 `expired`를 반환했다. 기상 응답은 정상이며, 공간 분석은 PostGIS 연결 단계에 도달하기 전에 경로를 찾지 못했다.

경로 API는 정규화한 경로에 서버 전용 서명을 발급한다. 경로 상세와 주행·재탐색 화면은 선택 경로와 서명을 공간 분석 API에 전달한다. API는 경로 ID, 서명, 조회 후 15분 유효기간과 최대 3MiB 요청 크기를 확인한다. 서명용 키는 기존 서버 설정에서 파생되며 새 환경변수는 필요 없다. Vercel에서는 함수 인스턴스 간 메모리 공유가 필요 없고 별도의 영구 저장소도 사용하지 않는다.

로컬 회귀 테스트에서 캐시가 없는 Vercel 환경을 모의해 유효한 요청이 분석 함수까지 전달되고, 경로 변조·ID 불일치·만료가 거부되는 것을 확인했다. 별도 프로세스 사이에서도 경로 ID만 보내면 `expired`, 서명된 경로를 보내면 실제 로컬 SQLite 분석이 `ok`를 반환했다. 이 테스트에서 TMAP 응답은 대역을 사용했다. 수정본의 실제 Vercel 배포 및 PostGIS 연동 재검증은 대기 중이다.

## 경로 비교의 교통·비보호 좌회전 근거

- 배포본에서 사용자가 제시한 수색 에코포레–VIP동물의료센터 성북점 경로를 한 번 조회했다. 세 후보의 확인된 교통 구간은 최소시간 37개·초보 37개·일반 31개이며, 확인 거리는 각각 99.23%·99.23%·99.20%였다. TMAP 자동차 경로 요청은 `trafficInfo=Y`를 사용한다. 후보 모두의 전체 거리가 확인돼야 혼잡도를 공통 점수에 반영하는 기존 조건을 유지했다. 카드에 전체 분석 확보율과 별도로 교통정보 확인 거리 비율을 표시한다.
- 전국 안전표지 분류에는 코드·설명이 일치하는 비보호 좌회전 후보가 있으나, 설치 표지를 경로의 접근·진출 링크와 진행 방향에 연결한 검토 파일은 로컬에 없다. 운영 추천도 경로별 검증 근거를 전달받지 않는다. 현재 안내 문구는 이 선호도가 이번 추천에 미반영됐음을 밝힌다. 검증된 이벤트와 검증된 부재를 모두 다룰 수 있는 경로별 근거와 추천 엔진 연결이 필요하다.

## Preview 실기기 체크리스트

- Android Chrome과 iOS Safari에서 HTTPS 접속, 홈 화면 설치, standalone 실행 및 주간·야간 가독성을 확인한다.
- 경로를 조회하고 실제 위치 권한, GPS 위치 갱신, 한국어 음성, 화면 켜짐 유지를 확인한다.
- 안전한 시험 경로에서 이탈 및 실제 재탐색, 연결 단절·복구, 도착·종료와 자원 해제를 기록한다.
- 조작과 기록은 동승자 또는 정차 상태에서 수행한다. 실제 주행 검증 전 앱을 상용 내비게이션 대체품으로 안내하지 않는다.

전국 DB 구축 작업은 별도 승인 후 착수할 수 있다. GitHub 연결, Preview와 Production은 뒤따르는 별도 단계다.

## STEP 17-B iPhone Safari 오류 조치

2026-12-06 기준 진행 중. 사용자 제공 iPhone Safari 화면, Production HTTP 응답, 로컬 모의 검증을 확인했다. iPhone 재검증 및 Production 반영은 대기 중이다.

| 오류 | 확인 근거와 조치 | 미확인 |
| --- | --- | --- |
| BUG-001 GPS | Production 문서는 HTTPS 200이며 `Permissions-Policy`가 없었다. 이전 출발지 흐름은 `getCurrentPosition`의 코드 1을 표시했고, 주행의 `watchPosition`은 실제 콜백 외에 Permissions API의 `denied`로도 감시를 종료할 수 있었다. 출발지는 최신 측정으로 재시도하고, 주행은 실제 콜백으로 거부·수신 실패·시간 초과를 판정한다. 약한 GPS와 오래된 신호를 구분하며 접힌 상태 패널에 오차(m), 측정 시각, 갱신 간격을 표시한다. 30m·10초는 기존 매칭용 기준이고 실기기 검증으로 보정되지 않았다. 기존 재탐색 18m 기준도 적용한다. | 첨부 화면의 최초 오류 코드 1을 반환한 iOS 설정 또는 브라우저 내부 원인. 실제 측정 오차. |
| BUG-002 지도 | Production의 `GET /api/tmap`은 브라우저 키를 제공하지 않았으므로 SDK 로드 전에 정적 지도가 선택됐다. 이 응답만으로 키 누락, 잘못된 키 구성, Origin 불일치를 구별할 수 없다. 수정본은 설정과 SDK 실패 사유를 구분하고 Vector를 먼저 사용한다. 검증된 GPS에 따라 차량 마커·중심·지도 방향을 갱신하며, 방향 미확인 시 북쪽 기준과 방향 없는 마커를 사용한다. 재탐색 시 새 경로선을 적용하며 정적 지도에서는 자동 추적 제어를 표시하지 않는다. 정적 지도의 차량 위치 갱신은 로컬 오버레이다. | Preview의 별도 지도 키·정확한 Origin 설정과 Safari 실제 로드, 타일 표시, 계정 조건. |
| BUG-003 음성 | 이전에는 음성이 기본 꺼짐이었고 낮은 GPS 정확도에서 경로 음성이 중단됐다. 이 조건으로 실제 재생 엔진의 실패를 판단할 수 없다. GPS와 독립적인 한국어 테스트를 추가했고, 사용자가 음성을 켠 상태라면 주행 시작 탭에서 초기화한다. `getVoices`·`voiceschanged`, `ko-KR`, 실제 시작·오류 콜백을 사용한다. GPS가 불확실한 동안 경로 음성을 중단하고 시각 안내를 유지한다. | iPhone 스피커·한국어 음성 재생과 지속적인 GPS 안내. |
| BUG-004 주행 UI | [Stitch 인벤토리](design/stitch/step_12_production_design_freeze_screen_inventory.md)의 05 V2·12 V2(주야간 주행), 08 V2(재탐색), 11(도착), 13(Action Margin) 및 [통합 기록](design/STITCH_INTEGRATION.md)을 대조했다. 기존 앱은 상태·보조 도구가 지도 앞뒤에 펼쳐졌다. 모바일은 다음 행동·거리, 큰 지도, 남은 거리·시간·도착 예정 순으로 압축하고, 재탐색·도착·사전 준비 안내는 기존 엔진 상태를 연결했다. 좌표와 지도 개발 정보는 주행 화면에서 숨겼다. | 실제 Safari 주소창·Safe Area·세로/가로 시인성과 실차 안내. |

- Production `/sw.js` 응답은 `no-cache, no-store, must-revalidate`이고, 기존 워커는 앱 HTML·JS·지도·GPS를 캐시에 저장하지 않는다. 열린 탭이나 설치 앱은 기존 번들을 실행할 수 있어 별도 Preview를 새 탭에서 열어 확인한다.
- 공급자 조건 및 SDK의 실제 Safari 지원은 재검증 대상이다. `TMAP_MAP_ALLOWED_ORIGINS`는 정확한 앱 주소의 키 전달을 검사하는 서버 설정이다. TMAP 공급자 자체의 Referer 제한이나 이미 전달된 브라우저 키의 재사용을 보장하지 않는다. 별도 승인된 브라우저 지도 키와 Preview Origin이 있어야 실지도를 검증할 수 있다. [TMAP 공식 Vector JS 가이드](https://tmapapi.tmapmobility.com/main.html)
- 관련 Node 테스트 24개, ESLint, TypeScript, Next.js 프로덕션 빌드 통과. 모바일 Edge 모의 검증에서 권한 거부·재허용, 위치 타임아웃, GPS 정확도 표시와 안내 복구, GPS 없이 음성 테스트, 음성 중복 방지, 단일 GPS 감시, 모의 Vector 로드·실패 fallback·마커·추적·방향·재탐색 경로선 전환, 정적 지도 API 재요청 억제, 320px 세로 및 667px 가로 넘침, 도착·Wake Lock 해제를 확인했다. 유료 API·Neon을 호출하지 않고 모의 응답을 사용했다.
- iPhone 재검증은 Preview를 Safari 새 탭에서 열고 사이트 위치 권한을 허용한 후 ‘현재 위치’를 누른다. 정차 중 한국어 음성 테스트로 실제 재생을 확인한다. 주행을 시작하고 약한 신호 때 표시되는 오차, GPS 복구, 지도 종류·추적, 경로 이탈 시 이전 음성 취소와 신규 안내, 도착·종료를 확인한다. 화면 조작은 정차 상태 또는 동승자가 맡는다.

공식 참고 자료는 [W3C Geolocation](https://www.w3.org/TR/geolocation/), [WebKit 음성 재생 구현](https://github.com/WebKit/WebKit/blob/main/Source/WebCore/Modules/speech/SpeechSynthesis.cpp)이다.

### Preview iPhone 재검증 추가 결과

- iPhone에서 자동 야간 테마가 OpenFreeMap의 저대비 Dark 스타일을 선택했다는 보고를 반영했다. OpenFreeMap 배경은 도로·건물·라벨을 확인할 수 있는 밝은 Liberty로 고정하고, 기존 앱 테마와 지도 연결을 유지한다. 모바일 세로에서는 GPS 주행 버튼을 누르는 즉시 Stitch 구성에 맞춰 상단 행동 배너, 화면 중앙 지도, 하단 주행 요약·종료로 재배치한다. 경로 매칭 전에는 조회한 첫 안내와 출발지 기준 거리만 표시하고, 실시간 남은 거리·회전 음성은 위치가 확인된 뒤 적용한다. 모바일 Edge에서 야간 시스템 테마, 경로 외 정차, 모의 이동 후 실시간 안내, 방향 추적 및 대체 지도를 확인했다. iPhone 재확인은 대기 중이다.

- 타사 지도에 TMAP 경로를 표시할 수 있다는 사용자 확인에 따라 Preview 앱에 MapLibre GL JS 6.21.0과 OpenFreeMap을 연결했다. TMAP Vector 설정이 있으면 우선 사용한다. 해당 설정을 사용할 수 없거나 SDK가 실패하면 OpenFreeMap으로 전환하며, OpenFreeMap 초기화 실패 시 TMAP 정적 지도를 제공한다. 지도 제공자 표기를 유지하고, 기존 TMAP 검색·경로 요청 및 GPS 매칭을 재사용한다. 모의 GPS나 경로는 Preview 코드에 포함하지 않았다.
- 배포용 빌드의 로컬 실행에서 390×844 모바일 Edge, 기기 픽셀 비율 2, CPU 4배 제한을 적용했다. 실제 OpenFreeMap 도로 타일 4건과 Next.js 빌드 워커를 확인했다. 첫 페이지 탐색부터 지도 준비까지 2.32초였다. 연속 모의 GPS 12건의 입력에서 마커 변경 후 두 번째 애니메이션 프레임까지 중앙값 33ms, 95백분위 45ms가 걸렸다. 중심 추적·90° 방향 전환·전체 경로 보기와 복귀·GPS 정확도 저하 시 마커 해제·야간 스타일 로드·정적 대체를 확인했다. 정상 시 TMAP 정적 지도 요청과 브라우저 콘솔 오류는 0건이었다.
- 결과는 테스트 PC의 네트워크·GPU와 소프트웨어 렌더링에 종속된다. iPhone Safari의 추적 지연, 장거리 경로 및 여러 지역의 타일 품질은 미검증이며 Preview에서 추가 확인한다. 출발·목적지, 경로선과 GPS는 브라우저에서 렌더링한다. 베이스맵 타일은 화면 범위에 따라 공개 제공자로 요청한다. [OpenFreeMap 연동 가이드](https://openfreemap.org/quick_start/) · [MapLibre Next.js 설치 방식](https://maplibre.org/maplibre-gl-js/docs/)

- 대체 벡터 지도 검증. 운영 앱과 분리된 로컬 테스트에서 MapLibre GL JS 6.21.0과 실제 OpenFreeMap Liberty 벡터 타일을 사용했다. 모의 경로와 GPS만 입력했으며, 기존 R.D.N의 주행 엔진과 경로 진행 계산을 재사용했다. 모바일 Edge 390×844에서 실제 도로 레이어, 경로선, 차량 마커, 방향 90°→0° 및 중심 추적, 수동 추적 해제·복귀, 확대, 약한 GPS에서 마커·중심 갱신 중지, 신규 모의 경로선 교체를 검증했다. 성공한 벡터 타일 응답 4건과 콘솔 오류 없음도 확인했다. TMAP·카카오맵 API 요청은 없었다. 실제 iPhone 동작, 타일 운영 품질 및 TMAP 경로의 타사 지도 표시 조건은 미검증이며, 프로젝트 런타임과 배포는 변경하지 않았다. [MapLibre 지도 API](https://maplibre.org/maplibre-gl-js/docs/API/classes/Map/) · [OpenFreeMap 연동 가이드](https://openfreemap.org/quick_start/)

- Vector JS 샘플의 `Click` 이벤트 좌표는 `evt.data.lngLat`이며, 확대 상태는 `Zoom`, 지도 직접 조작은 `DragStart`를 사용한다. 공식 `ROAD`/ `NIGHT`를 앱 주간·야간·시스템 설정에 연결했다. 주행 중 ‘전체 경로 보기’는 사용자가 선택했을 때만 경로 범위로 이동하고, ‘차량 위치 따라가기’로 GPS 추적을 재개할 수 있다. 서버 키 분리와 정적 지도 정책은 유지한다. [지도 이벤트](https://tmapapi.tmapmobility.com/webv3VSM/sample/webSample03.html) · [지도 종류](https://tmapapi.tmapmobility.com/webv3VSM/sample/webSample93.html)

- TMAP Vector JS 공식 예제의 일반 `appKey`와 `map.on("ConfigLoad", ...)`를 확인했다. SDK 준비 이벤트 뒤에 경로선·마커·지도 조작을 활성화하고, 이벤트가 제한 시간 안에 오지 않으면 정적 지도로 전환한다. 두 경로와 GPS 재탐색 흐름을 SDK 대역으로 검증했다. R.D.N의 브라우저 지도 키 분리는 서버 키 보호 정책이며, 공식 예제에 별도 키 종류 요구는 없다. 실제 지도는 승인된 구성으로 재검증해야 한다. [TMAP Vector JS 시작하기](https://tmapapi.tmapmobility.com/main.html#webv3VSM/guide/webGuide.sample1)

2차 실기기 보고 후 재점검. 상태 전환과 지도 방식은 별도로 확인했다.

- Production의 공개 지도 설정은 브라우저 키를 반환하지 않았고, 이전 응답 형식과 일치했다. 운영 소스로 보고된 GitHub `rdn-preview`의 HEAD는 `a253ecc`다. 새 수정은 `fix/step-17b-stitch-drive` Preview 대상이다. 배포 URL의 로그인 보호를 유지한다. 앱 HTML은 재검증 캐시 정책이고 Service Worker는 오프라인 안내와 아이콘만 저장한다. 기존 탭은 이전 실행 코드를 유지할 수 있으며, 2차 실기기 결과를 Service Worker 때문으로 확정할 근거는 없다.
- 기존 주행 상태는 한 카드와 상태 문구 위주였다. [Stitch 화면별 점검](design/STITCH_SCREEN_AUDIT.md)에 HTML 52개·설계 문서 9개와 실제 React의 대조를 기록했다. A–E 단일 화면에서 출발, 일반 주행, 회전 준비, 연속 회전·복잡 교차로, 합류·분기·정체·검증 비보호 좌회전, GPS·네트워크, 재탐색, 도착, 종료 확인을 데이터 조건으로 전환한다.
- 첫 연결 전후 유효한 GPS 관측을 다음 측정의 방향 추정에 사용한다. 이전에는 이미 경로에 매칭된 위치만 이 계산에 쓰여, 기기가 방향을 제공하지 않는 상태에서 겹치는 후보 경로를 구분하지 못한 채 대기할 수 있었다. GPS 30m·10초 및 이탈 증거 기준은 유지했다. 실제 iPhone의 이동 중 측정 시계열이 없으므로 해당 경로의 실패 이유는 미확인이다.
- 모바일 Edge에서 같은 합성 GPS·TMAP 대역으로 수정 전후를 비교했다. 출발, 경로 내 이동, 시간 변화, 회전 준비, 연속 회전과 Action Margin, 다음 회전, 약한 GPS 및 오프라인, 이탈과 재탐색 진행, 신규 경로선, 도착, 종료 확인을 캡처했다. 별도 합성 조건으로 일반 합류·분기·정체 합류·비보호 좌회전 배너를 확인했다. 지도 대역의 차량 마커·지도 중심·방위, 음성 호출 및 취소, GPS 감시 해제를 확인했다. 캡처는 `rdn-stitch-drive-evidence`에 보관한다.
- 관련 Node 25건, ESLint, TypeScript, Next.js 빌드를 통과했다. 실장치 GPS·실제 Vector SDK·실제 음성 출력·검증 표지 및 교통 적용의 실도로 검증은 대기 중이다. 별도 키를 확인하기 전까지 실제 Preview에서도 정적 지도 경로로 동작할 수 있다.

- GPS 주행을 시작하면 첫 위치 매칭 전에도 조회된 경로의 첫 도로·안내와 전체 거리·예상 시간을 ‘출발 경로 안내’로 표시한다. 첫 위치가 선택 경로에 연결되면 남은 거리·시간과 실시간 안내로 전환한다. 출발 경로만 표시할 때는 실제 남은 거리나 회전 음성을 생성하지 않는다. 모바일 Edge 모의 주행에서 경로 밖 정차, 경로 매칭, 안내 전환, 모의 재탐색 및 도착을 확인했다. 실제 iPhone 주행은 대기 중이다.

- 첫 화면에 iPhone 무음 모드 해제 및 주행 전 한국어 음성 테스트 안내를 추가했다. 첫 화면에서 안내를 읽고, 주행 화면에서 ‘한국어 음성 테스트’를 사용할 수 있다.

- Safari의 Web Speech API에는 iPhone 무음 모드에서 합성 음성 출력을 강제하는 옵션이 없다. Audio Session API의 `playback`은 웹 재생 세션의 종류를 설정하며 음성 합성에 동일하게 적용된다는 보장은 없다. WebKit에는 음성 합성을 보조 오디오 세션에서 실행하도록 변경한 기록이 있다. 무음 상태에서도 실제 주행 음성 출력이 필요하면 별도 오디오 재생 방식과 iPhone 검증이 필요하다. [Web Speech API](https://wicg.github.io/speech-api/#tts-section) · [W3C Audio Session](https://www.w3.org/TR/audio-session/) · [WebKit 오디오 세션 변경](https://github.com/WebKit/WebKit/pull/79989)

- 사용자 iPhone Safari에서 수정된 레이아웃과 정적 지도 표시를 확인했다. 지도 연결 상태의 ‘이 배포에서 브라우저용 지도 키를 사용할 수 없어요’는 설정 응답의 `unconfigured` 상태를 뜻한다. Preview 키 누락, 형식 불일치 또는 서버용 키와 같은 값인 경우 이 상태를 반환한다. 실제 Vector 지도 검증은 대기 중이다.
- 사용자 iPhone에서 Safari 영상과 기기의 한국어 음성 미리듣기는 들렸고, 무음 모드에서는 R.D.N의 독립 ‘한국어 음성 테스트’가 재생 시작 상태를 표시했으나 소리가 들리지 않았다. 무음 모드를 끈 뒤 같은 Preview의 한국어 음성 테스트에서 실제 소리를 확인했다. 해당 iPhone의 독립 테스트는 무음 모드 해제 조건에서 통과했다. 실제 GPS 기반 회전·합류 음성 안내 및 재탐색 시 음성 전환은 미검증이다. [Apple의 iPhone 무음 모드 안내](https://support.apple.com/ko-kr/guide/iphone/iph81c7fd7d1/27/ios/27)
# 카카오맵 Preview

- `NEXT_PUBLIC_KAKAO_MAP_KEY`가 설정된 빌드에서 카카오맵 Web SDK를 배경 지도로 우선 사용한다. SDK 또는 초기 타일 로딩에 실패하면 TMAP Vector, OpenFreeMap, TMAP 정적 지도 순서로 가능한 지도를 표시한다. 장소 검색, 경로 조회, GPS 매칭은 기존 흐름을 유지한다.
- 카카오맵에서 WGS84 경로선, 출발·도착·차량 위치, 주행 완료 구간, 검증된 사고다발지역 도형을 표시한다. 차량 중심 자동 추적과 추적 해제 및 복귀를 지원한다. 지도는 북쪽을 위로 유지하며 확인된 진행 방향은 차량 마커에 표시한다.
- SDK 키는 카카오 JavaScript 키를 사용하고 배포 도메인을 카카오에서 허용한다. Preview에서 실기기 렌더링과 추적 재확인이 필요하다. 지도 로딩은 기존 TMAP 서버 인증키를 사용하지 않는다. [Kakao 지도 Web API](https://apis.map.kakao.com/web/documentation/)
