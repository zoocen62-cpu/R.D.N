# R.D.N — STEP 11: Master Design System & Component Specification

- **참조 기준**: `@STEP 10 — User Flow, Interaction & State Spec`, `/DESIGN.md`, `/tailwind.config.js`, `/components/*.html`
- **기존 시각 레퍼런스 보드**: `R.D.N — Design System` (`DESIGN.md` 기반 캔버스 보드)
- **대상**: Claude / Codex 실제 개발 인계 및 STEP 12 디자인 QA 기준 문서

---

## Deliverable A — Brand Guidelines (Brand Foundation)

| 항목 | 공식 표준값 | 상태 |
| :--- | :--- | :--- |
| **Brand Name** | `R.D.N` (대문자 및 마침표 유지, 생략 금지) | 기존 확정값 |
| **Full Name** | `rookie Driver Navigation` (`r` 소문자 표기 유지) | 기존 확정값 |
| **Korean Slogan** | `초보운전자를 위한, 초보운전자에 의한 내비게이션` | 기존 확정값 |
| **Core Message** | `빠른 길보다, 운전하기 편한 길.` | 기존 확정값 |
| **English Message** | `Drive Easy, Arrive Confidently.` | 기존 확정값 |
| **Design Personality** | Premium, Calm, Intelligent, Friendly, Minimal, Automotive Navigation | 기존 확정값 |

- **로고 및 워드마크 표현**: `36×36px` (`w-9 h-9`, 모바일 `w-8 h-8`) `bg-light-primary` (`#14263D`) 사각 라운드(`rounded-sm`, `8px`) 컨테이너 내부 `navigation` 심볼 + 우상단 `easy-green` (`#16A36A`) 상태 도트 + `R.D.N` 워드마크 조합.
- **잔존 표기 검수**: 사용자 노출 UI 텍스트에는 `Easy Drive` 미존재. 단, 일부 HTML 주석(`<!-- A. Easy Drive Recommended -->`)에 잔존하므로 **STEP 12 최종 QA 수정 대상**으로 기록.

---

## Deliverable B — Master Design Tokens 요약

토큰의 출처와 확정 수준을 4단계로 구분합니다: **기존 확정값**(`DESIGN.md` / `tailwind.config.js`), **기존 디자인에서 추출한 값**(HTML 클래스 사용 패턴), **표준화 제안값**(개발 인계용 보완), **최종 QA 확인 필요**.

- **Brand Color Tokens** (기존 확정값): `primary-navy` (`#14263D`), `deep-navy` (`#0B1728`), `easy-green` (`#16A36A`), `light-green` (`#E8F7EF`), `route-blue` (`#3478F6`), `background` (`#F5F7FA`), `surface` (`#FFFFFF`), `primary-text` (`#172435`), `secondary-text` (`#64748B`), `border` (`#E2E8F0`), `warning-amber` (`#F59E0B`), `critical-red` (`#DC2626`).
- **최소시간 경로**: 중립 회색 계열(`secondary-text` `#64748B`, `light-surface-container-high` `#E2E8F0`, 다크 `dark-text-muted` `#94A3B8`) 유지.
- **색상 의미 구분 원칙**: 브랜드(`#14263D`), 경로 종류(추천 초록/일반 파랑/최소시간 회색), 난이도(쉬움/보통/어려움), 데이터 검증(확인됨/일부 확인됨/미확인/갱신 필요/조회 실패), 주의(`#F59E0B`), 경고(`#DC2626`)는 색상이 겹치더라도 **반드시 아이콘 + 한국어 텍스트를 함께 표시**합니다.

*(전체 JSON / CSS Variables / TypeScript / Tailwind 매핑은 `@STEP 11 — Design Tokens Reference` 참조)*

---

## Deliverable C — Light & Dark Theme Specification

