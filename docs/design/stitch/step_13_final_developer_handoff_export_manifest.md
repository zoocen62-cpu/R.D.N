# STEP 13 — Final Developer Handoff & Export Manifest

> **공식 서비스명**: R.D.N (`rookie Driver Navigation`)  
> **서비스 슬로건**: 초보운전자를 위한, 초보운전자에 의한 내비게이션  
> **핵심 메시지**: *빠른 길보다, 운전하기 편한 길.* (`Drive Easy, Arrive Confidently.`)  
> **서비스 형태 / 대상**: Mobile-first Responsive Navigation Web App / PWA · 대한민국 전국  
> **기준 버전**: `R.D.N Design System v1.0` · `R.D.N Production Design v1.0`  
> **목적**: STEP 01~12에서 완성·동결된 최종 디자인 자산을 기존 R.D.N GitHub 웹앱에 안전하고 점진적으로 반영하기 위한 개발 인계 및 Export 최종 패키지입니다.

---

## 1. 기존 명세 문서 확인 (Existing Documentation Audit)

현재 캔버스와 워크스페이스에 아래 **8개 기준 문서**가 모두 최신 버전으로 존재함을 확인했습니다.

| 문서명 | Canvas Node ID | 최신 상태 | 역할 |
|---|---|---|---|
| `@R.D.N — Design System` | `node_11551058293393022621` | 확정 (`v1.0`) | 마스터 디자인 원칙, 컬러, 타이포, 레이아웃 |
| `@STEP 10 — User Flow, Interaction & State Spec` | `node_3246384198116700302` | 확정 | 전체 사용자 흐름, 화면 전환, 상태 머신 |
| `@STEP 11 — Master Design System & Component Spec` | `node_3241164754588043567` | 확정 (`v1.0`) | 컴포넌트 구조, 상태, 접근성 통합 명세 |
| `@STEP 11 — Design Tokens Reference` | `node_13713976771967237041` | 확정 (`v1.0`) | JSON/CSS/TS/Tailwind 토큰 레퍼런스 |
| `@STEP 11 — Component Library Reference` | `node_838348728541058672` | 확정 (`v1.0`) | 컴포넌트 스티커 시트 및 변형 매핑 |
| `@STEP 12 — Final Design QA Report` | `node_10374285734126340313` | 확정 | QA-01~25 검수 결과 및 P1~P3 수정 이력 |
| `@STEP 12 — Production Design Freeze & Screen Inventory` | `node_15656147093320629308` | 확정 (`v1.0`) | 43개 승인 화면 + 9개 아카이브 화면 분류 |
| `@STEP 12 — Development Verification & Handoff Checklist` | `node_11922480973749412443` | 확정 | 개발/실기기/실차 검증 필수 체크리스트 |

---

## 2. Final Production Screen Package (논리적 개발 분류)

> **중요 원칙**: 아래 분류는 **논리적 애플리케이션 화면 및 상태 분류**이며, 43개 승인 디자인을 43개의 독립 React 페이지로 구현하도록 지시하지 않습니다. 실제 구현에서는 단일 페이지 내 상태 분기, 오버레이, 테마 토글, 반응형 레이아웃으로 통합 구현하는 것을 권장합니다.

- **A. Core Mobile Screens (7개 논리 화면)**:
  1. 메인 지도 (`01. 메인 지도 화면`)
  2. 장소 검색 및 출발지·목적지 설정 (`02. 장소 검색 및 출발지·목적지 설정`)
  3. 경로 비교 및 추천 (`03. 경로 비교 및 추천 (Step 03 고도화)`)
  4. 경로 상세 및 운전 난이도 분석 (`04. 경로 상세 및 운전 난이도 분석 (Step 03 고도화)`)
  5. 실시간 주행 안내 (`05. 실시간 주행 안내 (Step 04 고도화)`)
  6. 운전자 맞춤 설정 (`07. 운전자 맞춤 설정 (Step 05 고도화)`)
  7. 목적지 도착 (`11. 목적지 도착`)
- **B. Navigation State Variants (7개 주행 상태/특화 안내 변형)**:
  - 일반 실시간 주행(`05 V2`) · 연속 회전 및 Action Margin 조기 준비(`13`) · 정체구간 합류(`09 V2`) · 일반 합류(`14`) · 도로 분기(`15`) · 복잡한 교차로(`16`) · 비보호 좌회전(`10 V2`) · 경로 이탈 및 재탐색(`08 V2`)
- **C. System State Variants (9개 시스템/예외 상태 변형)**:
  - GPS 신호 미약 및 현재 위치 확인 불가(`17`) · 네트워크 연결 끊김(`18`) · 위치 권한 거부(`19`) · 경로 탐색 및 분석 진행 중(`20`) · 경로 탐색 실패 및 결과 없음(`21`) · 장소 검색 결과 없음(`22`) · 데이터 미확인 및 분석 제한(`23`) · 제한속도 및 현재 속도 미확인(`24`) · 주행 종료 확인(`25`)
- **D. Dark Mode Theme Variants (8개 야간 모드 변형)**:
  - 야간 실시간 주행(`12 V2`), 야간 메인 지도(`26`), 야간 경로 비교(`27`), 야간 경로 상세(`28`), 야간 연속 회전(`29`), 야간 비보호 좌회전(`30`), 야간 GPS 불가(`31`), 야간 맞춤 설정(`32`)
- **E. Responsive Layout Variants (12개 반응형 변형)**:
  - Large Mobile(`33`), Mobile Landscape(`34`, `35`), Tablet Portrait(`36~38`), Tablet Landscape(`39`, `40`), Desktop Split View/Detail(`06 V2`, `41~43`)

---

## 3. Final Screen Export Manifest (43개 승인 화면 + 9개 아카이브 분리)

### 3.1 Approved Production Design Manifest (43개)

