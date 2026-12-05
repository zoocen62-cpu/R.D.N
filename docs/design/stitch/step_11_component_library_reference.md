# R.D.N — STEP 11: Component Library Reference & Screen Mapping

> **논리적 컴포넌트 명세 안내**: 아래 컴포넌트명(`Group A~H`)은 개발 인계용 논리적 명칭입니다. 실제 GitHub 저장소의 React 컴포넌트 구현 여부는 **구현 확인 필요** 상태로 구분합니다.

---

## 1. Component Library (Group A ~ H)

### Group A — Foundation Components
- **Button** (`button-primary`, `button-primary-green`, `button-secondary`, `button-destructive`, `button-with-icon`): `min-h-touch-target (48px)`, `rounded-md (12px)`, `label-lg`. States: Default, Hover, Focus, Pressed, Disabled (`opacity-40`).
- **IconButton** (`button-icon`, `button-icon-ghost`): `48×48px`, `rounded-full`. 지도 컨트롤·뒤로가기·설정 진입.
- **Card** (`card-elevated`, `card-interactive-2`): `rounded-lg (16px)`, `p-gutter-md (16px)`, 1px border (선택 시 `border-2`).
- **StatusBadge** (`badge-success`, `badge-numeric`, `badge-warning`, `badge-error`, `badge-unverified`, `badge-dot`): 아이콘 + 한국어 라벨 필수 (`rounded-full`).
- **InputField / SearchField** (`searchbar-standard`): `min-h-touch-target (48px)`, `rounded-md (12px)`, `focus-within:ring-1`.
- **RadioButton / Checkbox / Toggle / SegmentedControl / Divider / Dialog / BottomSheet / ToastMessage / SkeletonLoading**: `07. 운전자 맞춤 설정 (Step 05)`, `20. 경로 탐색 중`, `25. 주행 종료 확인` 기반 표준화.

### Group B — Map Components
- `MapContainer` (`#tmap-container`), `MapControls` (`+`/`-`/`my_location`), `CurrentLocationMarker`, `VehiclePositionMarker`, `DepartureMarker`, `DestinationMarker`, `RoutePolyline` (추천 초록·일반 파랑·최소시간 회색 점선), `RouteSelectionOverlay`, `MapStatusOverlay`.
- **Implementation Dependencies**: TMAP JavaScript SDK 연동 필수 (정적 SVG는 디자인 목업 전용).

### Group C — Search Components
- `LocationSearchField`, `DepartureDestinationInput`, `SwapLocationsButton`, `CurrentLocationAction`, `SearchResultItem`, `RecentSearchItem`, `SearchResultList`, `LocationPermissionPanel` (`19. 위치 권한 거부`).

### Group D — Route Intelligence Components
- **RouteComparisonCard** (`COMP-ROUTE-CARD-01`)
  - **Source Screen**: `03. 경로 비교 (Step 03)`, `06. Desktop Split View (Step 09)`, `27`, `37`, `43`
  - **Required Data (개념적)**: `routeId`, `routeType`, `durationMin`, `distanceKm`, `difficultyScore`, `difficultyGrade`, `dataCoveragePct`, `verificationStatus`
  - **Optional Data**: `tradeoffText`, `reasons[]`, `confidenceLevel`
  - **UI Variants**: `recommended` (`easy-green`), `standard` (`route-blue`), `fastest` (`neutral/warning`)
  - **Component States**: Default, Hover, Focus, Selected (`border-2`), Unselected, Unavailable
  - **Data Verification Rules**: 선택 카드·지도 Polyline·상세·주행 시작 대상 일치; 디자인 Fixture(`32분/18.4km/24점`) 하드코딩 금지
- `RouteSelectionIndicator`, `RouteRecommendationReason`, `RouteTradeoffSummary`, `RouteDuration`, `RouteDistance`, `RouteDifficultyBadge`, `RouteActionBar`.

### Group E — Driving Intelligence Components
- **DrivingDifficultyIndicator** (`0~100점`, `<35 쉬움`, `35~64 보통`, `>=65 어려움`): 상대적 운전 부담 지표, 데이터 부족 시 `0점` 표시 금지.
- **ActionMarginIndicator** (출발 전 `04. 경로 상세` 4단계: `<200m`, `200~400m`, `400~800m`, `>=800m`).
- `DifficultyBreakdown`, `ManeuverSummary`, `RouteSegmentSummary`, `AnalysisConfidenceIndicator`, `DataCoverageIndicator`, `ReferenceInformationCard`.

### Group F — Navigation Intelligence Components
- **PrimaryNavigationBanner** (Zone A), `ManeuverIcon`, `ManeuverDistance`, `ManeuverInstruction`, `NextManeuverPreview`.
- **EarlyPreparationBanner** (Zone B): `ActionMarginNotice`, `ConsecutiveTurnNotice`, `MergeGuidanceNotice`, `CongestedMergeNotice`, `BranchGuidanceNotice`, `ComplexIntersectionNotice`, `UnprotectedLeftTurnNotice`.
- `SpeedIndicator`, `SpeedLimitIndicator`, `NavigationStatusBar` (Zone E), `VoiceGuidanceToggle`, `EndNavigationButton`.