| 역할 | Light Theme (기존 확정값) | Dark Theme (기존 확정값) | 비고 |
| :--- | :--- | :--- | :--- |
| Background | `#F5F7FA` (`light-background`) | `#0B1728` (`dark-background`) | 최하위 캔버스 |
| Surface | `#FFFFFF` (`light-surface`) | `#14263D` (`dark-surface`) | 기본 카드/패널 |
| Surface Elevated | `#FFFFFF` (`light-surface`) | `#1C3048` (`dark-surface-elevated`) | 상향 카드/시트 |
| Primary Text | `#172435` (`light-on-surface`) | `#E2E8F0` (`dark-text-primary`) | 본문·제목 |
| Secondary Text | `#64748B` (`secondary-text`) | `#A8B5C7` (`dark-text-secondary`) | 보조 설명 |
| Muted Text | `#505F76` (`neutral-text-muted`) | `#94A3B8` (`dark-text-muted`) | 컨테이너 위 저채도 텍스트 |
| Border | `#E2E8F0` (`border`) | `#304258` (`dark-border`) | 1px 경계선 |
| Recommended Surface | `#E8F7EF` (`light-green`) | `#12382F` (`dark-recommended-surface`) | 추천 경로/성공 배경 |
| Warning Surface | `#FFEEDE` (`warning-container`) | `#352B1B` (`dark-warning-surface`) | 주의 배너/배지 |
| Critical Surface | `#FFEDEA` (`error-container`) | `#3A2028` (`dark-critical-surface`) | 오류/어려움 배경 |
| Navigation Banner | `#0B1728` / `#14263D` | `#14263D` / `#1C3048` | Zone A 주행 배너 |

- **추가 Foreground / Interactive 상태 토큰**:
  - `on-light-green` (`#005232`), `easy-green-accessible` (`#006D44`), `on-easy-green-accessible` (`#FFFFFF`), `on-route-blue-container` (`#002C6F`), `on-warning-container` (`#472A00`), `on-error-container` (`#690005`) — 기존 확정값
  - **Focus Ring**: `ring-route-blue` (`#3478F6`) 또는 `ring-easy-green` (`#16A36A`) — 기존 추출값
  - **Disabled**: `opacity-40` + `cursor-not-allowed` (Light/Dark 별도 명시 토큰은 **표준화 제안값**, 대비율 검증 대상)
- **TMAP 지도 테마와 React UI 테마 분리**: 일반 React UI는 `dark` 클래스 기반 시맨틱 토큰으로 전환되며, TMAP JavaScript SDK 지도의 야간 스타일 지원 여부는 **구현 확인 필요**입니다.

---

## Deliverable D — Typography & Layout Specification

- **Font Family**: `Noto Sans KR` (Google Fonts 로드 확정) / `Pretendard` (설계 기준 명시, 실제 CDN 로드는 `Noto Sans KR` 우선 적용). 숫자 데이터(`분`, `km`, `점`, `km/h`, `%`, 시각)는 `tabular-nums` 필수.
- **표준 텍스트 스타일 매핑**:
  - `Maneuver Distance`: `nav-distance` (`52px / 56px / 700`), 모바일 `nav-distance-mobile` (`32px / 36px / 700`) — 기존 확정값
  - `Maneuver Instruction`: `nav-maneuver` (`26px / 32px / 700`) — 기존 확정값
  - `Display / Speed Value`: `display-sm` (`28px / 36px / 700`) — 기존 확정값
  - `Page Title`: `headline-sm` (`20px / 28px / 700`) / `Route Duration`: `headline-md` (`22px / 30px / 700`) — 기존 확정값
  - `Section Title`: `title-lg` (`18px / 24px / 600`) / `Card Title`: `title-md` (`16px / 22px / 600`) — 기존 확정값
  - `Body`: `body-lg` (`16px / 24px / 400`), `body-md` (`14px / 20px / 400`) — 기존 확정값
  - `Secondary Text / Route Distance`: `body-sm` (`13px / 18px / 400`), `body-md` (`14px / 20px / 400`) — 기존 확정값
  - `Button Label`: `label-lg` (`15px / 20px / 600`) — 기존 확정값
  - `Badge Label / Caption / Navigation Status`: `label-md` (`12px / 16px / 600`), `label-sm` (`11px / 14px / 500`) — 기존 확정값
- **한국어 어절 단위 줄바꿈 원칙**: `word-break: keep-all` 필수 적용, 주행 중 Zone A/B 핵심 문구 말줄임표(`truncate`) 금지. `교차로 / 에서`, `방 / 향으로`, `11 / 시 방향`, `비 / 보호 좌회전` 같은 어절 분리는 **STEP 12 최종 QA 검수 대상**입니다.
- **8px Spacing & 12~20px Radius**: `gutter-xs` (`4px`), `gutter-sm` (`8px`), `gutter-md` (`16px`), `gutter-lg` (`24px`), `gutter-xl` (`32px`), `page-margin` (`16px`), `touch-target` (`48px`). Border Radius: `sm` (`8px`), `md` (`12px`), `lg` (`16px`), `xl` (`20px`), `full` (`9999px`).

---

## Deliverable E & F — Component Library & State Matrix 요약

총 8개 논리 그룹(**Group A Foundation ~ Group H System State**)으로 표준화했습니다. *(상세 22개 항목 명세 및 13개 상태 매트릭스는 `@STEP 11 — Component Library Reference` 참조)*

