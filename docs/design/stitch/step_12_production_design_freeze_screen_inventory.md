# STEP 12 — R.D.N Production Design Freeze & Screen Inventory

> **서비스명**: R.D.N (`rookie Driver Navigation`)  
> **슬로건**: 초보운전자를 위한, 초보운전자에 의한 내비게이션 · *빠른 길보다, 운전하기 편한 길.* (*Drive Easy, Arrive Confidently.*)  
> **동결 버전**: `R.D.N Design System v1.0` · `R.D.N Production Design v1.0`  
> **총 캔버스 화면 수**: 52개 (`Approved Production Design` 43개 + `Archived Design` 9개)  
> **총 문서/시스템 노드**: 8개 (`Design System` 1개 + `STEP 10~12` 문서 7개)

---

## 1. Design Freeze 선언 및 범위

### 1.1 R.D.N Design System v1.0 (동결 완료)
- **마스터 토큰 및 가이드라인**: `DESIGN.md` (`R.D.N — Design System`, `node_11551058293393022621`)
- **Tailwind 설정 파일**: `tailwind.config.js` (Light/Dark 컬러 토큰, 타이포 스케일, 스페이싱, `touch-target: 48px`, `duration-state-change`)
- **컴포넌트 스티커 시트**: `components/badge.html`, `components/button.html`, `components/card.html`, `components/searchbar.html`, `components/typography.html`
- **설계 명세 문서**:
  - `STEP 10 — User Flow, Interaction & State Spec` (`node_3246384198116700302`)
  - `STEP 11 — Master Design System & Component Spec` (`node_3241164754588043567`)
  - `STEP 11 — Design Tokens Reference` (`node_13713976771967237041`)
  - `STEP 11 — Component Library Reference` (`node_838348728541058672`)

### 1.2 R.D.N Production Design v1.0 (조건부 동결 — 디자인 QA 완료)
- **정적 디자인 QA 완료**: 43개 Production Candidate 화면 대상 코드/토큰/한글 줄바꿈(`word-break: keep-all`)/대비/오버플로우/브랜드 정합성 검수 및 경미 결함 수정 완료.
- **개발 검증 필요(Conditional) 사유**: TMAP 실지도 렌더링, 실시간 경로/난이도 API, GPS/네트워크/위치권한 실기기 동작, TTS 음성 엔진, 실차 주행 시인성은 정적 HTML 단계에서 검증 불가하므로 `@STEP 12 — Development Verification & Handoff Checklist`를 통해 개발 단계에서 최종 확인합니다.

---

## 2. 전체 화면 인벤토리 (52개 화면 전수 분류)