> 범례 — **QA Status**: `PASS (Design)` / **Export Availability**: `Export Ready (Canvas Toolbar)` / **Dev Verification**: `Required` (TMAP·API·실기기·실차)

| Screen ID | Screen Name (Canvas Title) | Final Approved Version | Category | Logical App Screen | Theme | Viewport | Responsive Variant | Nav State Variant | System State Variant | Related Components | Related Interaction IDs | QA Status | Priority | Export Availability | Dev Verification |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `RDN-01` | 01. 메인 지도 화면 | v1.0 | Core Mobile | MainMap | Light | `390×884` | Mobile Portrait | - | - | `MapContainer`, `MapControls`, `BottomSheet` | `INT-01, 02, 03` | PASS | P1 | Export Ready | Required |
| `RDN-02` | 02. 장소 검색 및 출발지·목적지 설정 | v1.0 | Core Mobile | PlaceSearch | Light | `390×884` | Mobile Portrait | - | - | `SearchBar`, `button-icon` | `INT-04, 05, 06` | PASS | P1 | Export Ready | Required |
| `RDN-03V2` | 03. 경로 비교 및 추천 (Step 03 고도화) | v2.0 (STEP 03/12) | Core Mobile | RouteComparison | Light | `390×884` | Mobile Portrait | - | - | `MapContainer`, `BottomSheet`, `RouteComparisonCard` | `INT-07, 08, 09` | PASS | P1 | Export Ready | Required |
| `RDN-04V2` | 04. 경로 상세 및 운전 난이도 분석 (Step 03 고도화) | v2.0 (STEP 03/12) | Core Mobile | RouteDetail | Light | `390×1809` | Mobile Portrait | - | - | `DrivingDifficultyIndicator`, `DifficultyBreakdown`, `ActionMarginIndicator`, `ActionMarginNotice`, `DataVerificationBadge` | `INT-10, 11, 12` | PASS | P1 | Export Ready | Required |
| `RDN-05V2` | 05. 실시간 주행 안내 (Step 04 고도화) | v2.0 (STEP 04/12) | Core Mobile | LiveNavigation | Light | `390×884` | Mobile Portrait | Normal | - | `PrimaryNavigationBanner`, `ManeuverIcon`, `NextManeuverPreview`, `SpeedIndicator`, `SpeedLimitIndicator`, `NavigationStatusBar` | `INT-13, 14, 15` | PASS | P1 | Export Ready | Required |
| `RDN-07V2` | 07. 운전자 맞춤 설정 (Step 05 고도화) | v2.0 (STEP 05/12) | Core Mobile | DriverPreferences | Light | `390×2764` | Mobile Portrait | - | - | `DriverPreferencesScreen`, `DataVerificationBadge` | `INT-16, 17, 18` | PASS | P1 | Export Ready | Required |
| `RDN-11` | 11. 목적지 도착 | v1.0 (STEP 12) | Core Mobile | DestinationArrival | Light | `390×884` | Mobile Portrait | Arrived | - | `MapContainer`, `BottomSheet`, `NavigationStatusBar` | `INT-19, 20` | PASS | P1 | Export Ready | Required |
| `RDN-08V2` | 08. 경로 이탈 및 재탐색 (Step 07 고도화) | v2.0 (STEP 07/12) | Nav State | LiveNavigation (Rerouting) | Light | `390×884` | Mobile Portrait | Rerouting (A~D) | - | `PrimaryNavigationBanner`, `SystemStatusBanner`, `MapControls` | `INT-21, 22` | PASS | P2 | Export Ready | Required |
| `RDN-09V2` | 09. 정체구간 합류 조기 안내 (Step 04 고도화) | v2.0 (STEP 04/12) | Nav State | LiveNavigation (EarlyGuide) | Light | `390×884` | Mobile Portrait | Congestion Merge | - | `PrimaryNavigationBanner`, `EarlyPreparationBanner` | `INT-23` | PASS | P2 | Export Ready | Required |
| `RDN-10V2` | 10. 비보호 좌회전 별도 안내 (Step 04 고도화) | v2.0 (STEP 04/12) | Nav State | LiveNavigation (EarlyGuide) | Light | `390×884` | Mobile Portrait | Unprotected Left | - | `PrimaryNavigationBanner`, `EarlyPreparationBanner` | `INT-24` | PASS | P2 | Export Ready | Required |
| `RDN-13` | 13. 연속 회전 및 Action Margin 조기 안내 | v1.0 (STEP 04/12) | Nav State | LiveNavigation (EarlyGuide) | Light | `390×884` | Mobile Portrait | Consecutive Turn | - | `PrimaryNavigationBanner`, `EarlyPreparationBanner`, `ActionMarginIndicator` | `INT-25` | PASS | P2 | Export Ready | Required |
| `RDN-14` | 14. 일반 합류 사전 안내 | v1.0 (STEP 04/12) | Nav State | LiveNavigation (EarlyGuide) | Light | `390×884` | Mobile Portrait | General Merge | - | `PrimaryNavigationBanner`, `EarlyPreparationBanner` | `INT-26` | PASS | P2 | Export Ready | Required |
| `RDN-15` | 15. 도로 분기 사전 안내 | v1.0 (STEP 04/12) | Nav State | LiveNavigation (EarlyGuide) | Light | `390×884` | Mobile Portrait | Road Branch | - | `PrimaryNavigationBanner`, `EarlyPreparationBanner` | `INT-27` | PASS | P2 | Export Ready | Required |
| `RDN-16` | 16. 복잡한 교차로 사전 안내 | v1.0 (STEP 04/12) | Nav State | LiveNavigation (EarlyGuide) | Light | `390×884` | Mobile Portrait | Complex Intersection | - | `PrimaryNavigationBanner`, `EarlyPreparationBanner` | `INT-28` | PASS | P2 | Export Ready | Required |
| `RDN-17` | 17. GPS 신호 미약 및 위치 확인 불가 | v1.0 (STEP 07) | System State | LiveNavigation / MainMap | Light | `390×884` | Mobile Portrait | - | GPS Lost | `SystemStatusBanner`, `SpeedIndicator` | `INT-29` | PASS | P3 | Export Ready | Required |
| `RDN-18` | 18. 네트워크 연결 끊김 | v1.0 (STEP 07) | System State | Global Overlay | Light | `390×884` | Mobile Portrait | - | Offline | `SystemStatusBanner` | `INT-30` | PASS | P3 | Export Ready | Required |
| `RDN-19` | 19. 위치 권한 거부 | v1.0 (STEP 07) | System State | Permission Gate | Light | `390×884` | Mobile Portrait | - | Permission Denied | `SystemStatusBanner` | `INT-31` | PASS | P3 | Export Ready | Required |
| `RDN-20` | 20. 경로 탐색 및 분석 진행 중 | v1.0 (STEP 07) | System State | RouteComparison (Loading) | Light | `390×884` | Mobile Portrait | - | Loading | `SystemStatusBanner`, `BottomSheet` | `INT-32` | PASS | P3 | Export Ready | Required |
| `RDN-21` | 21. 경로 탐색 실패 및 결과 없음 | v1.0 (STEP 07) | System State | RouteComparison (Error) | Light | `390×884` | Mobile Portrait | - | Search Failed | `SystemStatusBanner` | `INT-33` | PASS | P3 | Export Ready | Required |
| `RDN-22` | 22. 장소 검색 결과 없음 | v1.0 (STEP 07) | System State | PlaceSearch (Empty) | Light | `390×884` | Mobile Portrait | - | Empty Result | `SearchBar`, `SystemStatusBanner` | `INT-34` | PASS | P3 | Export Ready | Required |
| `RDN-23` | 23. 데이터 미확인 및 분석 제한 | v1.0 (STEP 07) | System State | RouteDetail (Limited) | Light | `390×884` | Mobile Portrait | - | Unverified Data | `DataVerificationBadge`, `SystemStatusBanner` | `INT-35` | PASS | P3 | Export Ready | Required |
| `RDN-24` | 24. 제한속도 및 현재 속도 미확인 | v1.0 (STEP 07) | System State | LiveNavigation (SpeedState) | Light | `390×884` | Mobile Portrait | - | Speed Unavailable | `SpeedIndicator`, `SpeedLimitIndicator` | `INT-36` | PASS | P3 | Export Ready | Required |
| `RDN-25` | 25. 주행 종료 확인 | v1.0 (STEP 07) | System State | LiveNavigation (Modal) | Light | `390×884` | Mobile Portrait | - | End Confirm | `ConfirmationDialog` | `INT-37, 38` | PASS | P3 | Export Ready | Required |
| `RDN-12V2` | 12. 야간 모드 실시간 주행 안내 (Step 08 고도화) | v2.0 (STEP 08) | Dark Mode | LiveNavigation | Dark | `390×884` | Mobile Portrait | Normal | - | `PrimaryNavigationBanner`, `SpeedIndicator`, `NavigationStatusBar` | `INT-13~15` | PASS | P4 | Export Ready | Required |
| `RDN-26` | 26. 야간 메인 지도 | v1.0 (STEP 08) | Dark Mode | MainMap | Dark | `390×884` | Mobile Portrait | - | - | `MapContainer`, `MapControls`, `BottomSheet` | `INT-01~03` | PASS | P4 | Export Ready | Required |
| `RDN-27` | 27. 야간 경로 비교 및 추천 | v1.0 (STEP 08) | Dark Mode | RouteComparison | Dark | `390×884` | Mobile Portrait | - | - | `RouteComparisonCard`, `BottomSheet` | `INT-07~09` | PASS | P4 | Export Ready | Required |
| `RDN-28` | 28. 야간 경로 상세 및 운전 난이도 분석 | v1.0 (STEP 08) | Dark Mode | RouteDetail | Dark | `390×1357` | Mobile Portrait | - | - | `DrivingDifficultyIndicator`, `DifficultyBreakdown`, `ActionMarginIndicator` | `INT-10~12` | PASS | P4 | Export Ready | Required |
| `RDN-29` | 29. 야간 연속 회전 및 Action Margin | v1.0 (STEP 08) | Dark Mode | LiveNavigation (EarlyGuide) | Dark | `390×884` | Mobile Portrait | Consecutive Turn | - | `PrimaryNavigationBanner`, `EarlyPreparationBanner` | `INT-25` | PASS | P4 | Export Ready | Required |
| `RDN-30` | 30. 야간 비보호 좌회전 별도 안내 | v1.0 (STEP 08) | Dark Mode | LiveNavigation (EarlyGuide) | Dark | `390×884` | Mobile Portrait | Unprotected Left | - | `PrimaryNavigationBanner`, `EarlyPreparationBanner` | `INT-24` | PASS | P4 | Export Ready | Required |
| `RDN-31` | 31. 야간 GPS 위치 확인 불가 | v1.0 (STEP 08) | Dark Mode | LiveNavigation (GPS Lost) | Dark | `390×884` | Mobile Portrait | - | GPS Lost | `SystemStatusBanner`, `SpeedIndicator` | `INT-29` | PASS | P4 | Export Ready | Required |
| `RDN-32` | 32. 야간 운전자 맞춤 설정 | v1.0 (STEP 08/12) | Dark Mode | DriverPreferences | Dark | `390×1175` | Mobile Portrait | - | - | `DriverPreferencesScreen` | `INT-16~18` | PASS | P4 | Export Ready | Required |
| `RDN-33` | 33. Large Mobile 메인 지도 | v1.0 (STEP 09) | Responsive | MainMap | Light | `430×932` | Large Mobile | - | - | `MapContainer`, `MapControls`, `BottomSheet` | `INT-01~03` | PASS | P4 | Export Ready | Required |
| `RDN-34` | 34. Mobile Landscape 실시간 주행 | v1.0 (STEP 09) | Responsive | LiveNavigation | Light | `844×390` | Mobile Landscape | Normal | - | `PrimaryNavigationBanner`, `SidePanel`, `SpeedIndicator` | `INT-13~15` | PASS | P4 | Export Ready | Required |
| `RDN-35` | 35. Mobile Landscape 야간 실시간 주행 | v1.0 (STEP 09) | Responsive | LiveNavigation | Dark | `844×390` | Mobile Landscape | Normal | - | `PrimaryNavigationBanner`, `SidePanel`, `SpeedIndicator` | `INT-13~15` | PASS | P4 | Export Ready | Required |
| `RDN-36` | 36. Tablet Portrait 메인 지도 | v1.0 (STEP 09) | Responsive | MainMap | Light | `768×1024` | Tablet Portrait | - | - | `MapContainer`, `MapControls`, `BottomSheet` | `INT-01~03` | PASS | P4 | Export Ready | Required |
| `RDN-37` | 37. Tablet Portrait 경로 비교 및 추천 | v1.0 (STEP 09) | Responsive | RouteComparison | Light | `768×1024` | Tablet Portrait | - | - | `RouteComparisonCard`, `BottomSheet` | `INT-07~09` | PASS | P4 | Export Ready | Required |
| `RDN-38` | 38. Tablet Portrait 실시간 주행 | v1.0 (STEP 09) | Responsive | LiveNavigation | Light | `768×1024` | Tablet Portrait | Normal | - | `PrimaryNavigationBanner`, `NavigationStatusBar` | `INT-13~15` | PASS | P4 | Export Ready | Required |
| `RDN-39` | 39. Tablet Landscape 실시간 주행 | v1.0 (STEP 09) | Responsive | LiveNavigation | Light | `1024×768` | Tablet Landscape | Normal | - | `PrimaryNavigationBanner`, `SidePanel`, `MapContainer` | `INT-13~15` | PASS | P4 | Export Ready | Required |
| `RDN-40` | 40. Tablet Landscape 야간 실시간 주행 | v1.0 (STEP 09) | Responsive | LiveNavigation | Dark | `1024×768` | Tablet Landscape | Normal | - | `PrimaryNavigationBanner`, `SidePanel`, `MapContainer` | `INT-13~15` | PASS | P4 | Export Ready | Required |
| `RDN-41` | 41. Desktop 메인 지도 및 장소 검색 | v1.0 (STEP 09) | Responsive | MainMap / PlaceSearch | Light | `1440×900` | Desktop Split | - | - | `SidePanel`, `SearchBar`, `MapContainer` | `INT-01~06` | PASS | P4 | Export Ready | Required |
| `RDN-06V2` | 06. Desktop 경로 비교 및 추천 Split View (Step 09 고도화) | v2.0 (STEP 09/12) | Responsive | RouteComparison | Light | `1440×900` | Desktop Split | - | - | `SidePanel`, `RouteComparisonCard`, `MapContainer` | `INT-07~09` | PASS | P4 | Export Ready | Required |
| `RDN-42` | 42. Desktop 경로 상세 및 운전 난이도 분석 | v1.0 (STEP 09/12) | Responsive | RouteDetail | Light | `1440×900` | Desktop Split | - | - | `SidePanel`, `DrivingDifficultyIndicator`, `ActionMarginIndicator` | `INT-10~12` | PASS | P4 | Export Ready | Required |
| `RDN-43` | 43. Desktop 야간 경로 비교 Split View | v1.0 (STEP 09/12) | Responsive | RouteComparison | Dark | `1440×900` | Desktop Split | - | - | `SidePanel`, `RouteComparisonCard`, `MapContainer` | `INT-07~09` | PASS | P4 | Export Ready | Required |

