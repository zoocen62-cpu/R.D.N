<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## R.D.N 개발 규칙

R.D.N(Rookie Driver Navigation)은 초보운전자에게 예상 운전 부담이 적은 자동차 경로를 추천하고, 주의구간을 사전에 안내하는 내비게이션 웹앱이다. 아래 규칙을 설계, 구현, 검증, 배포의 모든 단계에 적용한다.

### 서비스 범위

- 기본 서비스 범위는 대한민국 전국이다. 전국 단위 처리에 문제가 생겨도 서울·경기 또는 다른 일부 지역으로 임의 축소하지 않는다.
- 지역 범위는 설정으로 변경할 수 있도록 설계한다. 기본값과 실제 운영 범위 변경은 사용자 승인 후 진행한다.

### API와 데이터

- 확보한 API와 공공데이터를 우선 활용한다. 실제 승인 상품의 공식 명세와 활용가이드에 근거해 기능, 요청 파라미터, 응답 필드를 구현한다. 근거가 없거나 접근할 수 없는 항목은 `미확인`으로 기록하고 필요한 공식 자료를 요청한다.
- API 실패, 조회 결과 없음, 데이터 미확보를 구분해 표시한다. 원천 데이터가 없으면 임의 값을 만들거나 분석 결과를 조작하지 않는다. 가짜 데이터, 추정값, 검증되지 않은 알고리즘의 결과를 실제 도로정보로 표시하지 않는다.
- 서버용 인증키를 로그, 오류 메시지, 화면, 클라이언트 번들, GitHub, 문서에 노출하지 않는다. 공식 TMAP Vector SDK에는 별도로 지정된 브라우저용 `NEXT_PUBLIC_TMAP_MAP_KEY`만 전달한다. 서버 키와 같은 값을 사용하거나 브라우저 키 값을 커밋하지 않는다. 인증 정보가 포함된 헤더와 쿼리 문자열을 기록하지 않는다.
- 원본 공간 데이터는 읽기 전용으로 취급하며 수정하거나 삭제하지 않는다. 변환·전처리 결과는 별도 경로에 저장한다. 대용량 원본은 프로젝트 외부의 `../data/`에서 관리한다.
- 새 API, 라이브러리, 외부 서비스 도입 전 필요성, 이용조건, 비용, 성능, Vercel 배포 호환성을 검토한다. 유료 서비스 가입, 유료 API 및 외부 서비스 사용, 과금이 발생하는 작업은 사용자 승인 후 진행한다.

### 경로 추천과 단계별 개발

- 예상 운전 난이도와 실제 사고 위험을 구분한다. 운전 부담을 예측하는 지표와 관측된 사고 이력은 각각의 근거, 기간, 한계를 기록한다. 낮은 난이도를 안전 보장으로 표현하지 않는다.
- 초보운전 난이도 분석과 맞춤형 경로 추천 알고리즘은 R.D.N의 핵심 기술로서 외부 API 호출 및 화면 코드와 분리한 독립 모듈로 개발한다.
- 기존 API가 필요한 기능을 제공하지 않으면 추가 공공데이터, 외부 API, 오픈소스 라이브러리를 검토한다. 기존 서비스에서 제공하지 않는 기능은 Python 또는 TypeScript 자체 구현을 적극 검토한다. 대용량 공간데이터 처리, 도로 네트워크 분석, 데이터 전처리, 복잡한 알고리즘에는 Python을 적극 활용한다.
- 기존 기능을 유지하면서 단계별로 개발한다. 문제가 발생하면 기능을 임의 삭제하지 않고 대체 구현 방법을 검토한다.
- 각 단계에서 구현 기능, 테스트와 결과, 해결되지 않은 문제, 추가로 필요한 데이터와 자료를 기록하고 사용자에게 보고한다. 실행하지 못한 검증은 사유와 함께 기록한다.
- API 명세와 확인 근거는 [docs/API_SPEC.md](docs/API_SPEC.md)에서 관리한다.

### R.D.N V2.0 공통 개발 원칙

- STEP 02의 완료 기록과 후속 단계의 실호출 이력을 보존한다. 추가 검토는 확인 날짜, 제공자, 공식 근거, 계정·상품별 권한 및 실호출 범위를 별도로 남긴다. 문서 확인, 실제 응답 확인, 모의 검증, 미확인을 구분한다.
- 브라우저 Vector SDK, 서버 REST, 네이티브 Navi SDK와 EDC SDK는 지원 플랫폼, 인증, 데이터 계약과 과금 단위가 각각 다를 수 있다. SDK 전용 타입·코드 및 이용 권한을 REST나 웹앱에 그대로 적용하지 않는다. 공식 상세 문서와 샘플이 충돌하면 양쪽 근거를 기록하고, 공급자 확인 또는 승인 상품 실호출 전까지 해당 동작을 확정하지 않는다.
- 주행 안내에는 출처, 관측·배포 시점, 도로 또는 링크 ID, 적용 방향, 좌표계, 검증 상태를 남긴다. REST 회전·차선 방향 코드만으로 비보호 좌회전, 정확한 적용 차로, 합류 구조를 확정하지 않는다. 사고 이력·기상 격자·순간 혼잡도·상습 정체·표지 설치 정보의 시간과 공간 범위를 각각 보존한다.
- 데이터셋은 배포본별로 기준일, 인코딩, 스키마, 좌표 참조체계와 조인 키를 확인한다. 표준 노드·링크 및 부속 DBF는 동일 배포본을 사용하고, 표지와 도로를 연결할 때는 방향과 도로 수준을 검증한다. 원본과 전처리 결과의 출처와 허용 범위를 추적할 수 있게 한다.
- 공개 요금표, 실제 계정 할당량과 앱 내부 예산을 구분한다. 저장·보존 기간, 파생물 이용, 출처 표시와 재배포 권한은 원본 상품별로 확인한 뒤 적용한다. TMAP Open API 데이터는 공개 약관의 저장 후 24시간 제한을 적용하고 동일 서비스의 한도 분산을 위해 프로젝트를 나누지 않는다.
- 공단 보행자 사고다발지역 요청 모듈과 STEP 02 명세를 유지한다. STEP 04의 실제 호출 결과를 보존하고 STEP 12에서 승인 상품과 지원 연도·지역, 결과 코드, 페이지, 좌표·폴리곤, 이용조건을 재검증한다.