### 2.1 Approved Production Design — Light Mobile 핵심 플로우 (11개)
| 번호 | 화면명 | 파일 경로 | Canvas Node ID | 프로토타입 연결 | 비고 |
|---|---|---|---|---|---|
| 01 | 메인 지도 화면 | `screens/main-map/MainMap.html` | `node_5395149410359876209` | Interactive | 출발점 / 검색·설정 진입 |
| 02 | 장소 검색 및 출발지·목적지 설정 | `screens/place-search/PlaceSearch.html` | `node_11643959056811078748` | Interactive | 출발·도착 스왑, 경로 비교 진입 |
| 03 V2 | 경로 비교 및 추천 (Step 03 고도화) | `screens/route-comparison-v2/RouteComparisonV2.html` | `node_14527123205147220409` | Interactive | 3경로 비교, Tradeoff 배너 |
| 04 V2 | 경로 상세 및 운전 난이도 분석 (Step 03 고도화) | `screens/route-detail-v2/RouteDetailV2.html` | `node_386665942003927842` | Interactive | 6개 세부 난이도, Action Margin 4단계 |
| 05 V2 | 실시간 주행 안내 (Step 04 고도화) | `screens/live-navigation-v2/LiveNavigationV2.html` | `node_17967268146112105453` | Interactive | Zone A~E 고정, 음소거/종료 연동 |
| 07 V2 | 운전자 맞춤 설정 (Step 05 고도화) | `screens/driver-preferences-v2/DriverPreferencesV2.html` | `node_10423584863261509624` | Interactive | 프리셋, Action Margin, 테마 전환 |
| 08 V2 | 경로 이탈 및 재탐색 (Step 07 고도화) | `screens/rerouting-alert-v2/ReroutingAlertV2.html` | `node_16191917231680068508` | Static/State | States A~D 탭 전환 포함 |
| 09 V2 | 정체구간 합류 조기 안내 (Step 04 고도화) | `screens/congestion-merge-guide-v2/CongestionMergeGuideV2.html` | `node_15193942951810228727` | Static/State | Zone B 조건부 조기 안내 |
| 10 V2 | 비보호 좌회전 별도 안내 (Step 04 고도화) | `screens/unprotected-left-turn-v2/UnprotectedLeftTurnV2.html` | `node_14070534604916251832` | Static/State | 일반 좌회전과 분리된 주의 배너 |
| 11 | 목적지 도착 | `screens/destination-arrival/DestinationArrival.html` | `node_9281497461646072883` | Interactive | 주행 요약 및 01 복귀 |
| 25 | 주행 종료 확인 | `screens/end-navigation-confirm/EndNavigationConfirm.html` | `node_12203916524043354309` | Interactive | 계속 주행 우선 / 종료 확인 |

### 2.2 Approved Production Design — Light Mobile 특화 주행 안내 (4개)
| 번호 | 화면명 | 파일 경로 | Canvas Node ID | 비고 |
|---|---|---|---|---|
| 13 | 연속 회전 및 Action Margin 조기 안내 | `screens/consecutive-turn-action-margin/ConsecutiveTurnActionMargin.html` | `node_18079395935826585171` | Action Margin 부족/적정 구분 |
| 14 | 일반 합류 사전 안내 | `screens/general-merge-guide/GeneralMergeGuide.html` | `node_11598736279287921818` | 비정체 합류 조기 안내 |
| 15 | 도로 분기 사전 안내 | `screens/road-branch-guide/RoadBranchGuide.html` | `node_14519244280016575728` | 갈림길·IC/JC 분기 안내 |
| 16 | 복잡한 교차로 사전 안내 | `screens/complex-intersection-guide/ComplexIntersectionGuide.html` | `node_17047941333660185317` | 5지 이상·회전교차로 안내 |

### 2.3 Approved Production Design — 시스템 상태 및 예외 처리 (8개)
| 번호 | 화면명 | 파일 경로 | Canvas Node ID | 프로토타입 연결 | 비고 |
|---|---|---|---|---|---|
| 17 | GPS 신호 미약 및 위치 확인 불가 | `screens/gps-signal-lost/GpsSignalLost.html` | `node_13970302745206543607` | State | `-- km/h`, 추정치 미표시 |
| 18 | 네트워크 연결 끊김 | `screens/network-disconnected/NetworkDisconnected.html` | `node_17227324863186791462` | State | 오프라인 안내 및 재시도 |
| 19 | 위치 권한 거부 | `screens/location-permission-denied/LocationPermissionDenied.html` | `node_17099843108179711773` | Interactive | 권한 설정 가이드 및 재확인 |
| 20 | 경로 탐색 및 분석 진행 중 | `screens/route-loading/RouteLoading.html` | `node_17992525251835692093` | Interactive | 로딩 스켈레톤 및 취소 |
| 21 | 경로 탐색 실패 및 결과 없음 | `screens/route-search-failed/RouteSearchFailed.html` | `node_16730511021714982108` | Interactive | 재탐색·목적지 수정 복구 |
| 22 | 장소 검색 결과 없음 | `screens/place-search-empty/PlaceSearchEmpty.html` | `node_12638531789096601368` | State | Empty State 및 재검색 유도 |
| 23 | 데이터 미확인 및 분석 제한 | `screens/data-unverified-analysis/DataUnverifiedAnalysis.html` | `node_14885463673771916973` | State | `미확인` 배지, `0건` 혼동 방지 |
| 24 | 제한속도 및 현재 속도 미확인 | `screens/speed-unavailable/SpeedUnavailable.html` | `node_16601706253213497875` | State | 4개 상태 탭, `0km/h` 미표시 |