### 3.2 Archived Design (비교·이력 보존 전용, 구현 제외 — 9개)
아래 9개 초기 화면은 V2로 대체되어 **Production 구현 대상에서 제외**하며, 비교·이력 보존용으로만 유지합니다.
- `03. 경로 비교 및 추천` (`node_95983558816445624`) → `RDN-03V2`로 대체
- `04. 경로 상세 및 운전 난이도 분석` (`node_8095893855518129411`) → `RDN-04V2`로 대체
- `05. 실시간 주행 안내` (`node_11772088204941856022`) → `RDN-05V2`로 대체
- `06. PC 경로 비교 및 분석 Split View` (`node_13648117478131230965`) → `RDN-06V2`로 대체
- `07. 운전자 맞춤 설정` (`node_14328806095966323922`) → `RDN-07V2`로 대체
- `08. 경로 이탈 및 재탐색` (`node_4947510112141690822`) → `RDN-08V2`로 대체
- `09. 정체구간 합류 조기 안내` (`node_3345672828150876356`) → `RDN-09V2`로 대체
- `10. 비보호 좌회전 별도 안내` (`node_10425034716107918445`) → `RDN-10V2`로 대체
- `12. 야간 모드 실시간 주행 안내` (`node_15683473728981823341`) → `RDN-12V2`로 대체