- **핵심 RouteComparisonCard 표준화**: `초보운전자 추천`(32분 / 18.4km / 24점 쉬움), `일반 추천`(29분 / 17.8km / 48점 보통), `최소시간`(27분 / 16.9km / 72점 어려움) 예시 수치는 **디자인 Fixture**로 분리하며, 프로덕션 UI에 하드코딩하지 않습니다. 선택된 카드·지도 Polyline·상세 보기·주행 시작 대상은 항상 단일 `Selected Route State`를 공유합니다.
- **DrivingDifficultyIndicator 표준화**: `0~100점` 상대적 운전 부담 지표 (`<35 쉬움`, `35~64 보통`, `>=65 어려움`). 사고 위험도·안전 보장 지표가 아니며, 데이터 부족 시 `0점` 또는 정상 등급 표시를 금지합니다.
- **ActionMarginIndicator (출발 전) vs ActionMarginNotice (주행 중)**: `200m 미만` / `200~400m 미만` / `400~800m 미만` / `800m 이상` 4단계 유지. 실제 안전거리·차선 변경 가능 여부·허가·사고 예측으로 표현하지 않습니다.

---

## Deliverable G — Navigation Component System (Zone A~E)

모든 실시간 주행 화면(`05`, `09`, `10`, `12`, `13~16`, `17`, `18`, `24`, `25`, `29~31`, `34~35`, `38~40`)은 **단일 `NavigationScreen`의 Zone A~E 구조**를 공유합니다:
- **Zone A**: `PrimaryNavigationBanner` (`ManeuverIcon`, `ManeuverDistance`, `ManeuverInstruction`, `NextManeuverPreview`)
- **Zone B**: `EarlyPreparationBanner` (`ActionMarginNotice`, `ConsecutiveTurnNotice`, `MergeGuidanceNotice`, `CongestedMergeNotice`, `BranchGuidanceNotice`, `ComplexIntersectionNotice`, `UnprotectedLeftTurnNotice`) 또는 `SystemStatusBanner` (`GPSStatusBanner`, `NetworkStatusBanner`, `RouteRecalculationBanner`)
- **Zone C**: `MapContainer` (`#tmap-container`)
- **Zone D**: `SpeedIndicator` + `SpeedLimitIndicator` (미확인 시 `SpeedUnavailableIndicator`) + `MapControls`
- **Zone E**: `NavigationStatusBar` + `VoiceGuidanceToggle` + `EndNavigationButton`

---

## Deliverable H — Maneuver Icon System

| Icon ID | Icon Name (Material Symbols) | 의미 | Source Screen | Default / Warning | 사용 제한 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `maneuver-straight` | `straight` | 직진 | `05`, `13` | `easy-green` / — | — |
| `maneuver-turn-left` | `turn_left` | 일반 좌회전 | `05`, `10` | `easy-green` / — | 비보호와 반드시 구분 |
| `maneuver-turn-right` | `turn_right` | 일반 우회전 | `05`, `13` | `easy-green` / — | — |
| `maneuver-uturn` | `u_turn_left` | 유턴 | `04` | `neutral-text-muted` | — |
| `maneuver-merge` | `merge` | 일반·정체 합류 | `09`, `14` | `easy-green` / `warning-amber` | 차선 변경 허가 의미 금지 |
| `maneuver-branch` | `fork_right` / `call_split` | 도로 분기 | `15` | `easy-green` / `warning-amber` | 합류(`merge`)와 혼동 금지 |
| `maneuver-consecutive` | `turn_slight_right` + `turn_left` | 연속 회전 | `13`, `29` | `easy-green` / `warning-amber` | — |
| `maneuver-complex` | `alt_route` / `roundabout_right` | 복잡한 교차로 | `16` | `warning-amber` | — |
| `maneuver-unprotected-left` | `turn_left` + `warning` 배지 | 비보호 좌회전 | `10`, `30` | `warning-amber` | 신호/진입 가능 여부 확정 금지 |
| `maneuver-arrival` | `flag` / `check_circle` | 목적지 도착 | `11` | `easy-green-accessible` | 실제 도착 판정 시만 표시 |
| `marker-vehicle` | `navigation` (원형 마커) | 현재 차량 위치·진행 방향 | `05`, `12` | `primary-navy` + `route-blue` cone | GPS 미확인 시 마지막 위치 구분 |

---

## Deliverable I & J — Data Verification & Data Binding Specification