### 2.4 Approved Production Design — 야간 모드(Dark Mode) 통합 (8개)
| 번호 | 화면명 | 파일 경로 | Canvas Node ID | 비고 |
|---|---|---|---|---|
| 12 V2 | 야간 모드 실시간 주행 안내 (Step 08 고도화) | `screens/night-mode-navigation-v2/NightModeNavigationV2.html` | `node_4222278957214090475` | Deep Navy 저눈부심 주행 |
| 26 | 야간 메인 지도 | `screens/night-main-map/NightMainMap.html` | `node_14898908065140422861` | 야간 탐색 홈 |
| 27 | 야간 경로 비교 및 추천 | `screens/night-route-comparison/NightRouteComparison.html` | `node_7135445474975986234` | 3경로 야간 대비 최적화 |
| 28 | 야간 경로 상세 및 운전 난이도 분석 | `screens/night-route-detail/NightRouteDetail.html` | `node_5497033008092428167` | 야간 브리핑 및 면책 문구 |
| 29 | 야간 연속 회전 및 Action Margin | `screens/night-consecutive-turn/NightConsecutiveTurn.html` | `node_16627064409858868847` | 야간 조기 준비 배너 |
| 30 | 야간 비보호 좌회전 별도 안내 | `screens/night-unprotected-left-turn/NightUnprotectedLeftTurn.html` | `node_12995687098705802508` | 야간 비보호 주의 안내 |
| 31 | 야간 GPS 위치 확인 불가 | `screens/night-gps-signal-lost/NightGpsSignalLost.html` | `node_10764022332111869232` | 야간 예외 상태 |
| 32 | 야간 운전자 맞춤 설정 | `screens/night-driver-preferences/NightDriverPreferences.html` | `node_3854532645083227703` | 야간 설정 및 주행 유지 안내 |

### 2.5 Approved Production Design — 반응형 (Large Mobile / Landscape / Tablet / Desktop) (12개)
| 번호 | 화면명 | 파일 경로 | Canvas Node ID | 뷰포트 | 비고 |
|---|---|---|---|---|---|
| 06 V2 | Desktop 경로 비교 및 추천 Split View (Step 09 고도화) | `screens/desktop-split-view-v2/DesktopSplitViewV2.html` | `node_15688996194613445460` | `1440×900` | 데스크톱 Split View |
| 33 | Large Mobile 메인 지도 | `screens/large-mobile-main-map/LargeMobileMainMap.html` | `node_1551979703811897179` | `430×932` | 대화면 스마트폰 |
| 34 | Mobile Landscape 실시간 주행 | `screens/mobile-landscape-navigation/MobileLandscapeNavigation.html` | `node_14115513758090364142` | `844×390` | 가로 거치대 주간 |
| 35 | Mobile Landscape 야간 실시간 주행 | `screens/mobile-landscape-night-navigation/MobileLandscapeNightNavigation.html` | `node_1762529149341027685` | `844×390` | 가로 거치대 야간 |
| 36 | Tablet Portrait 메인 지도 | `screens/tablet-portrait-main-map/TabletPortraitMainMap.html` | `node_5504588889869232989` | `768×1024` | 태블릿 세로 |
| 37 | Tablet Portrait 경로 비교 및 추천 | `screens/tablet-portrait-route-comparison/TabletPortraitRouteComparison.html` | `node_7472831879470635403` | `768×1024` | 태블릿 세로 비교 |
| 38 | Tablet Portrait 실시간 주행 | `screens/tablet-portrait-navigation/TabletPortraitNavigation.html` | `node_15694591946975018802` | `768×1024` | 태블릿 세로 주행 |
| 39 | Tablet Landscape 실시간 주행 | `screens/tablet-landscape-navigation/TabletLandscapeNavigation.html` | `node_7661512671644953245` | `1024×768` | 태블릿 가로 주간 |
| 40 | Tablet Landscape 야간 실시간 주행 | `screens/tablet-landscape-night-navigation/TabletLandscapeNightNavigation.html` | `node_15213007921294955577` | `1024×768` | 태블릿 가로 야간 |
| 41 | Desktop 메인 지도 및 장소 검색 | `screens/desktop-main-map/DesktopMainMap.html` | `node_9785579016315388168` | `1440×900` | 데스크톱 탐색 |
| 42 | Desktop 경로 상세 및 운전 난이도 분석 | `screens/desktop-route-detail/DesktopRouteDetail.html` | `node_10286976992972107461` | `1440×900` | 데스크톱 상세 브리핑 |
| 43 | Desktop 야간 경로 비교 Split View | `screens/desktop-night-route-comparison/DesktopNightRouteComparison.html` | `node_4102795481958505175` | `1440×900` | 데스크톱 야간 비교 |