---

## 4. Export Priority (개발 인계 우선순위)

> **주의**: 아래 우선순위는 디자인 기준 권장안이며, **기존 GitHub 저장소 기능 분석 결과에 따라 순서가 조정될 수 있습니다.**

1. **Priority 1 — Core Application**: 메인 지도(`RDN-01`), 장소 검색(`RDN-02`), 경로 비교·추천(`RDN-03V2`), 경로 상세·운전 난이도(`RDN-04V2`), 기본 실시간 주행(`RDN-05V2`), 운전자 맞춤 설정(`RDN-07V2`), 목적지 도착(`RDN-11`)
2. **Priority 2 — Navigation Intelligence**: Action Margin 및 연속 회전(`RDN-13`), 정체구간 합류(`RDN-09V2`), 일반 합류(`RDN-14`), 도로 분기(`RDN-15`), 복잡한 교차로(`RDN-16`), 비보호 좌회전(`RDN-10V2`), 경로 재탐색(`RDN-08V2`)
3. **Priority 3 — System Resilience**: GPS 오류(`RDN-17`), 네트워크 오류(`RDN-18`), 위치 권한 거부(`RDN-19`), 경로 탐색 로딩·실패·검색 결과 없음(`RDN-20~22`), 데이터 미확인(`RDN-23`), 제한속도 미확인(`RDN-24`), 주행 종료 확인(`RDN-25`)
4. **Priority 4 — Theme & Responsive**: 야간 모드(`RDN-12V2`, `RDN-26~32`), Large Mobile(`RDN-33`), 모바일 가로 모드(`RDN-34~35`), 태블릿(`RDN-36~40`), 데스크톱 Split View(`RDN-06V2`, `RDN-41~43`)