### Group G — Driver Preference Components (`07. 운전자 맞춤 설정 Step 05`)
- `SettingsSection`, `DrivingProfileSelector` (적용 가능), `PreferenceCard`, `RoutePreferenceControl` (`균형`/`소요시간 우선`은 준비 중 표시), `DrivingBurdenOption` (데이터 확보 시 적용 구분), `ActionMarginPreference` (적용 가능), `GuidancePreferenceToggle`, `AppearanceModeSelector`, `SettingsSaveButton`, `ResetSettingsDialog`.

### Group H — System State Components (`17~25`, `08`)
- `SystemStatusBanner`, `GPSStatusBanner`, `NetworkStatusBanner`, `RouteRecalculationBanner` (State A~D), `DataVerificationBadge`, `AnalysisUnavailableCard`, `LoadingState`, `EmptyState`, `ErrorState`, `RetryAction`, `ConfirmationDialog`, `SpeedUnavailableIndicator` (`—` 표기, `0km/h`·`제한속도 없음` 금지).

---

## 2. Component State Matrix

| Component | Default | Hover | Focus | Selected | Disabled | Loading | Warning | Error | Unavailable |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `Button` | ✓ | ✓ | ✓ | — | ✓ | — | — | ✓(destructive) | — |
| `RouteComparisonCard` | ✓ | ✓ | ✓ | ✓ | — | ✓(Skeleton) | ✓(일부확인) | — | ✓ |
| `DrivingDifficultyIndicator` | ✓ | — | — | — | — | — | ✓ | ✓ | ✓(`미확인`) |
| `EarlyPreparationBanner` | ✓ | — | — | — | — | — | ✓ | ✓ | — |
| `SpeedIndicator / Limit` | ✓ | — | — | — | — | — | — | — | ✓(`—`) |
| `PreferenceCard / Option` | ✓ | ✓ | ✓ | ✓ | ✓(`준비 중`) | — | — | — | — |

---

## 3. Screen-to-Component Mapping (최신 Production Candidate 기준)

| Screen ID & Name | Latest Version | Logical Screen | Shared Components | Theme / Responsive Variants | Related STEP 10 IDs |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `01. 메인 지도` | 최신 | `MainMapScreen` | `MapContainer`, `MapControls`, `SearchField`, `RecentSearchItem`, `Button` | `26`, `33`, `36`, `41` | `INT-MAP-001`, `INT-MAP-002` |
| `02. 장소 검색` | 최신 | `LocationSearchScreen` | `DepartureDestinationInput`, `SwapLocationsButton`, `SearchResultList` | `41` | `INT-SEARCH-001` |
| `03. 경로 비교 및 추천` | Step 03 | `RouteComparisonScreen` | `RouteComparisonCard`, `RouteTradeoffSummary`, `RouteActionBar`, `MapContainer` | `27`, `37`, `06(V2)`, `43` | `INT-ROUTE-001`, `INT-ROUTE-002` |
| `04. 경로 상세 분석` | Step 03 | `RouteDetailScreen` | `DrivingDifficultyIndicator`, `ActionMarginIndicator`, `DifficultyBreakdown` | `28`, `42` | `INT-ROUTE-002`, `INT-NAV-001` |
| `05. 실시간 주행` | Step 04 | `NavigationScreen` | `PrimaryNavigationBanner`, `MapContainer`, `SpeedIndicator`, `NavigationStatusBar` | `12(V2)`, `34`, `35`, `38~40` | `INT-NAV-001`, `INT-NAV-002` |
| `07. 운전자 맞춤 설정` | Step 05 | `DriverPreferencesScreen` | `DrivingProfileSelector`, `ActionMarginPreference`, `ResetSettingsDialog` | `32` | `INT-PREF-001` |
| `08~10, 13~16` | Step 04/07 | `NavigationScreen` (Variants) | `Zone A~E` + `EarlyPreparationBanner` / `RouteRecalculationBanner` | `29`, `30` | Deliverable D |
| `11. 목적지 도착` | 최신 | `ArrivalScreen` | `MapContainer`, `StatusBadge`, `Button` | — | Deliverable A |
| `17~25` | Step 06/07 | `SystemState` (Shared) | `GPSStatusBanner`, `NetworkStatusBanner`, `LoadingState`, `EmptyState`, `ErrorState`, `ConfirmationDialog` | `31` | Deliverable E |

---

## 4. React Component Architecture (개발 인계용 논리 구조)

```text
src/
├── tokens/            # Semantic Light/Dark CSS variables & TS constants
├── components/
│   ├── foundation/    # Button, IconButton, Card, StatusBadge, Dialog, BottomSheet
│   ├── map/           # MapContainer (TMAP SDK Wrapper), MapControls, Markers
│   ├── search/        # LocationSearchField, DepartureDestinationInput, ResultList
│   ├── route/         # RouteComparisonCard, DifficultyIndicator, ActionMarginIndicator
│   ├── navigation/    # PrimaryNavigationBanner, EarlyPreparationBanner, Speed, StatusBar
│   └── system/        # GPSStatusBanner, NetworkStatusBanner, RouteRecalculationBanner
└── screens/           # MainMap, LocationSearch, RouteComparison, RouteDetail, Navigation, Preferences, Arrival
```
*(주의: 위 폴더 구조는 개발 인계용 제안이며, 실제 GitHub 저장소의 기존 코드 구조를 먼저 분석한 뒤 점진적으로 통합해야 합니다.)*