### 2.6 Archived Design (비교·이력 보존용, 개발 반영 제외) (9개)
아래 9개 초기 화면은 STEP 03~09 고도화 버전(`V2`)으로 대체되었으며, 비교 및 히스토리 보존을 위해 캔버스에 원본 그대로 유지합니다.
1. `03. 경로 비교 및 추천` (`screens/route-comparison/RouteComparison.html`, `node_95983558816445624`) → `03 V2`로 대체
2. `04. 경로 상세 및 운전 난이도 분석` (`screens/route-detail/RouteDetail.html`, `node_8095893855518129411`) → `04 V2`로 대체
3. `05. 실시간 주행 안내` (`screens/live-navigation/LiveNavigation.html`, `node_11772088204941856022`) → `05 V2`로 대체
4. `06. PC 경로 비교 및 분석 Split View` (`screens/desktop-split-view/DesktopSplitView.html`, `node_13648117478131230965`) → `06 V2`로 대체
5. `07. 운전자 맞춤 설정` (`screens/driver-preferences/DriverPreferences.html`, `node_14328806095966323922`) → `07 V2`로 대체
6. `08. 경로 이탈 및 재탐색` (`screens/rerouting-alert/ReroutingAlert.html`, `node_4947510112141690822`) → `08 V2`로 대체
7. `09. 정체구간 합류 조기 안내` (`screens/congestion-merge-guide/CongestionMergeGuide.html`, `node_3345672828150876356`) → `09 V2`로 대체
8. `10. 비보호 좌회전 별도 안내` (`screens/unprotected-left-turn/UnprotectedLeftTurn.html`, `node_10425034716107918445`) → `10 V2`로 대체
9. `12. 야간 모드 실시간 주행 안내` (`screens/night-mode-navigation/NightModeNavigation.html`, `node_15683473728981823341`) → `12 V2`로 대체

---

## 3. STEP 13 Export & GitHub 개발 인계 준비 목록

1. **캔버스 툴바 Export 권장 경로**: Stitch 캔버스 툴바의 **Export (`Cmd/Ctrl+Shift+E`) → ZIP** 또는 **Figma** 내보내기 사용
2. **개발 반영 대상**:
   - 디자인 시스템: `DESIGN.md`, `tailwind.config.js`, `components/*.html`
   - 승인 화면: 위 **2.1 ~ 2.5의 43개 Approved Production Design** HTML
   - 개발 명세: `STEP 10`, `STEP 11 (3종)`, `STEP 12 (3종)` 문서
3. **개발 반영 제외 대상**: 위 **2.6의 9개 Archived Design** 화면