---

## 5. Design Token Export (`R.D.N Design System v1.0`)

`tailwind.config.js`와 `@STEP 11 — Design Tokens Reference`에서 검증된 실측 토큰을 개발 인계용 5가지 형식으로 정리합니다. (STEP 12에서 `ReroutingAlertV2`의 `button-icon` 컬러가 `light-on-surface`로 통일되었으며, 신규 토큰 추가/변경 없음)

### 5.1 Markdown Token Table (전체 토큰 유형)
| 유형 | 토큰명 | Light / 공통 값 | Dark 값 | 용도 |
|---|---|---|---|---|
| **Brand Color** | `primary-navy` / `deep-navy` | `#14263D` / `#0B1728` | `#14263D` / `#0B1728` | 브랜드 네이비, Zone A 배너 |
| **Brand Color** | `easy-green` / `easy-green-accessible` | `#16A36A` / `#006D44` | `#16A36A` / `#006D44` | 추천 경로 강조 / 고대비 녹색 CTA |
| **Brand Color** | `route-blue` | `#3478F6` | `#3478F6` | 일반 경로, Focus 링, 현재 위치 콘 |
| **Semantic Surface** | `background` / `surface` / `surface-elevated` | `#F5F7FA` / `#FFFFFF` / `#FFFFFF` | `#0B1728` / `#14263D` / `#1C3048` | 배경, 카드, 상향 패널 |
| **Semantic Text** | `text-primary` / `text-secondary` / `text-muted` | `#172435` / `#64748B` / `#505F76` | `#E2E8F0` / `#A8B5C7` / `#94A3B8` | 본문, 보조, 저채도 라벨 |
| **Semantic Status** | `recommended` / `warning` / `critical` | `#E8F7EF` / `#FFEEDE` / `#FFEDEA` | `#12382F` / `#352B1B` / `#3A2028` | 추천, 주의, 위험/종료 컨테이너 |
| **Border Tokens** | `border` / `outline` / `outline-variant` | `#E2E8F0` / `#CBD5E1` / `#E2E8F0` | `#304258` / `#4E5F79` / `#374860` | 1px 구분선, 입력창 테두리 |
| **Typography** | `nav-distance` / `nav-distance-mobile` / `nav-maneuver` | `52px(56)` / `32px(36)` / `26px(32)` | 동일 | Zone A 거리 및 기동 방향 |
| **Typography** | `display-sm` / `headline-md` / `headline-sm` | `28px` / `22px` / `20px` | 동일 | 속도 표시, 페이지/시트 제목 |
| **Typography** | `title-lg` / `title-md` / `body-lg~sm` / `label-lg~sm` | `18/16px`, `16/14/13px`, `15/12/11px` | 동일 | 카드 제목, 본문, 배지·버튼 |
| **Spacing & Touch** | `gutter-xs~xl`, `page-margin`, `touch-target` | `4, 8, 16, 24, 32px`, `16px`, `48px` | 동일 | 일관된 여백 및 최소 48px 터치 영역 |
| **Radius** | `sm / md / lg / xl / full` | `8px / 12px / 16px / 20px / 9999px` | 동일 | 배지, 버튼, 카드, 바텀시트 |
| **Shadow** | `shadow-sm / md / lg` | Tailwind 기본 계층 (`0 1px 2px` 등) | 동일 (Dark는 border 병행) | 플로팅 컨트롤, 배너, 시트 |
| **Icon Size** | `inline / card / control / maneuver-sm / maneuver-lg` | `14~18px / 20px / 22~24px / 32px / 42px` | 동일 | Material Symbols Outlined 기준 |
| **Responsive** | `mobile / large-mobile / landscape / tablet / desktop` | `390 / 430 / 844 / 768 / 1024 / 1440px` | 동일 | 뷰포트 기준 (Tailwind 커스텀 브레이크포인트는 프로젝트 설정에 맞춰 매핑) |
| **Component** | `duration-state-change / sheet-enter / sheet-exit` | `120ms / 240ms / 180ms` | 동일 | 상태 전환 및 시트 모션 |