- **5대 검증 상태**: `확인됨` / `일부 확인됨` / `미확인` / `갱신 필요` / `조회 실패`
- **엄격 구분 원칙**: `미확인` ≠ `검증된 0건`, `조회 실패` ≠ `결과 없음`, `마지막 확인 정보` ≠ `현재 실시간 정보`. 데이터 확보율·분석 신뢰도·운전 난이도 점수는 독립 관리합니다.

| UI Element | Required Data | Optional Data | Missing / Stale / Error Behavior | Verification Required |
| :--- | :--- | :--- | :--- | :--- |
| `LocationSearchField` | 검색 쿼리, 좌표 | 최근 검색, 주차장 진입로 | `22. EmptyState` vs `조회 실패` 분리 | TMAP POI API 계약 |
| `RouteComparisonCard` | 경로 ID, 소요시간, 거리, 난이도, 확보율 | 추천 근거, 신뢰도 | `23. AnalysisUnavailableCard` 표시 | 경로 탐색·난이도 API |
| `ActionMarginIndicator/Notice` | 다음 행동 거리, 구간 등급 | 연속 행동 간 거리 | `미확인` 배지 또는 비노출 | Action Margin 계산 조건 |
| `SpeedIndicator / Limit` | 실시간 속도(km/h), 제한속도 | 도로 유형 | `24. SpeedUnavailableIndicator` (`—`, `0km/h` 금지) | GPS 속도·제한속도 API |
| `GPSStatusBanner / NetworkStatusBanner` | 정확도, 연결 상태 | 마지막 확인 시각 | 독립 플래그 유지, 유효성 재확인 후 복구 | Geolocation / Network 이벤트 |

---

## Deliverable K & L — Responsive Layout & Accessibility Specification

- **6개 기준 Viewport**: `Mobile Portrait (390×844)` / `Large Mobile (430×932)` / `Mobile Landscape (844×390)` / `Tablet Portrait (768×1024)` / `Tablet Landscape (1024×768)` / `Desktop Split View (1440×900)`.
- **원칙**: 가로형 모바일(`844×390`)은 태블릿 레이아웃을 단순 복제하지 않고 2열 Compact Split(좌측 배너·상태 / 우측 지도)을 사용하며, 주행 중 핵심 안내를 보기 위해 스크롤하지 않도록 구성합니다. 화면 회전·리사이즈로 상태가 초기화되지 않습니다.
- **접근성 목표**: 일반 텍스트 `4.5:1`, 큰 텍스트 `3:1`, 주요 비텍스트 UI `3:1`, 터치 영역 최소 `48×48px`, `focus-visible` 링, `role="dialog"`/`aria-modal`, 색상 단독 구분 금지. 실제 주행 가독성은 별도 현장 검증이 필요합니다.

---

## Deliverable M, N & O — Screen Mapping, Developer Handoff & STEP 12 QA Checklist

- **UI Layer & Business Logic Separation**: Stitch HTML/CSS는 기존 GitHub 저장소를 무조건 덮어쓰지 않고, TMAP API·GPS·난이도 산정·Action Margin·경로 재탐색·음성 안내·PWA·Vercel 환경변수 로직을 보호하면서 React 컴포넌트 단위로 점진 통합합니다.
- **Implementation Limitation Report (구현 확인 필요 항목)**:
  1. GitHub 저장소 실제 폴더·컴포넌트·상태 관리 구조 및 API 응답 모델
  2. TMAP JavaScript SDK 기능 범위(야간 지도 스타일, 지도 회전, 폴리라인 클릭 선택 지원 여부)
  3. 운전 난이도 공식, Action Margin 계산 조건, 비보호 좌회전·제한속도·실시간 교통 데이터 확보 범위
  4. 운전자 맞춤 설정의 실제 추천 알고리즘 가중치 반영 및 저장 방식
  5. GPS 정확도 임계값, 경로 재탐색 트리거, TTS 음성 엔진 및 PWA 오프라인 정책
- **STEP 12 최종 QA 체크리스트**:
  - [ ] HTML 주석 내 잔존 `Easy Drive` 표기 정리 및 `R.D.N` 표기 통일
  - [ ] 한국어 어절 줄바꿈(`교차로 / 에서`, `방 / 향으로`, `11 / 시 방향`, `비 / 보호 좌회전`) 전수 검수
  - [ ] `미확인` vs `0건`, `0km/h` 금지, Action Margin 표현 정확성 검수
  - [ ] 운전자 설정 화면(`07`, `32`) 섹션 알파벳 접두어(`A.~G.`) 유지 여부 최종 확인
  - [ ] 모바일·태블릿 가로 모드 및 Light/Dark 대비율·48px 터치 영역·최신 고도화 버전 연결 최종 검증
