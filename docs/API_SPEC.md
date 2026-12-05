# R.D.N API 명세 및 검증 현황

확인일은 2026-12-04(KST)이다. STEP 02에서는 `../data/documentation/API/`의 원본과 공개 공식 상품을 대조했다. 받았던 자료에서 요청·응답 명세를 확인했으며, 계정별 권한과 실제 호출은 별도로 검증한다. 서비스 범위는 대한민국 전국이다.

## TMAP

REST 요청 주소의 공통 접두사는 `https://apis.openapi.sk.com/tmap`이다. 아래 REST 요청은 발급된 `appKey`를 HTTP 헤더에 전달하는 방식이다. 일 무료 한도는 기능 그룹 기준 공개 수치이며 실제 계정의 적용 상품과 호출 집계 단위는 미확인이다. [공식 기능 소개](https://tmap-skopenapi.readme.io/reference/t-map-%EC%86%8C%EA%B0%9C) · [TMAP API 약관](https://tmapapi.tmapmobility.com/terms.html)

| 기능과 지원 상태 | 요청 주소와 메서드 | 인증 및 필수 입력 | 주요 응답 | 일 무료 한도 |
| --- | --- | --- | --- | --- |
| Web 지도 SDK 지원. 공식 센터에 Raster JS V2와 Vector JS 가이드가 있다. | 저장된 공식 HTML에서 Vector JS 스크립트 경로 `//apis.openapi.sk.com/tmap/vectorjs` 확인. 스크립트 로딩은 GET. Raster V2의 공식 로딩 URL은 미확인. | Vector 샘플 쿼리에 `version=1`, `appKey`가 있다. 키 공개 허용 여부와 도메인 제한은 미확인. | SDK 객체. Raster의 `Tmapv2.Map` 확인. REST 응답 필드 해당 없음. | 지도보기 그룹 100,000건 |
| 장소(POI) 통합 검색 지원 | `GET /pois` | 헤더 `appKey`, 쿼리 `version=1`, `searchKeyword` | `searchPoiInfo` 아래 `totalCount`, `count`, `page`, `pois.poi`. 주요 장소 필드는 `id`, `name`, `frontLat`, `frontLon`, `noorLat`, `noorLon`. | POI 검색 그룹 20,000건 |
| 자동차 경로 및 초보 탐색 옵션 지원 | `POST /routes` | 헤더 `appKey`, 쿼리 `version=1`, JSON 본문 `startX`, `startY`, `endX`, `endY`. `searchOption`은 선택 정수. | `type`, `features[].geometry`, `features[].properties`. 출발점 예시에는 `totalDistance`, `totalTime`, `totalFare`, `taxiFare`, 안내점에는 `turnType`, 선형 구간에는 `distance`, `roadType`, `facilityType`이 있다. | 경로안내 그룹 1,000건 |
| Road API 가까운 도로 찾기 지원 | `GET /road/nearToRoad` | 헤더 `appKey`, 쿼리 `version=1`, WGS84 위도 `lat`와 경도 `lon` | 성공 응답의 세부 필드 미확인 | Road API 그룹 1,000건 |
| Road API 이동한 도로 찾기 지원 | `POST /road/matchToRoads`, `POST /road/matchToRoads500`, `POST /road/matchToRoads1000` | 헤더 `appKey`, 쿼리 `version=1`, 폼 `responseType`, `coords`. WGS84 경도·위도 쌍을 쉼표, 좌표 쌍끼리는 세로줄로 구분. 최대 좌표 수는 각각 100·500·1,000개. | 공식 예시의 `resultData.header`에 `totalDistance`, `totalPointCount`, `matchedLinkCount`가 있다. `resultData.matchedPoints`는 요청 옵션에 따라 생략될 수 있다. | Road API 그룹 1,000건. 변형별 적용 한도는 미확인. |
| 순서 지정 다중 경유지 지원 | `POST /routes/routeSequential30`, `POST /routes/routeSequential100`, `POST /routes/routeSequential200` | 헤더 `appKey`, 쿼리 `version=1`, 본문 `startName`, `startX`, `startY`, `startTime`, `endName`, `endX`, `endY`, `viaPoints`. 항목 예시로 `viaPointId`, `viaPointName`, `viaX`, `viaY`가 있으며 내부 필드의 필수 여부는 미확인. | `type`, `properties.totalDistance`, `properties.totalTime`, `properties.totalFare`, `features`. 경유지 정보 예시는 `viaPointId`, `viaPointName`, `arriveTime`. | 30개 상품 100건. 100개와 200개 상품의 무료 한도 및 이용 자격은 미확인. |
| 교통정보 지원 | `GET /traffic` | 헤더 `appKey`, 쿼리 `version=1`. 상세 레퍼런스는 `zoomLevel`도 필수로 표시한다. 조회 모드별 필수 좌표는 아래 참조. | `type`, `features[].geometry`, `features[].properties`. 소통 정보 예시는 `id`, `congestion`, `direction`, `distance`, `time`, `speed`. | 교통정보 그룹 1,000건 |
| TMAP 앱 실행 및 목적지 길안내 지원 | 공식 개발자센터에서 TMAP Invoke 기능 확인. 웹 호출 URL, HTTP 메서드 및 URI 스킴 규격은 미확인. | 인증 방식, 필수 인자, 브라우저·OS별 동작, 앱 미설치 처리와 경로 전달 범위는 미확인. | REST 응답 또는 앱 콜백 사양 미확인. | TMAP 연동 그룹 10,000건 |

- 로컬 `TMAP/Guide _ T MAP API.html`과 공식 센터에서 Web SDK 및 TMAP Invoke 항목을 확인했다. 저장본에는 Vector 스크립트 참조와 Android·iOS Invoke 문서 링크가 있으나 웹 앱 길안내 호출 계약은 확인되지 않았다. Vector의 App Key 설정과 공개 배포 검토는 아래 SDK 항목을 따른다. [TMAP 개발자센터](https://tmapapi.tmapmobility.com/main.html)
- 자동차 경로의 `searchOption=3`은 제공자의 초보 운전자 대상 탐색 모드다. 채점 기준, 회피 항목, 사고 위험 예측에 대한 보장은 미확인이다. Easy Drive 자체 운전 난이도 지표로 사용하지 않는다. 일반 경로의 `passList`는 최대 5개를 지원한다. 요청 URL은 상세 레퍼런스를 기준으로 한다. 샘플 페이지의 요청 URL에는 `/tmap`이 중복 표기되어 있다. [자동차 경로 상세](https://tmap-skopenapi.readme.io/reference/자동차-경로안내) · [경로 응답 예시](https://tmap-skopenapi.readme.io/reference/경로안내-샘플예제)
- 다중 경유지 API는 지정한 순서를 따라 경로를 구한다. 경유지 순서 최적화는 별도 기능이다. 30개와 100개 문서에도 `searchOption` 값 `3`이 기재되어 있으며 해당 본문 필드 타입은 문자열이다. [30개](https://tmap-skopenapi.readme.io/reference/다중-경유지-안내-10) · [100개](https://tmap-skopenapi.readme.io/reference/다중-경유지-안내-100-1) · [200개](https://tmap-skopenapi.readme.io/reference/다중-경유지-안내-200-1) · [공통 응답 예시](https://tmap-skopenapi.readme.io/reference/다중-경유지-안내-샘플예제)
- 교통정보 기본 모드와 `ACC`는 `minLat`, `minLon`, `maxLat`, `maxLon`이 필요하다. `AUTO`는 `centerLat`, `centerLon`, `zoomLevel`, `AROUND`는 중심 좌표와 `radius`, `POINT`는 중심 좌표가 필요하다. 모드별 `zoomLevel` 생략 허용 여부는 미확인이다. [교통정보 상세](https://tmap-skopenapi.readme.io/reference/교통정보-1) · [교통정보 응답 예시](https://tmap-skopenapi.readme.io/reference/교통정보-샘플예제)
- Road API는 입력 좌표를 도로에 매칭하는 기능이다. 범용 도로 네트워크 원본 제공 여부는 미확인이다. 요청 주소는 각 상세 레퍼런스를 기준으로 한다. [가까운 도로](https://tmap-skopenapi.readme.io/reference/가까운도로찾기) · [100개](https://tmap-skopenapi.readme.io/reference/roadapi-1) · [500개](https://tmap-skopenapi.readme.io/reference/roadapi-500-1) · [1,000개](https://tmap-skopenapi.readme.io/reference/roadapi-1000) · [응답 예시](https://tmap-skopenapi.readme.io/reference/roadapi-샘플예제)
- POI 필드는 응답 형식과 결과에 따라 누락될 수 있다. 예시의 숫자 필드가 JSON에서 문자열로 표현되는 경우가 있어 실제 승인 상품으로 타입을 확인한다. [POI 상세](https://tmap-skopenapi.readme.io/reference/장소통합검색) · [POI 응답 예시](https://tmap-skopenapi.readme.io/reference/poi-검색-샘플예제)

### 저장과 재배포

공개 TMAP 약관은 Open API 데이터를 저장한 뒤 24시간 이상 사용하는 것을 제한한다. 지도·POI·경로·도로 매칭·교통정보 등 결과를 장기 저장하거나 제3자에게 재배포할 수 있는지, 파생 데이터와 지도 자산에 별도 조건이 적용되는지는 미확인이다. 계약 또는 상품 약관에서 권한을 확인한 뒤 저장·배포 방식을 결정한다. 무료 한도 초과 사용에는 별도 요금제가 안내되어 있으며 실제 가입과 과금은 사용자 승인 후 진행한다. [TMAP API 약관](https://tmapapi.tmapmobility.com/terms.html)

## 기상청 단기예보 조회서비스

공공데이터포털 상품 ID는 `15084084`이다. 전국 예보 격자 기반 GET REST 서비스이며 XML과 JSON을 제공한다. 아래 경로는 포털 기본 주소 `https://apis.data.go.kr/1360000/VilageFcstInfoService_2.0`와 API허브 기본 주소 `https://apihub.kma.go.kr/api/typ02/openApi/VilageFcstInfoService_2.0`에 각각 연결한다. 로컬 `KMA/단기예보조회서비스_API활용가이드_261019.docx`에서 네 작업을 확인했다. 가이드 요청 표에는 `serviceKey`, 포털 공개 표에는 `ServiceKey`, API허브 호출 예시에는 `authKey`가 표시된다. STEP 04에서 포털 초단기실황의 `serviceKey` 호출이 성공했다. API허브의 초단기예보 URL은 해당 작업 명세와 공식 API허브를 기준으로 하며, 로컬 가이드의 한 호출 예시에는 서비스 경로가 빠져 있다. [공공데이터포털 공식 상품](https://www.data.go.kr/en/data/15084084/openapi.do) · [기상청 API허브 예특보](https://apihub.kma.go.kr/apiList.do?seqApi=10)

| 작업 | 메서드 및 공통 주소 뒤 경로 | 공통 필수 쿼리 외 필수 입력 | 주요 응답 필드 |
| --- | --- | --- | --- |
| 초단기실황 | `GET /getUltraSrtNcst` | `base_date`, `base_time`, `nx`, `ny` | `baseDate`, `baseTime`, `nx`, `ny`, `category`, `obsrValue` |
| 초단기예보 | `GET /getUltraSrtFcst` | `base_date`, `base_time`, `nx`, `ny` | `baseDate`, `baseTime`, `nx`, `ny`, `category`, `fcstDate`, `fcstTime`, `fcstValue` |
| 단기예보 | `GET /getVilageFcst` | `base_date`, `base_time`, `nx`, `ny` | `baseDate`, `baseTime`, `nx`, `ny`, `category`, `fcstDate`, `fcstTime`, `fcstValue` |
| 예보버전 | `GET /getFcstVersion` | `ftype`, `basedatetime` | `version`, `filetype` |

- 공통 필수 쿼리는 발급처별 인증키, `pageNo`, `numOfRows`다. `dataType`은 선택이며 기본값은 XML이다. 공통 응답 필드는 `resultCode`, `resultMsg`, `numOfRows`, `pageNo`, `totalCount`, `dataType`이다. `nx`, `ny`는 예보 격자 좌표다. 로컬 `KMA/기상청41_단기예보 조회서비스_오픈API활용가이드_격자_위경도(2610).xlsx`의 최신 격자 시트를 좌표 매핑 자료로 사용한다. [공식 요청·응답 명세](https://www.data.go.kr/data/15084084/openapi.do)
- 포털 공개 조건은 무료, 개발계정 신청 가능 트래픽 10,000건, 운영계정 활용사례 등록 후 증설 신청 가능이다. 집계 주기, 실제 승인량과 별도 API허브 할당량은 미확인이다. [공식 트래픽 안내](https://www.data.go.kr/en/data/15084084/openapi.do)
- 포털은 공공누리 제1유형 출처표시와 제3자 권리 대상의 저작권 표시를 명시한다. 공공누리 제1유형이 적용되는 자료는 출처표시 조건으로 이용할 수 있다. 제3자 권리가 포함된 자료의 재배포 권한과 별도 저장 기간은 미확인이다. [공식 상품](https://www.data.go.kr/data/15084084/openapi.do) · [공공누리 제1유형](https://www.kogl.or.kr/info/licenseType1.do)

## 교통사고 다발지역 REST API 5종

로컬 `TAAS/`의 기술문서 HWP 4개와 보행자 명세 PDF 3쪽을 확인했다. 아래 네 포털 상품은 가이드의 서비스명과 REST 작업 경로가 공개 상품과 일치한다. HWP 예시는 HTTP를 사용하지만 아래 HTTPS 주소는 현재 공식 포털에 기재된 주소다.

| 상품 | GET 요청 URL | 공개 비용 및 이용조건 |
| --- | --- | --- |
| 결빙 교통사고 다발지역 | `https://apis.data.go.kr/B552061/frequentzoneFreezing/getRestFrequentzoneFreezing` | [공공데이터포털 15058135](https://www.data.go.kr/en/data/15058135/openapi.do) |
| 법규위반별 교통사고 다발지역 | `https://apis.data.go.kr/B552061/frequentzoneLgrViolt/getRestFrequentzoneLgrViolt` | [공공데이터포털 15058087](https://www.data.go.kr/data/15058087/openapi.do) |
| 어린이보호구역 내 어린이 교통사고 다발지역 | `https://apis.data.go.kr/B552061/schoolzoneChild/getRestSchoolzoneChild` | [공공데이터포털 15058311](https://www.data.go.kr/en/data/15058311/openapi.do) |
| 지자체별 교통사고 다발지역 | `https://apis.data.go.kr/B552061/frequentzoneLg/getRestFrequentzoneLg` | [공공데이터포털 15057467](https://www.data.go.kr/en/data/15057467/openapi.do) |
| 보행자 교통사고 다발지역 | `https://opendata.koroad.or.kr/data/rest/frequentzone/pedstrians` | [공단 REST 명세](https://opendata.koroad.or.kr/api/selectPedstriansDataSet.do) · [포털 연계데이터 1913](https://www.data.go.kr/data/1913/linkedData.do) |

- 포털 4종 공통 필수 쿼리는 URL 인코딩된 `ServiceKey`, `searchYearCd`, `siDo`, `guGun`, `numOfRows`, `pageNo`다. `type`은 선택이며 `xml` 또는 `json`이다. `siDo`는 법정동 시도 2자리 코드, `guGun`은 시군구 3자리 코드다. 텍스트 코드의 앞자리 0을 보존한다.
- 보행자 REST 쿼리는 공단 포털 발급 `authKey`, `searchYearCd`, `siDo`, `guGun`이 필수다. `type`(`xml` 또는 `json`), `numOfRows`, `pageNo`는 선택이다. 공식 페이지의 쿼리 방식 조회 예시를 기준으로 GET 요청을 구성한다. 문서에 메서드가 별도 필드로 표시되지는 않아 실제 GET 동작은 STEP 04에서 검증한다.
- 5종 결과 필드는 `resultCode`, `resultMsg`, `totalCount`, `numOfRows`, `pageNo`와 사고 레코드의 `afos_fid`, `afos_id`, `bjd_cd`, `spot_cd`, `sido_sgg_nm`, `spot_nm`, `occrrnc_cnt`, `caslt_cnt`, `dth_dnv_cnt`, `se_dnv_cnt`, `sl_dnv_cnt`, `wnd_dnv_cnt`, `lo_crd`, `la_crd`, `geom_json`이다. 중심점·폴리곤은 EPSG:4326이다. 보행자 JSON의 레코드 배열은 `items.item`이며 결과 코드는 `00` 성공, `03` 데이터 없음, `10` 파라미터 오류, `99` 기타 오류다. 포털 4종은 문서별 결과 코드 표기와 예제가 달라 응답 구조와 코드를 STEP 04에서 각각 확인한다.
- 포털 4종 공개 조건은 무료, 개발계정 신청 가능 트래픽 10,000건, 운영계정 활용사례 등록 후 증설 신청 가능, 이용허락범위 제한 없음이다. 집계 주기, 실제 승인량과 별도 저장 기간은 미확인이다. HWP의 초당 트랜잭션 사양은 계정 할당량으로 사용하지 않는다.
- 보행자 연계자료는 무료로 표시된다. 공단 명세 PDF는 이용 시 출처와 자료 링크 표시를 요구한다. REST 계정 호출 한도, 저장 및 재배포 허용 범위는 미확인이다. PDF의 자료조회 가능기간(2021~2025)과 API 데이터 제공기간(2019~2025)이 달라 실제 지원 연도 역시 미확인이다.

### 보행자 승인 상품 대조

포털 `1913`은 공단의 `selectPedstriansDataSet.do`로 연결되는 연계데이터 항목이다. 로컬 `TAAS/보행자 교통사고 다발지역_API명세.pdf`는 그 공식 페이지의 출력본이며 공단 REST 주소와 요청·응답 표를 포함한다. 공개 페이지와 PDF가 가리키는 데이터셋과 REST 규격은 일치한다. 별도 계정 승인 화면이나 승인 식별자는 이번 자료에 없어 프로젝트가 실제로 해당 공단 REST 상품을 승인받았는지는 미확인이다. 공공데이터포털 `ServiceKey`와 공단 REST `authKey`는 발급처를 확인해 연결한다.

사고다발지역은 상품별 사고 집계 기간과 선정 기준을 확인한 뒤 과거 사고 이력에 근거한 주의 정보로 활용한다. 운전 난이도 산정과 별개로 관리하며, 해당 구간의 현재 사고 확률을 나타내는 값으로 해석하지 않는다.

## 환경 변수와 인증 연결

프로젝트 루트에서 `.env.local.txt`의 변수명을 확인했다. `.env.local`은 확인되지 않았다. Next.js는 `.env.local.txt`를 자동 로드하지 않으므로 아래 매핑은 설정 계약이다. 키 값은 출력, 변경, 복사하지 않는다.

| 기존 변수 | 서버 요청에 연결할 인증 | 확인 상태 |
| --- | --- | --- |
| `TMAP_API_KEY` | TMAP REST 헤더 `appKey` | 헤더 명세 확인. 계정별 접근 권한 미확인. |
| `TAAS_API_KEY` | 한국도로교통공단 직접 제공 REST 5종의 쿼리 `authKey`. 포털 4종을 별도 구성할 때는 포털 발급 키와 `ServiceKey`를 쓴다. | 사용자가 기존 키의 공단 발급을 확인했다. 기존 파일에는 개별 상품 키 변수가 없었다. |
| `KMA_API_KEY` | 공공데이터포털 `getUltraSrtNcst` 쿼리 `serviceKey`. 별도 API허브 키에는 `authKey`를 쓴다. | 사용자가 기존 키의 공공데이터포털 발급을 확인했다. |

## 단계별 검증

- 검증 결과는 ESLint 통과, TypeScript 검사 통과, 보행자 요청 구성 테스트 통과다. 요청 테스트는 가상 키로 URL 인코딩, GET 메서드, 필수 변수, 선택 페이지 변수, 빈 키 거부를 점검했다. 문서에서 기존 키 값이 발견되지 않았고 환경 파일의 Git 제외도 확인했다.
- **STEP 02 문서 검토 완료, 승인 및 실호출 검증 미완료.** 로컬 활용가이드, 공식 상품, 인증 변수명 연결을 기록했다. 계정별 승인 목록·키 발급처·할당량은 키가 가려진 승인 화면에서 확인한다. 보행자 항목을 포함해 STEP 03을 진행할 수 있다. [서버 요청 구성 모듈](../src/lib/taas/pedestrian-request.ts)은 발급처를 확인한 공단 키의 일반 문자열을 인자로 받아 URL 인코딩을 한 번 적용한다. 모듈은 요청 객체만 구성하며 실제 호출은 STEP 04에서 연결한다.
- **STEP 04 실호출 예정.** 서버 환경 변수를 로드하고 발급처와 승인 상품을 확정한 뒤, 보행자 REST의 HTTPS GET, 정상 결과·자료 없음·인증 오류, 페이지 반환, 좌표 및 폴리곤을 확인한다. 포털 4종 및 기상청도 공식 주소와 해당 키로 검증한다. 키나 키가 들어간 URL은 로그에 남기지 않는다.
- **STEP 12 필요 시 추가 검증.** 보행자 지원 연도, 시도·시군구별 데이터 범위, 공단 호출 한도 및 재배포 조건을 재확인한다.
- TMAP의 웹 Invoke 호출 계약, Raster V2 공식 초기화, SDK 키 공개 조건, 가까운 도로 찾기 성공 스키마, 다중 경유지 내부 필수값, 상품별 실제 할당량과 재배포 권한은 미확인이다.

## STEP 04 서버 연결

공단 직접 제공 REST는 `https://opendata.koroad.or.kr/data/rest/frequentzone` 뒤에 아래 작업 경로를 붙인다. GET 요청으로 `authKey`, `searchYearCd`, `siDo`, `guGun`, `type=json`, `numOfRows`, `pageNo`를 전송한다. 일부 공식 예시에서 지역 코드 키를 소문자로 적지만 클라이언트는 요청 변수 표의 `siDo`, `guGun`을 사용한다.

| 상품 | 공단 작업 경로 | 공식 명세 |
| --- | --- | --- |
| 결빙 | `/freezing` | [공단 결빙](https://opendata.koroad.or.kr/api/selectFreezingDataSet.do) |
| 법규위반별 | `/lgrViolt` | [공단 법규위반별](https://opendata.koroad.or.kr/api/selectVioltDataSet.do) |
| 어린이보호구역 | `/schoolzone/child` | [공단 어린이보호구역](https://opendata.koroad.or.kr/api/selectSchoolChildDataSet.do) |
| 지자체별 | `/lg` | [공단 지자체별](https://opendata.koroad.or.kr/api/selectLgDataSet.do) |
| 보행자 | `/pedstrians` | [공단 보행자](https://opendata.koroad.or.kr/api/selectPedstriansDataSet.do) |

진단은 상품당 한 건을 요청하며 자동 재시도와 캐시를 사용하지 않는다. HTTP 상태와 JSON 응답 또는 XML 게이트웨이 오류의 서비스 코드를 별도로 판단한다. 진단 응답과 오류 로그에는 공급자 원문과 인증 URL을 포함하지 않는다. 진단의 지역 코드는 공급자 문서에 있는 개별 시험 입력이며 서비스 범위는 대한민국 전국이다.

일반 서버 요청은 시도당 5초 제한이다. 교통사고·기상 GET의 연결 또는 일시적 HTTP 오류에 최대 한 번 재시도하며 TMAP POST, 인증 오류, 호출 제한에는 재시도하지 않는다. HTTP 429와 공급자 제한 코드는 일시 차단한다. 일반 호출 예산은 프로세스별 24시간 동안 TMAP 100회, TAAS 일반 상품 각각 100회, 보행자 20회, 기상청 100회다. 이는 애플리케이션 내부 상한이며 실제 공급자 승인 한도나 다중 인스턴스 전역 한도가 아니다. TMAP과 TAAS 응답은 저장하지 않고 기상청의 정상 응답만 프로세스 메모리에 60초 캐시한다.

TMAP 공식 센터는 Web 지도 SDK 및 앱별 키 발급을 안내한다. 대상 계정에서 브라우저 키의 허용 도메인 강제와 지도 전용 권한 분리를 지원하는지는 공개 사양으로 확인하지 못했다. 두 조건이 확인되기 전에는 브라우저 SDK에 키를 배포하지 않는다. [TMAP 개발자센터](https://tmapapi.tmapmobility.com/main.html) · [SK open API 앱 안내](https://openapi.sk.com/products/detail?menuSeq=126&svcSeq=60)

### 2026-12-04 실제 호출 결과

| 상품 | HTTP | 본문 서비스 코드 | 결과 |
| --- | --- | --- | --- |
| TMAP 자동차 경로 | 200 | 해당 없음 | 경로 피처 확인 |
| 공단 결빙 | 200 | `00` | 데이터 응답 |
| 공단 법규위반별 | 200 | `00` | 데이터 응답 |
| 공단 어린이보호구역 | 200 | `03` | 테스트 연도·시군구에서 조회 결과 없음 |
| 공단 지자체별 | 200 | `03` | 테스트 연도·시군구에서 조회 결과 없음 |
| 공단 보행자 | 200 | `00` | 데이터 응답 |
| 기상청 초단기실황, 공공데이터포털 | 200 | `00` | 데이터 응답 |

기상청 초기 API허브 요청은 HTTP 401을 반환했으며 인식 가능한 본문 서비스 코드는 없었다. 실제 발급처가 공공데이터포털임을 확인한 뒤 해당 서비스로 1회 호출하여 해결했다. 공단 2종의 데이터 반환은 공식 코드표와 데이터가 존재하는 연도·지역으로 추가 확인할 수 있다. 키·응답 원문은 저장하지 않았다.

환경 진단에서 전국 기본값이 적용됐다. `NODELINK_RAW_DIR`은 경로 접근 불가, `NODELINK_PROCESSED_DIR`은 접근 가능, `NODELINK_DOCS_DIR`은 미설정으로 확인됐다. 실제 GIS 처리를 시작하기 전에 원본 경로 접근과 문서 경로 설정을 점검한다. 공급자 계정의 실제 할당량과 브라우저 키 정책은 여전히 미확인이다.

ESLint, TypeScript, 프로덕션 빌드를 통과했다. 모의 응답으로 HTTP 200 본문 오류, XML 제한 코드, 데이터 없음, 타임아웃, 재시도, 캐시, 호출 상한, 로그 비노출을 검증했다. 로컬 진단의 교차 출처 차단과 반복 호출 제한, 프로덕션의 GET·POST 진단 차단, 클라이언트 빌드의 기존 키 값 비노출도 확인했다.

## 전국 장소 검색과 지도 연동

브라우저는 동일 출처의 `POST /api/tmap`으로 검색 및 지도 요청을 보낸다. TMAP REST 키는 서버에서만 사용한다. 변환과 지도 표현에서 공통 좌표계는 WGS84이며 앱의 정규화 필드는 `{ lat, lon }`이다. 화면과 SDK `LatLng`는 위도·경도 순서다. 정적 지도의 `markers` 값은 공식 명세에 따라 경도·위도 순서로 직렬화한다.

| 기능 | 공식 GET 요청 | 보내는 필드와 읽는 응답 |
| --- | --- | --- |
| 전국 POI | `https://apis.openapi.sk.com/tmap/pois` | 서버 헤더 `appKey`. `version=1`, `searchKeyword`, `radius=0`, `reqCoordType=WGS84GEO`, `resCoordType=WGS84GEO`, `count=8`. `searchPoiInfo.pois.poi`에서 장소명, 주소, 입구 좌표 또는 중심 좌표를 읽는다. [공식 POI 명세](https://tmap-skopenapi.readme.io/reference/장소통합검색) |
| 주소 → 좌표 | `https://apis.openapi.sk.com/tmap/geo/fullAddrGeo` | 서버 헤더 `appKey`. `version=1`, `fullAddr`, `addressFlag=F00`, `coordType=WGS84GEO`, `count=8`. `coordinateInfo.coordinate`의 도로명 좌표 또는 지번 좌표를 읽는다. [공식 주소 지오코딩](https://tmap-skopenapi.readme.io/reference/full-text-geocoding) |
| 좌표 → 주소 | `https://apis.openapi.sk.com/tmap/geo/reversegeocoding` | 서버 헤더 `appKey`. `version=1`, `lat`, `lon`, `coordType=WGS84GEO`, `addressType=A10`. `addressInfo.fullAddress`를 읽고 입력 좌표를 유지한다. [공식 역지오코딩](https://tmap-skopenapi.readme.io/reference/reversegeocoding) |
| 정적 지도 | `https://apis.openapi.sk.com/tmap/staticMap` | 서버 쿼리 `appKey`, `version=1`, `coordType=WGS84GEO`, `latitude`, `longitude`, `zoom`, `width`·`height` 각 1–512px, `format=PNG`. 지도 패널 비율에 맞는 크기를 요청하고 같은 픽셀 영역에 경로를 그린다. 선택 지점에 `markers` 한 쌍을 전송한다. 실제 512×512 및 512×384 PNG의 공통 픽셀과 위치 이동을 비교해 동일 줌에서 축척이 유지되는 것을 확인했다. [공식 StaticMAP 명세](https://tmap-skopenapi.readme.io/reference/staticmap) |
| Vector 지도 SDK | `https://apis.openapi.sk.com/tmap/vectorjs` | `version=1`과 별도 브라우저 지도 키를 쓴다. 현재 키가 없어 서버 정적 지도를 사용한다. [TMAP 개발자센터](https://tmapapi.tmapmobility.com/main.html) |

- POI·지오코딩의 서버 예산은 기능 그룹별 프로세스당 24시간 300회, 정적 지도는 100회다. 공개 무료 한도는 POI 20,000건, 지오코딩 20,000건, StaticMAP 1,000건/일이며 실제 계정의 한도는 별도로 확인한다. 검색은 420ms 지연 후 보내고 입력이 바뀌면 진행 중인 요청의 화면 반영을 중단한다. 공급자 응답은 보존하지 않는다. [TMAP API 약관](https://tmapapi.tmapmobility.com/terms.html)
- 브라우저 지도에는 `NEXT_PUBLIC_TMAP_MAP_KEY`를 사용한다. 로컬 루프백 주소는 기본 활성화되고 공개 주소는 `TMAP_MAP_ALLOWED_ORIGINS`에 지정한다. 동일한 서버 REST 키 값은 SDK에 전달하지 않는다.
- 위치 권한 거부, 조회 시간 초과, GPS 오차, 결과 없음, API 오류를 화면에서 구분한다. 최근 검색은 사용자가 입력한 장소명과 주소만 브라우저에 저장한다. 위치 좌표와 공급자 검색 결과는 기록하지 않는다.

### 검증 결과

2026-12-04 실호출에서 서울역, 부산역, 대전역, 광주송정역, 강릉역, 제주국제공항이 각각 주소와 WGS84 좌표를 반환했다. 부산 도로명 주소로 주소·좌표 양방향 변환을 확인했다. 정적 지도 PNG, 빈 검색 결과, 위도·경도 순서가 뒤바뀐 입력 거부도 확인했다.

ESLint, TypeScript, 프로덕션 빌드를 통과했다. Edge에서는 데스크톱과 모바일 레이아웃, 검색 디바운스, 두 지점 선택 및 교환, 정적 지도 확대·축소와 지점 전환, 위치 권한 거부와 모의 GPS 오차 표시, 기록 삭제, 오류 안내를 점검했다. 현재 구성에서 정적 지도는 한 번에 선택한 지점의 마커를 표시한다. 모의 Vector SDK로 중심 이동, 확대·축소와 두 마커 전달을 확인했으며 실제 키가 필요한 공급자 SDK 렌더링은 미검증이다. 추천 경로와 주행 안내는 별도의 예시 흐름이다.

## Vector Map SDK v3

사용자가 확인한 공식 지도 생성 예제에 따라 브라우저에서 `GET https://apis.openapi.sk.com/tmap/vectorjs?version=1&appKey=<지도용 App Key>`를 로드한다. React가 브라우저 DOM을 준비한 뒤 `Tmapv3.Map`을 생성한다. 하나의 진행 중 로드 요청을 공유하고, 지도 화면이 닫히면 이벤트·마커·경로선·크기 감시를 정리한다. 키가 비었거나 SDK 로딩에 실패하면 서버 StaticMAP을 사용한다. [공식 Vector JS 가이드](https://tmapapi.tmapmobility.com/main.html)

- 마커는 `Tmapv3.Marker`와 `setPosition`, 경로선은 `Tmapv3.Polyline`과 `setMap`, 지도 이동과 확대·축소는 `setCenter`, `fitBounds`, `zoomIn`, `zoomOut`을 사용한다. 로컬의 공식 SDK 배포본에서 `Click`, `MoveEnd`, `ZoomEnd` 이벤트와 클릭 페이로드를 확인했다. [TMAP Vector JS 레퍼런스](https://tmapapi.tmapmobility.com/main.html#webv3VSM/docs/WebDocs.Map)
- 경로선 원본은 TMAP 자동차 경로의 GeoJSON LineString 좌표다. STEP 06에서 기존 단일 옵션 기능을 세 가지 실제 후보 비교로 교체했다. [TMAP 자동차 경로 명세](https://tmap-skopenapi.readme.io/reference/자동차-경로안내)
- 클릭 좌표는 WGS84와 EPSG:3857로 표시한다. 좌표 변환과 경로 형상 검증은 TypeScript 모듈로 분리했다. 지도는 경로 좌표가 교체되면 기존 선을 제거하고, 차량 위치·추적 입력이 공급되면 차량 마커를 이동하도록 구성했다. 지속 GPS 추적과 자동 재탐색은 후속 단계다.

### 공개 배포 및 키 정책

- **대시보드 관찰** 사용자는 현재 TMAP Free, 일반 App Key 발급·재발급, IP 제한, 모든 IP 허용 상태를 확인했다. 별도 공개 지도 키 메뉴와 도메인·Referer 설정 메뉴는 해당 대시보드에서 확인되지 않았다. 동일 Free 앱에서 서로 다른 두 App Key를 동시에 사용할 수 있는지, 지도 전용 권한 또는 별도 한도를 부여할 수 있는지는 미확인이다.
- **앱의 설정** 기존 REST 키는 `TMAP_API_KEY`에 둔다. 지도 시험용으로 별도로 확보한 일반 App Key를 `NEXT_PUBLIC_TMAP_MAP_KEY`에 설정한다. 공개 주소에서는 `TMAP_MAP_ALLOWED_ORIGINS`로 SDK 전달을 활성화한다. 이는 앱 내 제어다. 브라우저로 전달된 키는 SDK 요청 URL과 개발자 도구에 표시되어 제3자가 복사하고 공급자 API에서 재사용할 수 있다. 서버 키와 값이 일치하면 앱은 StaticMAP으로 동작한다.
- **운영 조건** 공급자 요금표의 Free 기준은 지도보기 일 100,000건, 자동차 경로안내 그룹과 StaticMAP 각각 일 1,000건이다. 데이터는 저장 후 24시간 이상 사용할 수 없고, 동일 서비스의 한도 분산을 위한 다수 프로젝트 운용은 약관상 사용 중지 대상이 될 수 있다. 공개 운영 허용 범위, 실제 집계 기준, 키별 기능·사용량 제한과 재발급 절차는 계정 조건과 함께 확인한다. 브라우저 호출에서 최종 이용자의 IP로 제한하면 이용 가능한 네트워크가 달라질 수 있다. 키, IP 정책, 상품을 자동으로 변경하는 코드는 없다. [공식 요금표](https://openapi.sk.com/products/calc?menuSeq=5&svcSeq=4) · [TMAP 약관](https://tmapapi.tmapmobility.com/terms.html)

### SDK 검증 결과

실제 서버 TMAP 자동차 경로 호출 1회에서 HTTP 200과 유효한 WGS84 선분 12개를 확인했다. Edge 모의 SDK에서 초기화·크기 변경, 마커 이동, 경로선과 화면 맞춤, 클릭 좌표 변환, 확대·축소 이벤트, 화면 전환 후 이벤트 해제와 스크립트 단일 로드를 확인했다. EPSG:3857 왕복 변환과 GeoJSON 축 순서 검사도 통과했다. 프로덕션 빌드에서 로컬 및 명시 승인된 주소에만 설정용 키가 전달되며 미허용 주소와 서버 키 중복이 차단되는 것을 가상 키로 확인했다. 실제 Vector 타일과 브라우저 App Key의 공급자 권한은 별도 키를 설정한 뒤 검증할 항목이다.

### 전국 표준 노드·링크 준비

Python으로 2026-12-01 원본의 Shapefile·DBF 헤더와 PRJ를 읽었다. 노드 1,196,087개와 링크 1,583,274개를 확인했다. 원본은 `ITRF2000_Central_Belt_60`의 미터 단위 Transverse Mercator 좌표다. 전국 전처리 단계에서는 실제 PRJ에 근거한 WGS84 변환, 노드·링크 연결과 방향·회전 제약 검증을 Python으로 수행하고 파생물은 별도 경로로 관리한다. 이번 지도 작업은 헤더 점검까지 진행했다.

## STEP 06 자동차 경로 후보

`POST /api/tmap`에 `mode: "route"`, `start: { lat, lon }`, `end: { lat, lon }`를 전달한다. 백엔드는 `POST https://apis.openapi.sk.com/tmap/routes?version=1`에 서버용 `appKey` 헤더를 붙이고, 출발 및 도착 경도는 `startX`·`endX`, 위도는 `startY`·`endY`에 넣는다. 요청·응답 좌표계는 `WGS84GEO`, 정렬은 `sort=index`, 교통 정보는 `trafficInfo=Y`다. [자동차 경로 공식 명세](https://tmap-skopenapi.readme.io/reference/자동차-경로안내)

| 옵션 | 의미 | 실제 검증 |
| --- | --- | --- |
| `0` | 교통 상황을 고려한 기본 추천 | HTTP 200 및 경로 반환 |
| `2` | 교통 상황을 고려해 최소시간을 우선하는 탐색 | HTTP 200 및 경로 반환 |
| `3` | 교통 상황을 고려한 TMAP 초보운전 탐색 | HTTP 200 및 경로 반환 |

TMAP의 옵션 3을 별도의 Easy Drive 난이도 점수나 사고 위험 평가로 사용하지 않는다. 옵션마다 다른 선형 또는 시간이 보장되지는 않으며, 같은 지점을 다시 조회해도 교통 상황에 따라 후보가 달라질 수 있다.

- **확보 필드** 출발 Point의 `totalDistance`(m), `totalTime`(초), 제공된 `totalFare`(원), 안내 Point의 WGS84 좌표·`turnType`·`pointType`·`name`·`description`·`nextRoadName`, LineString의 좌표·`name`·`description`·`distance`·`time`·`roadType`·`facilityType`을 정규화한다. `geometry.traffic`에는 시작·끝 좌표 인덱스, 혼잡도, 속도가 들어올 수 있다. 문서의 단일 4원소 배열과 실제 응답의 중첩 배열을 처리하고, 미제공 값은 빈 목록 또는 null로 표시한다. `mainRoadInfo=Y`를 넣은 초기 실험에서도 별도 주요도로 응답 필드는 확인되지 않아 구간의 `name`을 사용한다. [공식 응답 예시](https://tmap-skopenapi.readme.io/reference/경로안내-샘플예제)
- **비교와 중복 제거** WGS84 좌표를 소수점 6자리로 정규화하고 동일한 연속 끝점을 병합한 뒤 이동 순서의 전체 선형을 비교한다. 같은 선형은 한 카드로 표시하되 옵션별 거리·시간·통행료는 유지한다. 카드 상세는 대표 옵션의 실제 구간이다. 회전 총계는 제공 코드에서 좌회전 `12/16/17`, 우회전 `13/18/19`, 유턴 `14`를 집계한다. 나머지 코드와 좌표는 안내 지점 목록에서 확인할 수 있다.
- **지도와 안내** Vector SDK에서는 실제 선분을 Polyline으로 표시한다. 브라우저 지도 키가 없을 때도 StaticMAP PNG 위에 해당 선형을 그린다. 512px 지도 이미지에 적용한 좌표 투영은 실제 마커의 픽셀 이동을 대조해 검증했다. 정적 지도 최소 확대 단계에서도 전체 경로가 이미지 범위를 벗어나면 범위 제한을 표시한다. 안내 미리보기는 공급자가 반환한 지점을 순차 표시한다.
- **비용과 실패 처리** 비교 한 번에 최대 3회, POST 자동 재시도 없음, 프로세스별 자동차 경로 24시간 상한 100회이며 동시 비교는 최대 4건이다. 같은 좌표 쌍의 진행 중 호출을 공유하며 성공은 90초, 오류 포함 결과는 15초간 최대 32건을 프로세스 메모리에 보관한다. 인증 오류 또는 한도 초과 시 남은 옵션의 호출을 중단한다. 유효한 후보가 없는 경우 경로선은 표시하지 않는다. 이 상한은 여러 서버를 합산한 공급자 할당량과 별개다. Free의 공개 경로안내 기준은 일 1,000건이다. [공식 요금표](https://openapi.sk.com/products/calc?menuSeq=5&svcSeq=4)

### 전국 실제 호출과 화면 검증

서울·부산·대전·광주 시내, 대전–광주, 평창 농촌, 통영–거제 해안, 제주 본섬, 성산–우도 총 9개 구간을 비교했다. 27개 옵션 요청이 모두 성공했다. 당시 실제 후보 수는 부산·대전·통영–거제에서 2개, 나머지 6개 구간에서 1개였다. 우도 구간은 실제 경로 응답을 받았으며 교통 배열은 비어 있었다.

모바일 Edge에서 실제 후보 카드, 선택한 경로선, 회전 코드와 도로·교통 상세, 경로 안내 미리보기를 확인했다. 모의 오류 응답에서는 가상 후보나 선형이 생성되지 않았다. 단위 검증에서 좌표 정규화, 옵션별 요약 보존, 동시 요청 재사용, 캐시, 인증 오류 이후 호출 중단이 통과했다. 서울 확대 14와 제주 확대 13의 실제 정적 지도 마커 이동량을 투영 계산과 대조했다. 실제 Vector 타일 검증은 별도 브라우저 지도 키 준비 후 진행한다.
## 자동차 경로 정규화와 Action Margin

- 경로 ID는 정규화한 WGS84 형상의 해시다. 동일 형상의 옵션별 요약을 함께 보존하고, 화면에 사용하는 구간·안내점의 출처 옵션은 `source.option`으로 표시한다. `schema_validated`는 내부 응답 구조 검증 상태다.
- 공식 코드 및 구간 필드는 별도 TurnType 모듈과 내부 모델에서 관리한다. 미확인 코드는 원래 값을 보존하고 주행 행동에 매핑하지 않는다. 검증된 교통 구간은 좌표 인덱스 범위, 종류와 수치 형식을 확인한 공급자 응답이다. 혼잡도 0과 미정의 코드는 행동 판단에서 제외한다. 관측 시각과 전국 관측 범위는 이 응답으로 확인할 수 없다. [TMAP 자동차 경로 응답과 코드표](https://tmap-skopenapi.readme.io/reference/경로안내-샘플예제)
- 좌표 모델은 `{lat, lon}`이며 GeoJSON 입력은 `[lon, lat]`이다. 구간 정점의 누적거리는 좌표 간 거리 비율에 TMAP 구간 거리를 적용한다. 구간 거리 미제공 시 좌표 기반 추정으로 표시한다. 15m 넘게 단절된 구간을 별도 연속 그룹으로 묶고 연결 거리를 추가하지 않는다. 안내점은 앞뒤 형상에 35m 이내로 일치할 때 누적거리를 부여한다. 단절 경계, 일치 실패, 여러 후보가 비슷한 교차 위치는 거리 없이 원본 안내를 보존한다.
- 일반 회전과 진입·진출·분기는 각 TurnType에 따른다. 연속 회전과 복잡한 교차로 가능성은 회전·분기 간격과 교차로통과 시설을 근거로 추정한다. 지체·정체 진입은 문서화된 교통 등급 3–4 응답 구간에서 생성한다. 이벤트마다 출처, 적용 방향, 신뢰도, 검증 상태와 대체 안내를 보존한다. 상습 정체, 비보호 좌회전과 안전표지 안내는 적용 방향과 함께 검증할 수 있는 별도 자료를 확보할 때까지 미확인이다.
- `initialActionMargin`에서 초기 기준을 조정한다. 기본 8초·35m에 인접 회전·교차로, 도로 구조, 합류와 지체·정체 여유를 더한다. 구간 예상속도와 GPS 속도를 함께 사용해 거리 기준을 계산하고, 지체·정체와 합류에는 거리 하한을 추가한다. 남은 시간은 GPS 또는 구간 예상속도 기반 추정치이며 정지 또는 속도 미확인 상태에서는 미제공이다. 현재 임계값은 실제 주행 시험을 통해 보정해야 한다.
- GPS 분석은 주행 미리보기에서 직접 켠다. 경로에 일치하는 최근 위치만 적용하며, 권한 거부·낮은 정확도·경로 이탈·모호한 위치에서 실시간 여유 계산을 중단한다. GPS 분석은 추가 TMAP 요청을 사용하지 않는다.

### 검증 결과

- 부산 경로 비교 1회에서 TMAP 옵션 0·2·3이 모두 성공했다. 형상 중복을 묶어 후보 2개가 반환됐고, 구간 19개와 거리 위치를 확보한 안내점 18개를 확인했다.
- 회귀 테스트 4건, ESLint, TypeScript 검사 및 프로덕션 빌드가 통과했다. 모바일 크기의 Edge에서 경로 상세, 미리보기, 모의 GPS 속도 반영 및 위치 추적 끄기를 확인했다.
- 실제 차량 GPS 기반 주행과 준비 여유 기준의 적정성은 미확인이다. 상습 정체 이력, 방향별 비보호 좌회전 규제 및 안전표지 자료가 추가로 필요하다.

## Easy Drive V2.0 공식 명세 추가 검토

2026-12-05(KST) 검토. 위 STEP 02 및 후속 검증 이력을 유지한다. 아래의 **문서 확인**은 공개 명세 또는 요금표에 해당한다. **실호출 확인**은 이 문서의 기존 승인 계정 시험 기록을 가리킨다. **미확인**은 응답·권한·조건 중 확정할 수 없는 항목이다. V2.0 문서 검토에서는 신규 공급자 호출을 수행하지 않았다.

### TMAP 웹 SDK와 REST

REST 경로의 공통 접두사는 `https://apis.openapi.sk.com/tmap`이다. 인증·기본 요청 및 응답은 위 [TMAP 명세](#tmap)와 함께 읽는다. 아래 수치는 공개 Free 일 한도이며 승인 여부, 그룹 합산 방식, 차감 단위는 계정별 확인 사항이다. 국내 서비스로 사용하며 개별 데이터의 도로·지역별 지원은 결과 범위에서 확인한다. [공식 개발 가이드](https://tmapapi.tmapmobility.com/main.html#webservice/guide/webserviceGuide.guide2) · [공개 요금표](https://openapi.sk.com/products/calc?menuSeq=5&svcSeq=4)

| 대상 | 문서 확인 및 좌표·범위 | 실호출 확인과 미확인 |
| --- | --- | --- |
| Vector Map JavaScript SDK | `GET /vectorjs?version=1&appKey=…`. 스크립트 로딩 후 `Tmapv3.Map` 및 지도 객체 API를 사용한다. WGS84 지리 좌표 생성 순서는 `LatLng(lat, lon)`이다. 공개 지도보기 그룹은 일 100,000건이다. | SDK 객체는 모의 검증. 실제 브라우저 키로 타일·지도 렌더링, Vector 호출 차감 기준, 공개 운영 조건은 미확인. |
| POI 검색 | `GET /pois`, 헤더 `appKey`, 쿼리 `version=1`, `searchKeyword`. 요청·응답 좌표계를 지정할 수 있으며 앱은 WGS84를 지정한다. `searchPoiInfo.pois.poi`에서 입구·중심 좌표를 받는다. 일 20,000건. | 전국 여러 도시에 대해 실호출 확인. [상세 명세](https://tmap-skopenapi.readme.io/reference/장소통합검색) |
| 자동차 경로안내 | `POST /routes?version=1`, 헤더 `appKey`, JSON `startX/startY/endX/endY`. WGS84 요청에서 X는 경도, Y는 위도다. `FeatureCollection`의 안내 Point와 구간 LineString을 반환한다. 경로안내 그룹 일 1,000건. | 옵션 0·2·3 및 응답 경로·일부 구간 교통정보 실호출 확인. 나머지 옵션과 필드의 실제 적용 결과는 아래 표 참조. |
| 교통정보 | `GET /traffic`, 헤더 `appKey`, 쿼리 `version=1`, 상세 페이지에서 `zoomLevel` 필수 표기. 영역·중심점 등 모드별 좌표는 위 명세 참조. 지리적 검색 범위의 소통·돌발정보 피처를 조회한다. 일 1,000건. | 별도 교통정보 엔드포인트 실호출, 모드별 시간·도로 커버리지와 형상 좌표계 세부 계약은 미확인. 자동차 경로 안의 교통 응답 시험과 구분한다. [상세 명세](https://tmap-skopenapi.readme.io/reference/교통정보-1) |
| 타임머신 자동차 길 안내 | 상세 명세 `POST /routes/prediction?version=1`, 헤더 `appKey`, JSON `routesInfo`에 `departure`, `destination`의 `name/lon/lat`와 `predictionType`, ISO 8601 `predictionTime`이 필요하다. 요청·응답 좌표계 쿼리는 `WGS84GEO` 기본, `EPSG3857`, `KATECH`를 지원한다. 미래 교통을 반영한 예측 경로 `FeatureCollection`, 출발·도착 시각, 거리·시간·요금 합계를 명시한다. 경로안내 그룹 일 1,000건에 기재된다. | 실호출 미수행. 상세 페이지는 POST지만 공통 샘플 cURL은 GET이다. 설명상 `departure`는 도착시각을 입력해 출발을 예측하고 `arrival`은 출발시각을 입력해 도착을 예측한다. 실제 시간대 처리, 조회 가능 미래 범위와 승인 계정 동작은 미확인. [상세 명세](https://tmap-skopenapi.readme.io/reference/타임머신-자동차-길-안내) · [공통 샘플](https://tmap-skopenapi.readme.io/reference/경로안내-샘플예제) |
| 가까운도로찾기 | `GET /road/nearToRoad`, 헤더 `appKey`, 필수 쿼리 `version=1`, WGS84 `lat/lon`. 선택 `opt`는 전체·고속도로·일반도로 구분이고 `radius`는 m 단위다. | 성공 본문 필드, 응답 좌표계, 호출 차감 그룹과 별도 무료 한도 미확인. 공개 요금표의 기본 Road API 수치를 이 엔드포인트에 확정 적용하지 않는다. 실호출 미수행. [상세 명세](https://tmap-skopenapi.readme.io/reference/가까운도로찾기) |
| 이동한도로찾기 | `POST /road/matchToRoads`, `/road/matchToRoads500`, `/road/matchToRoads1000`. 헤더 `appKey`, 쿼리 `version=1`, 폼 `responseType`, `coords`. WGS84 경도·위도 쌍을 파이프로 나열하며 최대 100·500·1,000개다. `resultData.header`, 선택된 결과 형식의 `matchedPoints` 등으로 응답한다. 요금표는 순서대로 일 1,000·200·10건을 표시한다. | 실호출 및 계정별 제품 권한 미확인. 샘플 구조의 실제 반환 필드와 매칭 성공률은 별도 검증한다. [기본형](https://tmap-skopenapi.readme.io/reference/roadapi-1) · [500](https://tmap-skopenapi.readme.io/reference/roadapi-500-1) · [1,000](https://tmap-skopenapi.readme.io/reference/roadapi-1000) · [응답 샘플](https://tmap-skopenapi.readme.io/reference/roadapi-샘플예제) |

요금표에서 다중 경유지 100과 200에는 각각 일 50건, 20건이 표시된다. 위 STEP 02 표의 미확인 상태에 대한 공개 요금표 보완이며 승인 계정의 사용 자격은 미확인이다. Open API 취득 데이터는 저장 후 24시간 이상 사용할 수 없고 동일 서비스의 다중 프로젝트 사용은 이용 정지 대상이 될 수 있다. 파생 데이터·지도 자산·SDK 출력의 장기 저장 및 재배포 권한은 별도 상품 계약에서 확인한다. [TMAP 약관](https://tmapapi.tmapmobility.com/terms.html) · [공개 요금표](https://openapi.sk.com/products/calc?menuSeq=5&svcSeq=4)

### 자동차 경로 REST 옵션과 제공 기능

| 항목 | 공식 명세 | 실제 확인 범위 |
| --- | --- | --- |
| `trafficInfo` | 선택 문자열. `Y` 포함, `N` 제외. 선형의 `geometry.traffic`은 시작 정점 인덱스, 끝 정점 인덱스, 혼잡도, 속도 순서다. 혼잡도 0 정보 없음, 1 원활, 2 서행, 3 지체, 4 정체. | `Y` 요청에서 중첩 배열 응답 확인. 필드의 항상 반환 여부, 관측 시각과 장기 이력 제공 미확인. |
| `mainRoadInfo` | 선택 문자열. `Y`는 경로상 주요 도로 정보 표출, `N`은 미표출. | 공개 응답 예시에서 전용 출력 필드·구조 미확인. 옵션별 실호출 미수행. |
| `totalValue` | 선택 정수. 1 전체, 2 거리·시간·통행요금·택시예상요금만 요청. 응답 예시의 2는 `features[].properties`에 네 항목을 제공한다. | 전체 경로 형상 실호출 기록은 `totalValue` 값을 명시한 A/B 시험이 아니다. |
| `resCoordType` | 선택 문자열. `WGS84GEO` 기본, `EPSG3857` 또는 `KATECH` 선택. | WGS84 실호출 확인. 다른 두 좌표계 미검증. |
| `searchOption` | 선택 정수. 0 교통최적 추천, 1 무료 우선, 2 최소시간, 3 초보, 4 고속도로 우선, 10 유·무료 최단거리, 12 이륜차도로 우선, 19 어린이보호구역 회피. | 0·2·3 실호출. 제공자 옵션 3의 점수·회피 방식 미확인. 타임머신의 `routesInfo.searchOption`은 `"00"`부터 쓰는 별도 문자열 규격이다. |
| `TurnType` | 응답 필드는 `properties.turnType` 숫자. 12·16·17 좌회전, 13·18·19 우회전, 14 유턴. 52·53과 54–63은 차선 방향·번호 안내 코드, 71–76은 출구·분기 방향, 101–106·111–116은 고속도로·도시고속도로 진출입이다. 117·118은 방향 코드다. | 일부 회전·구조 코드는 실호출에서 관찰됐다. 비보호 좌회전 전용 코드, 차로별 허용 방향·추천 차로 배열, 합류부 토폴로지와 차로 연결 정보는 공개 REST 명세에서 미확인. 진입 안내를 합류 준비의 근거로만 사용한다. |

REST TurnType 전체 코드표는 공식 자동차 응답 절을 기준으로 관리한다. SDK 동명 타입이나 노드·링크의 회전 코드는 별도 규격이다. 미확인 코드로 비보호 좌회전이나 특정 차로 진입을 활성화하지 않는다. [요청 필드](https://tmap-skopenapi.readme.io/reference/자동차-경로안내) · [자동차 응답 및 코드표](https://tmap-skopenapi.readme.io/reference/경로안내-샘플예제)

### 네이티브 SDK

| 대상 | 공식 문서에서 확인한 계약 | 한도와 미확인 |
| --- | --- | --- |
| Navi SDK | Android, iOS Swift, Flutter 가이드가 제공된다. 앱에 내비게이션을 탑재하고 경로요청·주행·모의주행·위치 및 TBT를 처리한다. Android 초기화 시그니처는 `Context`, `clientID`, `apiKey`, `userKey`, `deviceKey`, 인증 콜백을 받는다. iOS에 `TmapDriveGuideLane`의 차로 수, 거리, 차로별 방향과 진행 가능 방향 필드가 있다. | 일반 공개 REST 엔드포인트·HTTP 메서드 해당 없음. 요금표 내비게이션 그룹 일 1건과 추가 사용 별도계약 표시. 실제 초기화, 발급 자격, 플랫폼별 필수 필드·좌표계 및 계량 단위, SDK 데이터 저장·재배포 계약은 미확인. |
| EDC SDK | 공식 가이드의 Android External Device Connector. TMAP 호스트 상태, 제어 명령과 `RGData` 콜백을 다룬다. `EDCAuthData(clientID, apiKey, packageName, userKey, deviceKey)`가 문서화되어 있다. 콜백 데이터 문서에는 차선, TBT, 안전운행, 혼잡도 구분이 있다. | 일반 공개 REST 엔드포인트·HTTP 메서드 해당 없음. Free 일 1건 표기는 확인했다. 호스트·기기·패키지 승인, 좌표계와 필드별 제공 범위, 호출 계량 단위, SDK 저장·재배포 계약과 실제 연동은 미확인. |

SDK 가이드의 인증 인자는 해당 초기화 시그니처에서 확인한 범위다. SDK 도입 전 버전별 명세, 배포 플랫폼, 별도 계약 및 비용을 확인한다. [TMAP SDK 공식 가이드](https://tmapapi.tmapmobility.com/main.html) · [TMAP 길안내 상품 소개](https://tmapmobility.com/support/data/path/about) · [공개 요금표](https://openapi.sk.com/products/calc?menuSeq=5&svcSeq=4)

EDC SDK의 공개 한도는 문서가 충돌한다. SK open API 요금표에는 일 1건, TMAP 공개 약관의 무료 한도 표에는 일 20건으로 기재된다. 적용 상품의 실제 한도와 차감 기준은 미확인이다. [공개 요금표](https://openapi.sk.com/products/calc?menuSeq=5&svcSeq=4) · [TMAP 약관](https://tmapapi.tmapmobility.com/terms.html)

### 공단 사고다발지역과 기상청

엔드포인트·인증·필수 변수·응답·이용조건은 기존 [공단 5종](#교통사고-다발지역-rest-api-5종)과 [기상청](#기상청-단기예보-조회서비스) 명세를 따른다. 공단 5종은 기준 연도별 사고 다발지점이며, 대상 사고와 공간·기간 선정 기준은 상품마다 다르다. 공공데이터포털의 `ServiceKey` 상품 계약과 STEP 04에서 실제 사용한 공단 발급 `authKey` 계약을 구분한다.

| 대상 | 공식 자료의 제공 범위 | 기존 실호출 |
| --- | --- | --- |
| 법규위반별 | 신호위반·중앙선침범의 연간 사고 집계. [공식 상품](https://www.data.go.kr/data/15058087/openapi.do) | 공단 GET 200 / `00` |
| 지자체별 | 연간 사고 중 지자체별 조건 충족 상위 최대 3개소. [공식 상품](https://www.data.go.kr/data/15057467/openapi.do) | 공단 GET 200 / `03`. 시험 조건에서 자료 없음. |
| 결빙 | 서리·결빙 노면 사고의 최근 5년 집계. [공식 상품](https://www.data.go.kr/data/15058135/openapi.do) | 공단 GET 200 / `00` |
| 어린이보호구역 내 어린이 | 보호구역에서 발생한 12세 이하 어린이 사고의 연간 집계. [공식 상품](https://www.data.go.kr/data/15058311/openapi.do) | 공단 GET 200 / `03`. 시험 조건에서 자료 없음. |
| 보행자 | 공단 연계자료 및 REST 작업. V2.0 검토 시 공단 공개 페이지 열람은 실패해 STEP 02에서 확보한 공식 출력본과 기존 명세를 근거로 유지한다. [포털 연계자료](https://www.data.go.kr/data/1913/linkedData.do) · [공단 REST 페이지](https://opendata.koroad.or.kr/api/selectPedstriansDataSet.do) | STEP 04 공단 HTTPS GET 200 / `00`. STEP 12에서 지원 연도·시군구, 페이지, 자료 없음·오류 코드, 좌표·폴리곤, 한도 및 이용조건을 다시 확인한다. [기존 요청 모듈](../src/lib/taas/pedestrian-request.ts) |
| 단기예보 조회서비스 | 전국 5km 격자의 초단기실황·초단기예보·단기예보 및 예보버전. 실황은 격자의 대표 관측값이며, 도로 표면 상태 판정에는 별도 근거가 필요하다. [공식 상품](https://www.data.go.kr/data/15084084/openapi.do) | 공공데이터포털 초단기실황 GET 200 / `00`. 나머지 세 작업과 API허브 사용 권한은 미확인. |

### 공공데이터 파일

아래는 파일 배포물이다. API 호출량과 요청 파라미터는 해당 없다. `../data/raw/`의 원본은 읽기 전용으로 확인했다. 표준 노드·링크 공개 배포 사이트 본문은 이번 도구에서 열리지 않아 국토교통부 구축기준, 배포 안내와 로컬 배포본을 구분해 기록한다. 파일별 보존 기간·파생물·재배포 권한은 제공기관의 배포 조건을 적용한다.

| 파일 | 공식 배포 범위와 로컬 확인 내용 | 이용조건 및 남은 확인 |
| --- | --- | --- |
| 전국 표준 노드·링크 | 국가 차원의 전자교통지도. 로컬 `[2026-12-01]NODELINKDATA`의 `MOCT_NODE`·`MOCT_LINK` Shapefile 세트에서 노드·방향성 링크 키, 차로수, 도로 유형 및 제한 속도 열을 확인했다. DBF 헤더상 노드 1,196,087건, 링크 1,583,274건이다. 두 PRJ가 `ITRF2000_Central_Belt_60`, GRS80, TM, 동 200,000m·북 600,000m, 경도 127°·위도 38° 원점을 명시한다. | 제공기관 배포본의 저장·재배포 조건과 실제 도로별 완전성 미확인. [국토교통부 구축기준](https://www.law.go.kr/LSW/admRulLsInfoP.do?admRulId=32722&efYd=0) · [국가교통DB 배포 안내](https://www.ktdb.go.kr/www/selectBbsNttView.do?bbsNo=18&key=301&nttNo=3026) |
| `MULTILINK.dbf` | 동일 배포본의 속성 테이블. DBF 헤더상 19,597건. `LINK_ID/MULTI_ID/ROAD_RANK/ROAD_TYPE/ROAD_NO/ROAD_NAME/REMARK`. 독립 좌표 필드 없음. | 연결 키 무결성, 중용구간 코드·관계의 세부 의미, 해당 배포본 이용조건 미확인. |
| `TURNINFO.dbf` | 동일 배포본의 속성 테이블. DBF 헤더상 44,108건. `NODE_ID/TURN_ID/ST_LINK/ED_LINK/TURN_TYPE/TURN_OPER/REMARK`. 독립 좌표 필드 없음. | 방향별 조인 무결성과 이 배포본의 코드북, 비보호 좌회전 식별 가능성, 이용조건 미확인. TMAP TurnType과 직접 매핑하지 않는다. |
| `전국도로안전표지표준데이터.csv` | 지자체의 주의·규제·지시 등 안전표지 취합 자료이며 노면표시는 제외된다. 로컬 CP949 전체 읽기에서 24열, 50,000행 확인. 표지 분류, 위치, 도로노선방향, 관리기관과 데이터기준일을 포함한다. | 무료. 포털은 일반 이용허락 안내에 연결한다. 로컬 추출본의 전국 완전성, 레코드별 방향 정확도, 위경도 datum, 일괄 재배포 세부 조건 미확인. [공공데이터포털 공식 표준](https://www.data.go.kr/data/15028194/standard.do) |
| `전국 도로표지 속성파일(20250417).csv` | 서울 열린데이터광장이 전국 파일과 서울 설치현황을 별도로 배포한다. 전국 파일의 로컬 CP949 전체 읽기에서 13열, 223,932행 확인. 표지 일련번호, 종별, X/Y, 위경도와 사진 참조 열이 있다. | 게시 메타데이터는 이용허락범위 제한 없음과 제3저작권자 없음을 표시한다. X/Y 투영·위경도 datum과 외부 사진 자산의 별도 사용 범위는 미확인. 도로명 안내용 표지 자료의 사진 참조는 별도로 검증한다. [공식 파일 페이지](https://data.seoul.go.kr/dataList/OA-15017/A/1/datasetView.do) |

파일 확인은 구조와 읽기 검증까지 수행했다. 전체 좌표 정합성, DBF 관계 검증, 방향별 도로 매칭과 표지 분류 검증은 후속 전처리 단계에서 수행한다.

## STEP 12 과거 교통사고 다발지역

공단 REST 5종을 경로 상세에 연결했다. 상품별 기준연도·지역·페이지 실호출, 지도 표시 및 교차·인접 처리의 기준과 한계는 [STEP 12 사고다발지역 문서](ACCIDENT_HOTSPOTS.md)에 기록했다.

## STEP 13 경로 기상·교통

기상청 단기예보와 TMAP 경로 교통 응답을 경로 상세 및 Action Margin과 연결했다. [STEP 13 조회 방식과 검증 기록](ROUTE_CONDITIONS.md)