### 5.2 JSON Design Tokens
```json
{
  "brand": {
    "primaryNavy": "#14263D",
    "deepNavy": "#0B1728",
    "easyGreen": "#16A36A",
    "easyGreenAccessible": "#006D44",
    "routeBlue": "#3478F6"
  },
  "light": {
    "background": "#F5F7FA",
    "surface": "#FFFFFF",
    "onSurface": "#172435",
    "secondaryText": "#64748B",
    "mutedText": "#505F76",
    "border": "#E2E8F0",
    "lightGreen": "#E8F7EF",
    "onLightGreen": "#005232",
    "warningContainer": "#FFEEDE",
    "onWarningContainer": "#472A00",
    "errorContainer": "#FFEDEA",
    "onErrorContainer": "#690005",
    "mapCanvas": "#EEF2F6"
  },
  "dark": {
    "background": "#0B1728",
    "surface": "#14263D",
    "surfaceElevated": "#1C3048",
    "textPrimary": "#E2E8F0",
    "textSecondary": "#A8B5C7",
    "textMuted": "#94A3B8",
    "border": "#304258",
    "recommendedSurface": "#12382F",
    "secondary": "#62DD9E",
    "warningSurface": "#352B1B",
    "criticalSurface": "#3A2028",
    "mapCanvas": "#0E1B2E"
  },
  "spacing": { "xs": "4px", "sm": "8px", "md": "16px", "lg": "24px", "xl": "32px", "touchTarget": "48px" },
  "radius": { "sm": "8px", "md": "12px", "lg": "16px", "xl": "20px", "full": "9999px" }
}
```

### 5.3 CSS Custom Properties
```css
:root {
  --rdn-bg: #F5F7FA;
  --rdn-surface: #FFFFFF;
  --rdn-surface-elevated: #FFFFFF;
  --rdn-text-primary: #172435;
  --rdn-text-secondary: #64748B;
  --rdn-text-muted: #505F76;
  --rdn-border: #E2E8F0;
  --rdn-primary-navy: #14263D;
  --rdn-easy-green: #16A36A;
  --rdn-easy-green-accessible: #006D44;
  --rdn-route-blue: #3478F6;
  --rdn-warning: #F59E0B;
  --rdn-critical: #DC2626;
  --rdn-touch-target: 48px;
}
.dark {
  --rdn-bg: #0B1728;
  --rdn-surface: #14263D;
  --rdn-surface-elevated: #1C3048;
  --rdn-text-primary: #E2E8F0;
  --rdn-text-secondary: #A8B5C7;
  --rdn-text-muted: #94A3B8;
  --rdn-border: #304258;
  --rdn-recommended-surface: #12382F;
}
```

### 5.4 TypeScript Token Reference & Tailwind Mapping
```ts
export const RDN_TOKENS = {
  touchTargetPx: 48,
  difficultyThresholds: { easyMax: 35, moderateMax: 65 },
  actionMarginTiers: ['UNDER_200M', 'M200_TO_400', 'M400_TO_800', 'OVER_800M'] as const,
} as const;
```
- **Tailwind Theme Mapping**: 워크스페이스 루트 `tailwind.config.js`(`darkMode: 'class'`)에 전체 컬러·스페이싱·타이포·모션 토큰이 정의되어 있습니다. 기존 GitHub 저장소의 Tailwind CSS 버전(v3/v4)을 먼저 확인한 뒤 매핑하세요.

---

## 6. Component Library Handoff (8개 그룹 · 20개 핵심 컴포넌트)

> **주의**: 아래 컴포넌트 명세는 **디자인 인계 명세**이며, 기존 GitHub 저장소를 확인하지 않은 상태에서 해당 이름의 React 컴포넌트가 이미 구현되어 있다고 가정하지 않습니다.

1. **Foundation Components**: 타이포(`font-nav/display/headline/title/body/label`), 버튼(`button-primary/secondary/destructive/icon`), 배지(`badge-success/unverified/warning`), 입력(`searchbar`). 최소 `48px` 터치 영역 및 `word-break: keep-all` 준수.
2. **Map Components**:
   - `MapContainer`: 전체 뷰포트 지도 컨테이너(`#tmap-container`). 실제 TMAP SDK 마운트 대상이며 React UI 오버레이와 분리.
   - `MapControls`: 48×48px 원형 플로팅 버튼(`my_location`, 확대/축소, 음소거). Light는 `text-light-on-surface`, Dark는 `text-dark-text-primary`.
   - `BottomSheet`: 모바일/태블릿 세로 하단 시트(`rounded-t-xl`, `240ms` enter / `180ms` exit).
   - `SidePanel`: 가로 모드(`844px+`) 및 데스크톱(`1440px`) 좌측 고정 패널(`360~420px`).
3. **Location Search Components**: `SearchBar` (출발지/목적지 입력, 현재 위치 칩, 지우기/스왑 버튼, Empty State 연동).
4. **Route Intelligence Components**:
   - `RouteComparisonCard`: 3경로(추천/일반/최소시간) 비교 카드. 입력: 소요시간, 거리, 난이도 점수·등급, 확보율, 신뢰도, Tradeoff 요약.
   - `DrivingDifficultyIndicator`: 0~100점 및 3단계 등급 배지(`35미만 쉬움` / `35~64 보통` / `65이상 어려움`).
   - `DifficultyBreakdown`: 6개 세부 항목(회전 부담, 연속 회전, 복잡 교차로, 비보호 좌회전, 합류·분기, Action Margin) 막대/점수 표시.
5. **Driving Intelligence Components**:
   - `ActionMarginIndicator`: 4단계 거리 여유(`200m 미만`, `200~400m`, `400~800m`, `800m 이상`) 시각화 (`min-w-0` 필수).
   - `ActionMarginNotice`: Action Margin이 실제 안전거리·차선 변경 가능 여부가 아님을 알리는 고정 면책 문구.
   - `DataVerificationBadge`: `확인됨` / `일부 확인됨` / `미확인` / `갱신 필요` 상태 배지 (`0건`과 `미확인` 엄격 분리).
6. **Navigation Intelligence Components**:
   - `PrimaryNavigationBanner` (Zone A): 최상단 고정 내비 배너(`bg-primary-navy`, 거리 `32~52px`, 기동 방향 `26px`).
   - `ManeuverIcon`: 기동 방향 아이콘(`42px`, Easy Green 또는 고대비 흰색).
   - `NextManeuverPreview`: 다음 회전 연속 안내 보조 바(해당 시에만 노출).
   - `EarlyPreparationBanner` (Zone B): 정체 합류, 일반 합류, 도로 분기, 복잡 교차로, 비보호 좌회전, 연속 회전 발생 시에만 조건부 노출.
   - `SpeedIndicator` & `SpeedLimitIndicator`: 현재 속도(`-- km/h` 폴백, `0km/h` 금지) 및 제한속도(`제한속도 미확인` 구분).
   - `NavigationStatusBar` (Zone E): 도착 예정시간, 남은 시간·거리, 난이도 요약, 주행 종료 버튼.
