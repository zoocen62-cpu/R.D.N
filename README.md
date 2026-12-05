# R.D.N

**Rookie Driver Navigation** · 빠른 길보다, 운전하기 편한 길

초기 개발 명칭은 Easy Drive입니다.

R.D.N은 대한민국 전국의 초보운전자에게 예상 운전 부담이 적은 자동차 경로를 추천하고 주의구간을 미리 안내하는 내비게이션 웹앱 프로젝트입니다.

메인 화면에서 TMAP 실제 장소·주소 검색, 좌표 변환과 현재 위치 조회를 사용할 수 있습니다. 출발지와 목적지를 정하면 TMAP이 반환한 자동차 경로를 비교하고 지도에서 확인할 수 있습니다. 운전자 설정은 브라우저에 저장합니다.

## 기술 스택

- Next.js App Router, React, TypeScript
- Tailwind CSS 4, PostCSS, ESLint
- Node.js 20.9 이상, npm, Git

## 로컬 실행

```sh
npm ci
npm run dev
```

브라우저에서 <http://localhost:3000>을 엽니다. PowerShell에서 실행 정책이 `npm.ps1`을 차단하면 `npm` 대신 `npm.cmd`를 사용합니다. TMAP 검색과 정적 지도에는 서버 변수 `TMAP_API_KEY`가 필요합니다. 로컬 시작 스크립트는 `.env.local`이 없는 경우 Node.js 20.12 이상에서 기존 `.env.local.txt`를 메모리에 로드합니다.

## 검증

```sh
npm run lint
npm run typecheck
npm run build
```

STEP 03에서는 위 검사와 Edge 브라우저의 1,440px, 390px, 320px 화면에서 다섯 화면의 전환, 같은 출발지·목적지 입력 검증, 경로 선택, 설정 저장과 새로고침, 주행 예시의 도착 흐름을 확인했습니다. 테스트 중 외부 HTTP 요청은 발생하지 않았습니다. 실제 지도, 위치와 공급자 응답은 STEP 04 검증 범위이며 필요한 접근 권한과 데이터 출처는 [API 명세](docs/API_SPEC.md)에 기록되어 있습니다.

## STEP 04 로컬 API 진단

[환경변수 예시](.env.example)에 필요한 변수명을 정리했습니다. Next.js는 기존 `.env.local`을 읽습니다. 진단 실행기는 `.env.local`이 없을 때 Node.js 20.12 이상에서 기존 `.env.local.txt`를 메모리에만 로드합니다. 기존 개발 서버를 종료한 뒤 다음 명령으로 진단 서버를 실행할 수 있습니다.

```powershell
npm.cmd run dev:diagnostics
```

별도 터미널의 GET은 설정 상태만 확인합니다. POST는 지정한 상품에 한 번 요청하여 정리된 결과를 반환합니다.

```powershell
curl.exe http://localhost:3014/api/dev/diagnostics
curl.exe -X POST -H "x-rdn-diagnostic: 1" "http://localhost:3014/api/dev/diagnostics?source=tmap"
```

지원하는 `source`는 `tmap`, `freezing`, `lawViolation`, `schoolZone`, `localGovernment`, `pedestrian`, `kma`입니다. 진단은 로컬 개발 모드에서만 활성화됩니다. [API 명세와 서버 정책](docs/API_SPEC.md)

## 실제 지도와 전국 장소 검색

메인 화면의 출발지와 목적지에서 장소명, 주소 또는 좌표를 선택해 검색합니다. 좌표는 **위도, 경도** 순서로 입력합니다. 브라우저 위치를 쓰려면 HTTPS 또는 localhost에서 권한을 허용합니다. 최근 검색은 입력한 장소명·주소만 이 브라우저에 최대 8개 저장하며 개별 또는 전체 삭제가 가능합니다.

브라우저 지도 키가 비어 있으면 TMAP 정적 지도가 표시됩니다. Vector 지도에서 실제 타일을 시험하려면 기존 서버용 `TMAP_API_KEY`와 다른, 지도에서 사용할 수 있는 App Key를 `.env.local`의 `NEXT_PUBLIC_TMAP_MAP_KEY`에 넣고 개발 서버를 다시 시작하세요. 키 값은 채팅이나 커밋에 넣지 마세요. 로컬에서는 루프백 주소가 기본 활성화됩니다.

두 지점을 선택하고 **자동차 경로 찾기**를 누르면 일반 추천·최소시간 우선·초보운전 옵션을 조회합니다. 같은 선형은 한 카드로 묶고 선택한 경로는 Vector 지도 또는 정적 지도에 표시합니다. **선택 경로 상세 보기**에서 회전 코드, 도로 구간과 제공된 교통 정보를 볼 수 있습니다. 경로 안내 미리보기는 제공된 지점을 순서대로 살펴보는 기능입니다.

Vector 지도에서 지점을 클릭하면 WGS84와 EPSG:3857 좌표가 표시됩니다. 공개 배포에서 브라우저 키의 재사용 위험을 검토한 뒤 배포 때 사용할 환경 변수와 `TMAP_MAP_ALLOWED_ORIGINS`를 설정합니다. Free 상품 기준과 미확인 조건은 [TMAP 연동과 검증 기록](docs/API_SPEC.md)에 정리했습니다.

## 프로젝트 구조

| 경로 | 역할 |
| --- | --- |
| `src/app/` | App Router 페이지, 루트 레이아웃, 전역 스타일 |
| `src/components/` | 화면 컴포넌트 |
| `src/lib/` | 공용 설정과 로직 |
| `src/types/` | 공용 TypeScript 타입 |
| `scripts/` | 개발과 데이터 처리 스크립트용 |
| `tests/` | 자동화 테스트용 |
| `docs/` | 프로젝트 문서 |

환경 설정 파일과 인증키는 로컬에서 관리합니다. 대용량 원본 데이터는 프로젝트 밖의 `../data/`에 보관합니다. [GIS 원본 데이터 문서](docs/data.md)