7. **Driver Preference Components**:
   - `DriverPreferencesScreen`: 운전 성향 프리셋, 경로 선호(미지원 항목 `준비 중` 유지), 부담 주행 요소, Action Margin, 조기 안내, 음성 안내, 화면 모드(Light/Dark/System) 설정. 주행 중 테마 전환 시 주행 상태 유지.
8. **System State Components**:
   - `SystemStatusBanner`: GPS 미약, 네트워크 끊김, 위치 권한 거부, 탐색 실패, 데이터 미확인 등 상태별 배너 및 복구 CTA.
   - `ConfirmationDialog`: 주행 종료 확인 모달(`계속 주행` 우선 배치, `주행 종료`는 destructive 스타일).

---

## 7. Stitch Design Code Export & Design Asset Inventory

### 7.1 실제 Export 지원 형식 vs 미지원 형식
| 구분 | 지원 여부 | 절차 / 비고 |
|---|---|---|
| **ZIP (HTML/CSS/JS 전체 패키지)** | **지원 (수동 실행)** | Stitch 캔버스 툴바 **Export (`Cmd/Ctrl+Shift+E`) → ZIP** |
| **View Code (화면별 HTML/CSS)** | **지원 (수동 실행)** | 화면 선택 후 **View Code (`Shift+C`)** |
| **Download (단일 화면 HTML)** | **지원 (수동 실행)** | 화면 선택 후 **Download (`Shift+D`)** |
| **Figma / Google AI Studio Export** | **지원 (수동 실행)** | 캔버스 툴바 **Export (`Cmd/Ctrl+Shift+E`)** |
| **텍스트 기반 명세 (Tokens/Manifest)** | **지원 (본 문서 포함)** | STEP 10~13 문서 내 복사 가능 |
| **직접 GitHub Push / React 자동 변환** | **미지원** | 개발자가 기존 저장소 구조에 맞춰 점진 반영 |
| **화면 일괄 PNG/SVG Export** | **미지원** | 필요 시 브라우저 캡처 등 별도 수단 사용 |

> **중요**: 현재 시점에서는 Export 파일을 아직 다운로드하지 않았으므로 **Export Ready** 상태입니다. 또한 Stitch HTML/CSS/JS는 **시각적 구현 참고용 코드**이며, 기존 프로덕션 웹앱의 소스 코드를 대체하는 코드로 취급해서는 안 됩니다.

### 7.2 Design Asset Inventory
- **실제 Export/참조 가능한 자산**:
  - `R.D.N Logo` / `R.D.N Wordmark`: 헤더·배지 내 텍스트 워드마크(`R.D.N` + `rookie Driver Navigation`) 및 인디케이터 도트.
  - `Maneuver Icons` (Left Turn `turn_left`, Right Turn `turn_right`, U-turn `u_turn_left`, Merge `merge`, Branch `call_split`, Unprotected Left Turn `warning`+`turn_left`): Google Material Symbols Outlined 기반.
  - `Status Icons` / `System State Icons`: `verified`, `check_circle`, `help`, `update`, `gps_off`, `wifi_off`, `location_off`, `error` (Material Symbols Outlined).
  - `Vehicle Position Marker` / `Departure` / `Destination Marker`: 각 화면 내 인라인 `<svg>` 마커 디자인 참조(실제 TMAP 구현 시 TMAP Marker API 옵션으로 변환).
- **실제 서비스 자산으로 분류 금지**: 지도 화면 내 정적 `<svg>` 배경 타일, 예시 도로선(테헤란로/강남대로 등), CSS로 그린 도로는 디자인 시안용 예시이며 **실제 서비스 지도 자산이 아닙니다.**

---

## 8. UI Layer Protection, Data Binding & TMAP Integration Boundary

### 8.1 기존 로직 보호 및 점진적 개선 원칙
- **기존 보호 대상(22개 영역)**: TMAP JavaScript SDK 연동, 장소 검색 API, 출발지/목적지 처리, 경로 탐색 API, 경로 후보 생성/선택, 초보운전자 추천 경로 산정, 운전 난이도 산정 알고리즘, Action Margin 분석 로직, 데이터 확보율, 분석 신뢰도, 데이터 검증 로직, GPS 위치 처리, 실시간 주행 상태 관리, 경로 이탈 판단, 경로 재탐색, 음성 안내, 사용자 설정, 주간/야간 상태 관리, PWA 설정, API Key/환경변수, GitHub 저장소 구조, Vercel 배포 환경.
- **필수 선행 작업**: 실제 GitHub 저장소를 먼저 분석해 위 항목들을 **[구현됨 / 일부 구현됨 / 미구현 / 확인 필요]**로 분류한 뒤, 기존 로직과 데이터 흐름을 유지한 채 **Presentation Layer(UI/UX)만 점진적으로 개선**해야 합니다. Stitch 코드를 무조건 덮어쓰지 마세요.

### 8.2 Data Binding & Fixture Separation
- **디자인용 예시 데이터(Fixture) 14종**: 경로 예상 소요시간, 경로 거리, 운전 난이도 점수, 난이도 등급, 데이터 확보율, 분석 신뢰도, 좌/우회전 횟수, Action Margin, 교통정보, 현재 주행속도, 제한속도, 도착 예정시간, 사고다발지역, 기상정보.
- **금지 사항**: 위 Fixture 값을 실제 Production 고정값이나 API 실패 시 임시 폴백 데이터로 사용하지 마세요.
- **상태 구분 의무**: `미확인`, `일부 확인됨`, `갱신 필요`, `조회 실패`, `검증된 0건`을 반드시 구분하고, **운전 난이도 ≠ 사고 위험도**, **Action Margin ≠ 실제 안전거리/차선 변경 가능 여부**를 유지하세요.

### 8.3 TMAP Integration Boundary
- 기존 TMAP JavaScript SDK 연동을 우선 유지하며, 지도 SDK 교체나 신규 지도 서비스 추가를 금지합니다.
- **개발 검증 대상(12개)**: 기존 지도 렌더링 구조, 출발지/목적지 마커, 경로 Polyline, 선택 경로 강조, 차량 위치 마커, 지도 중심/확대 상태, 지도 자동 추적, 지도 방향 변경, 지도 크기 변경, 야간 지도 지원 여부, 지도 Overlay UI, 지도와 React UI의 분리.

---

## 9. Developer Verification Requirements & Recommended Implementation Order

### 9.1 Developer Verification Requirements (23개 항목 — `DEVELOPMENT VERIFICATION REQUIRED`)
실제 기존 GitHub 저장소 분석, Next.js/React 버전 확인, Tailwind CSS 버전 확인, 실제 API 응답 구조 확인, TMAP 실지도 연동, 경로 추천 알고리즘 확인, 운전 난이도 산정 공식 확인, Action Margin 분석 로직 확인, 특화 주행 안내 발생 조건 확인, 비보호 좌회전 데이터 확인, 제한속도 데이터 확인, 실시간 교통정보 확인, GPS 및 위치 권한 처리, 경로 이탈 및 재탐색, 네트워크 오류 처리, 실제 TTS 음성 안내, 사용자 설정 반영, 주간·야간 상태 유지, 화면 회전 시 주행 상태 유지, 모바일 브라우저 대응, PWA 환경 대응, Vercel 배포 환경, 실제 주행 가독성.

### 9.2 Recommended Implementation Order (권장 작업 순서 초안)
> **주의**: 기존 소스 코드 분석 전까지는 확정 계획이 아닌 **권장안**이며, 기존에 없는 신규 기능·알고리즘을 자동 추가하지 않습니다.
- **Phase 0**: Existing Repository Audit (기존 저장소 구조·기능·SDK 분석)
- **Phase 1**: Baseline Build & Regression Test (현재 프로덕션 빌드/동작 기준선 확보)
- **Phase 2**: Design Tokens & Shared UI Components (`tailwind.config.js` 및 공용 UI 컴포넌트 적용)
- **Phase 3**: Main Map & Location Search (`RDN-01`, `RDN-02`)
- **Phase 4**: Route Comparison & Driving Briefing (`RDN-03V2`, `RDN-04V2`)
- **Phase 5**: Navigation UI (`RDN-05V2`, `RDN-11`)
- **Phase 6**: Action Margin & Special Guidance (`RDN-08V2~10V2`, `RDN-13~16`)
- **Phase 7**: Driver Preferences (`RDN-07V2`)
- **Phase 8**: System States & Error Recovery (`RDN-17~25`)
- **Phase 9**: Light/Dark Theme (`RDN-12V2`, `RDN-26~32`)
- **Phase 10**: Responsive Layout (`RDN-06V2`, `RDN-33~43`)
- **Phase 11**: Integration & Regression Testing
- **Phase 12**: Vercel Preview Deployment
- **Phase 13**: Final Production Verification (실기기·실차 검증)

---

## 10. Final Export Checklist

| 인계 자료 항목 | 현재 상태 | 비고 |
|---|---|---|
| 최종 승인 Production Design (43개 화면) | **Export Ready** | 캔버스 `Export (ZIP)` 또는 `Download`로 추출 가능 |
| 승인 화면 미리보기 이미지 | **Not Available (일괄 Export 미지원)** | 개별 화면 캡처 필요 시 브라우저 확인 사용 |
| Export 가능한 HTML / CSS / JavaScript | **Export Ready** | 캔버스 `View Code` / `Export (ZIP)` 지원 |
| 실제 사용 가능한 SVG 및 디자인 자산 | **Text Reference Available** | Material Symbols + 인라인 SVG 마커 참조 |
| `@STEP 10 — User Flow, Interaction & State Spec` | **Export Ready / Text Reference Available** | 캔버스 문서 노드(`node_3246384198116700302`) |
| `@STEP 11 — Master Design System & Component Spec` | **Export Ready / Text Reference Available** | 캔버스 문서 노드(`node_3241164754588043567`) |
| `@STEP 11 — Design Tokens Reference` | **Export Ready / Text Reference Available** | 캔버스 문서 노드(`node_13713976771967237041`) |
| `@STEP 11 — Component Library Reference` | **Export Ready / Text Reference Available** | 캔버스 문서 노드(`node_838348728541058672`) |
| `@STEP 12 — Final Design QA Report` | **Export Ready / Text Reference Available** | 캔버스 문서 노드(`node_10374285734126340313`) |
| `@STEP 12 — Production Design Freeze & Screen Inventory` | **Export Ready / Text Reference Available** | 캔버스 문서 노드(`node_15656147093320629308`) |
| `@STEP 12 — Development Verification & Handoff Checklist` | **Export Ready / Text Reference Available** | 캔버스 문서 노드(`node_11922480973749412443`) |
| `@STEP 13 — Final Developer Handoff & Export Manifest` | **Export Ready / Text Reference Available** | 캔버스 문서 노드(`node_17728829304490010737`) |
| Stitch 프로젝트 타이틀 확인/수정 | **Manual Export Required / Manual Action** | 웹 UI 상단 제목 확인 후 수동 변경 |
| 기존 GitHub 저장소·TMAP·API·실차 검증 | **Development Verification Required** | 개발 단계 Phase 0~13에서 검증 |
