# R.D.N (rookie Driver Navigation) — STEP 10
# User Flow, Interaction Design & Application State Transition Specification

- **공식 서비스명**: R.D.N (`rookie Driver Navigation`)
- **서비스 슬로건**: 초보운전자를 위한, 초보운전자에 의한 내비게이션
- **핵심 메시지**: 빠른 길보다, 운전하기 편한 길. (`Drive Easy, Arrive Confidently.`)
- **대상 환경**: 대한민국 전국 / Mobile-first Responsive Navigation Web App & PWA
- **기술 스택**: HTML, CSS, JavaScript, Next.js, React, TypeScript, Tailwind CSS, Node.js, TMAP JavaScript SDK, GitHub, Vercel, PWA
- **범위 안내**: 본 문서는 STEP 01~09에서 구축한 모든 화면을 하나의 일관된 웹앱 사용자 경험으로 통합하는 설계·개발 인계 명세서입니다. 실제 TMAP API, GPS, 네트워크, 음성 엔진 및 난이도 산정 알고리즘이 연결되지 않은 캔버스 프로토타입은 **테스트용 디자인 프로토타입**으로 구분합니다.

---

## Deliverable A — Master User Flow

### 1. 핵심 주행 여정 (Primary Happy Path)
1. **R.D.N 실행** → 홍보용 랜딩 없이 **메인 지도(`01. 메인 지도 화면`)**로 즉시 진입
2. **위치 권한 및 현재 위치 확인**
   - 허용·확인됨: 현재 위치 마커 및 주소 표시
   - 거부·차단·위치 서비스 꺼짐: `19. 위치 권한 거부` 안내 및 **출발지 직접 설정** 흐름 제공 (OS/브라우저 설정 직접 실행 가정 금지)
3. **출발지 및 목적지 설정** (`02. 장소 검색 및 출발지·목적지 설정`)
   - 메인 지도 검색창(“어디로 운전하시나요?”) 또는 출발지 `변경` 선택 시 이동
   - 최근 검색 장소 선택 시 목적지 후보로 즉시 반영
4. **경로 탐색 및 분석** (`20. 경로 탐색 및 분석 진행 중`)
   - `편한 길 찾기` 선택 → 경로 후보 및 도로 데이터 검증 진행 (임의의 `%` 또는 가짜 점수 노출 금지)
   - 실패 시 `21. 경로 탐색 실패 및 결과 없음`, 일부 분석 데이터 부족 시 `23. 데이터 미확인 및 분석 제한` 분기
5. **경로 비교 및 추천** (`03. 경로 비교 및 추천 (Step 03 고도화)`)
   - `초보운전자 추천` / `일반 추천` / `최소시간` 카드 선택 시 지도 강조·소요시간·거리·난이도·근거·데이터 확보율·주행 시작 대상 동기화
   - **직접 주행 시작 분기**: 경로 상세 분석을 거치지 않고 `이 경로로 주행 시작` 선택 가능
6. **선택적 경로 상세 분석** (`04. 경로 상세 및 운전 난이도 분석 (Step 03 고도화)`)
   - Driving Briefing(Section A~H) 확인 후 `이 경로로 주행 시작` 또는 뒤로가기(기존 경로 후보·선택 경로·분석 결과 유지, 재탐색 금지)
7. **실시간 주행 안내** (`05. 실시간 주행 안내 (Step 04 고도화)`)
   - Zone A~E 단일 Navigation Screen 구조 내에서 특화 주행 안내 Variants(`09`, `10`, `13~16`) 및 시스템 상태 Variants(`08`, `17`, `18`, `24`, `25`) 전환
8. **목적지 도착 또는 주행 종료**
   - 주행 로직상 도착 확인 시: `11. 목적지 도착` → `안내 종료 및 메인으로` → `01. 메인 지도 화면`
   - 사용자 종료 요청 시: `25. 주행 종료 확인` (“주행 안내를 종료할까요?”) → `주행 계속` 또는 `안내 종료` → `01. 메인 지도 화면`

### 2. 보조 및 설정 흐름
- **운전자 맞춤 설정**: `01. 메인 지도` / `03. 경로 비교` / `19. 위치 권한 거부`의 설정 아이콘(`tune`) → `07. 운전자 맞춤 설정 (Step 05 고도화)` → `이전 화면으로 이동`

---

## Deliverable B — Screen Connection Map (최신 고도화 기준)

| 출발 화면 | 트리거 | 이동 대상 (최신 버전) | 비고 |
| :--- | :--- | :--- | :--- |
| `01. 메인 지도 화면` | 검색창 / 출발지 `변경` | `02. 장소 검색 및 출발지·목적지 설정` | 기존 설정값 유지 |
| `01. 메인 지도 화면` | 최근 검색 장소 선택 | `03. 경로 비교 및 추천 (Step 03 고도화)` | 목적지 즉시 반영 |
| `01. 메인 지도 화면` | `운전자 맞춤 설정` 버튼 | `07. 운전자 맞춤 설정 (Step 05 고도화)` | 주간/야간 테마 유지 |
| `01. 메인 지도 화면` | `편한 길 찾기` CTA | `20. 경로 탐색 및 분석 진행 중` | 출발지·목적지 필수 확인 |
| `01. 메인 지도 화면` | 위치 권한 미허용 시 현재 위치 버튼 | `19. 위치 권한 거부` | 출발지 직접 설정 연결 |
| `02. 장소 검색` | 검색 결과 / 최근 검색 선택 | `20. 경로 탐색 및 분석 진행 중` | 선택 대상(출발/도착) 구분 |
| `02. 장소 검색` | 검색 결과 0건 | `22. 장소 검색 결과 없음` | 조회 실패와 구분 |
| `02. 장소 검색` | `뒤로 가기` | `01. 메인 지도 화면` | 입력된 출발/도착 유지 |
| `20. 경로 탐색 중` | 탐색 성공 | `03. 경로 비교 및 추천 (Step 03 고도화)` | — |
| `20. 경로 탐색 중` | 탐색 실패 / 경로 없음 | `21. 경로 탐색 실패 및 결과 없음` | `다시 시도` / `출발·도착 수정` |
| `20. 경로 탐색 중` | 일부 데이터 미확인 | `23. 데이터 미확인 및 분석 제한` | 확인된 범위만 표시 |
| `20. 경로 탐색 중` | `경로 탐색 취소` / 뒤로가기 | `02. 장소 검색` | 출발/도착 유지 |
| `03. 경로 비교 (Step 03)` | `경로 상세 보기` | `04. 경로 상세 및 운전 난이도 분석 (Step 03 고도화)` | 선택 경로 기준 |
| `03. 경로 비교 (Step 03)` | `이 경로로 주행 시작` | `05. 실시간 주행 안내 (Step 04 고도화)` | 출발 전 UI 숨김 |
| `04. 경로 상세 (Step 03)` | `뒤로 가기` | `03. 경로 비교 및 추천 (Step 03 고도화)` | 재탐색 미발생 |
| `04. 경로 상세 (Step 03)` | `이 경로로 주행 시작` | `05. 실시간 주행 안내 (Step 04 고도화)` | 선택 경로 기준 |
| `05. 실시간 주행 (Step 04)` | `주행 종료` | `25. 주행 종료 확인` | Zone A 유지 |
| `05. 실시간 주행 (Step 04)` | 도착 판정 확인 | `11. 목적지 도착` | 실제 주행시간·거리 확보 시 |
| `25. 주행 종료 확인` | `주행 계속` | `05. 실시간 주행 안내 (Step 04 고도화)` | 주행 세션 유지 |
| `25. 주행 종료 확인` | `안내 종료` | `01. 메인 지도 화면` | 주행 세션 종료 |
| `11. 목적지 도착` | `안내 종료 및 메인으로` | `01. 메인 지도 화면` | 도착 상태와 강제 종료 구분 |

---

## Deliverable C — Interaction Specification (개발 인계 명세)

### INT-MAP-001: 목적지 검색창 진입
- **Source Screen**: `01. 메인 지도 화면`
- **Trigger**: 검색창(“어디로 운전하시나요?”) 탭/클릭
- **Preconditions**: 앱 초기화 완료
- **Target Screen or State**: `02. 장소 검색 및 출발지·목적지 설정`
- **State Changes**: `Search State` 활성화 (포커스 대상 = `destination`)
- **Preserved State**: `Location State`, `Theme State`, `Driver Preferences State`
- **Success State**: 장소 검색 화면 진입 및 목적지 입력 포커스
- **Failure State**: 화면 전환 지연 또는 네트워크 미연결
- **Recovery Action**: 기존 입력 상태 유지 및 오프라인 안내 배너 표시
- **Data Dependencies**: 최근 검색 로컬 목록
- **Implementation Notes**: 프로토타입 클릭 연결 완료 (`MainMap.html` → `PlaceSearch.html`)

### INT-MAP-002: 현재 위치 중심 복귀
- **Source Screen**: `01. 메인 지도 화면` / `05. 실시간 주행 안내 (Step 04 고도화)`
- **Trigger**: `my_location` 버튼 탭
- **Preconditions**: 위치 권한 허용 및 유효한 GPS 좌표 확보
- **Target Screen or State**: 지도 중심 이동 및 자동 추적(`Auto-Follow`) 복귀
- **State Changes**: `Map Camera State = auto_follow`
- **Preserved State**: `Selected Route State`, `Navigation Session State`, `Theme State`
- **Success State**: TMAP SDK `setCenter` 호출 및 추적 모드 활성화
- **Failure State**: 위치 권한 거부(`LocationPermissionDenied`) 또는 GPS 미확인(`GpsSignalLost`)
- **Recovery Action**: 권한 미허용 시 `19. 위치 권한 거부` 안내, GPS 미약 시 마지막 확인 위치 구분 표시
- **Data Dependencies**: `Location State`, `GPS State`, TMAP JavaScript SDK
- **Implementation Notes**: 실제 TMAP SDK 연동 및 GPS 좌표 확인 필요 (**구현 확인 필요**)

### INT-SEARCH-001: 검색 결과 선택 및 입력 대상 반영
- **Source Screen**: `02. 장소 검색 및 출발지·목적지 설정`
- **Trigger**: 검색 결과 항목 또는 최근 검색 항목 선택
- **Preconditions**: 유효한 장소 데이터(`name`, `lat`, `lng`) 존재
- **Target Screen or State**: `20. 경로 탐색 및 분석 진행 중` (또는 출발/도착 확정 상태)
- **State Changes**: 활성 입력 대상(`origin` 또는 `destination`) 좌표·명칭 갱신
- **Preserved State**: 반대편 위치 정보, `Driver Preferences State`, `Theme State`
- **Success State**: 출발지·목적지 혼동 없이 정확히 반영 후 경로 탐색 진입
- **Failure State**: 검색 API 조회 실패(`조회 실패`) 또는 0건(`22. 장소 검색 결과 없음`)
- **Recovery Action**: 조회 실패 시 재시도 버튼 제공(0건과 구분), 0건 시 검색어 수정 유도
- **Data Dependencies**: TMAP POI 검색 API
- **Implementation Notes**: 프로토타입 클릭 연결 완료 (`PlaceSearch.html` → `RouteLoading.html`); 실제 POI API 연동 필요

### INT-ROUTE-001: 경로 카드 선택 및 지도·데이터 동기화
- **Source Screen**: `03. 경로 비교 및 추천 (Step 03 고도화)` / `06. Desktop Split View (Step 09 고도화)`
- **Trigger**: 경로 카드(`초보운전자 추천` / `일반 추천` / `최소시간`) 선택
- **Preconditions**: 해당 경로 후보 데이터 확보
- **Target Screen or State**: 선택 경로 변경 및 UI 동기화
- **State Changes**: `Selected Route State` ID 변경
- **Preserved State**: 출발지, 목적지, 전체 경로 후보, 기존 분석 데이터, `Theme State`
- **Success State**: 지도 폴리라인 강조, 카드 테두리, 소요시간, 거리, 난이도 점수·등급, 추천 근거, 데이터 확보율, 상세/주행 시작 대상 일괄 동기화
- **Failure State**: 선택 경로 데이터 사용 불가
- **Recovery Action**: 기존 유효한 선택 상태 유지 및 제한 안내
- **Data Dependencies**: `Route Search State`, `Driving Difficulty State`, `Data Verification State`
- **Implementation Notes**: 프로토타입 인터랙션 구현 완료 (`RouteComparisonV2.html`, `DesktopSplitViewV2.html`); 지도 폴리라인 직접 클릭 선택은 TMAP SDK 지원 여부에 따라 선택 적용

### INT-ROUTE-002: 경로 상세 보기 및 뒤로가기 상태 보존
- **Source Screen**: `03. 경로 비교 및 추천 (Step 03 고도화)`
- **Trigger**: `경로 상세 보기` 버튼 탭
- **Preconditions**: `Selected Route State` 유효
- **Target Screen or State**: `04. 경로 상세 및 운전 난이도 분석 (Step 03 고도화)`
- **State Changes**: 상세 브리핑 뷰 진입 (`Driving Briefing` Section A~H 표시)
- **Preserved State**: 출발지, 목적지, 경로 후보 목록, 선택된 경로, 난이도 분석 결과, 데이터 검증 상태
- **Success State**: 선택 경로의 상세 브리핑 표시; 뒤로가기 시 **불필요한 경로 재탐색 없이** `03. 경로 비교` 복귀
- **Failure State**: 일부 세부 분석 데이터 미확인(`23. 데이터 미확인 및 분석 제한` 기준 적용)
- **Recovery Action**: 미확인 항목을 `미확인` 배지로 표시하고 확인됨(0건)과 구분
- **Data Dependencies**: `Driving Difficulty State`, `Data Verification State`
- **Implementation Notes**: 프로토타입 양방향 연결 완료 (`RouteComparisonV2.html` ↔ `RouteDetailV2.html`)

### INT-NAV-001: 주행 시작 조건 검증 및 실시간 주행 진입
- **Source Screen**: `03. 경로 비교 (Step 03)` 또는 `04. 경로 상세 (Step 03)`
- **Trigger**: `이 경로로 주행 시작` CTA 탭
- **Preconditions**: 선택된 경로, 출발지, 목적지, 현재 위치/GPS 상태, 유효한 경로 안내 데이터 확보
- **Target Screen or State**: `05. 실시간 주행 안내 (Step 04 고도화)`
- **State Changes**: `Navigation Session State = active`; 출발 전 분석 UI 및 복잡 설정 숨김
- **Preserved State**: `Selected Route State`, `Driver Preferences State`, 음성 안내 설정, `Theme State`
- **Success State**: Zone A~E 실시간 주행 화면 진입
- **Failure State**: 필수 주행 데이터 또는 GPS 미확보
- **Recovery Action**: 진입 제한 안내 및 원인 상태(`19. 위치 권한 거부` / `17. GPS 신호 미약`)로 연결
- **Data Dependencies**: `Navigation Session State`, `GPS State`, `Selected Route State`
- **Implementation Notes**: 프로토타입 연결 완료; 실제 주행 시작 조건 검증 로직 연동 필요 (**구현 확인 필요**)

### INT-NAV-002: 주행 종료 확인 및 복귀
- **Source Screen**: `05. 실시간 주행 안내 (Step 04 고도화)`
- **Trigger**: Zone E `주행 종료` 버튼 탭
- **Preconditions**: `Navigation Session State = active`
- **Target Screen or State**: `25. 주행 종료 확인` (“주행 안내를 종료할까요?”)
- **State Changes**: `Dialog State = end_confirm` (Zone A 상단 배너 가독성 유지)
- **Preserved State**: 현재 주행 세션, 경로, 차량 위치, 음성 설정
- **Success State**: `주행 계속` 선택 시 실시간 주행 유지; `안내 종료` 선택 시 세션 종료 후 `01. 메인 지도` 복귀
- **Failure State**: —
- **Recovery Action**: `주행 계속`으로 즉시 복귀
- **Data Dependencies**: `Navigation Session State`, `Dialog State`
- **Implementation Notes**: 프로토타입 양방향 연결 완료 (`LiveNavigationV2.html` ↔ `EndNavigationConfirm.html` → `MainMap.html`); 주행 기록 저장·클라우드 동기화 미지원

### INT-PREF-001: 운전자 맞춤 설정 변경·저장·복원
- **Source Screen**: `07. 운전자 맞춤 설정 (Step 05 고도화)`
- **Trigger**: 프리셋/부담 요소/Action Margin/조기 안내/음성/화면 모드 변경, `설정 저장`, `기본 설정으로 복원`
- **Preconditions**: 정차 또는 출발 전 상태 권장
- **Target Screen or State**: `Driver Preferences State` 갱신 및 Toast 표시
- **State Changes**: 변경 시 `dirty` 표시(“저장되지 않은 변경 사항이 있습니다”), 저장 시 Toast(“운전자 맞춤 설정이 저장되었습니다.”)
- **Preserved State**: 기존 경로 탐색 상태, `Theme State`
- **Success State**: 로컬 설정 상태 저장 및 UI 반영
- **Failure State**: 저장 전 뒤로가기 시 미저장 변경분 유실 가능성 안내
- **Recovery Action**: `기본 설정으로 복원` 확인 Dialog(`취소` / `복원하기`) 제공
- **Data Dependencies**: `Driver Preferences State`
- **Implementation Notes**: 프리셋·Action Margin·화면 모드·저장 Toast·복원 Dialog 인터랙션 구현 완료; **실제 추천 알고리즘 가중치 반영 및 영속 저장 방식은 구현 확인 필요**

---

## Deliverable D — Navigation State Transition & Conflict Matrix

### 1. Navigation Zone A~E 단일 화면 상태 구조
- **Zone A (Primary Navigation Banner)**: 현재 회전·방향, 남은 거리, 도로명
- **Zone B (Early Preparation / System Status Banner)**: Action Margin 조기 준비 안내 또는 시스템 경고 배너
- **Zone C (Navigation Map)**: TMAP 지도, 주행 경로, 차량 마커
- **Zone D (Speed Information)**: 현재 주행속도 + 제한속도 (`24. 제한속도 및 현재 속도 미확인` 시 `0km/h`나 `제한속도 없음` 표기 금지, `—` / `미확인` 구분)
- **Zone E (Navigation Status Bar)**: 도착 예정 시각, 남은 시간·거리, 음성 안내 토글, `주행 종료`

### 2. 특화 주행 안내 Variants (독립 페이지 이동 금지, 동일 Navigation Screen 내 상태 전환)
- 일반 방향 안내 (`05`), 연속 회전·Action Margin (`13`), 정체구간 합류 (`09`), 일반 합류 (`14`), 도로 분기 (`15`), 복잡한 교차로 (`16`), 비보호 좌회전 (`10`)
- 상태 전환 시 현재 경로, 차량 위치, 주행 상태, 목적지, 음성 안내 설정을 그대로 유지합니다.

### 3. Action Margin 구분 원칙
- **출발 전 (`04. 경로 상세`)**: 4단계 거리 구간(`200m 미만` / `200~400m` / `400~800m` / `800m 이상`), 관련 주행 부담 요소, 데이터 검증 상태 표시
- **주행 중 (`Zone B`)**: 필요한 경우 간결한 조기 준비 안내만 표시하며, **현재 행동까지 남은 거리**와 **이후 두 주행 행동 사이의 거리**를 구분합니다. (안전거리, 차선 변경 가능/허가, 사고 위험 예측 표현 금지)

### 4. 경로 이탈 및 재탐색 상태 흐름 (`08. 경로 이탈 및 재탐색 (Step 07 고도화)`)
`정상 주행` → `State A: 이탈 확인` (GPS 정확도 저하 시 이탈 단정 금지) → `State B: 재탐색 중` → `State C: 탐색 완료` (새 경로 실제 확보 시에만 표시) 또는 `State D: 탐색 실패` (유효하지 않은 방향 안내 즉시 중단, `정차 후 재시도` 제공)

### 5. 주행 안내 × 시스템 상태 충돌 처리 명세 (Conflict Resolution)
| 동시 발생 조합 | Zone A 표현 | Zone B 표현 | 비고 |
| :--- | :--- | :--- | :--- |
| 연속 회전 + GPS 신호 미약 | 마지막 확인 안내와 구분 표시(확정 안내처럼 노출 금지) | `GPS 신호 미약 · 위치 확인 중` | 유효하지 않은 회전 거리 숨김/구분 |
| 비보호 좌회전 + 네트워크 오류 | 비보호 주의 아이콘 유지 | `네트워크 연결 끊김 · 재탐색 제한` | 오프라인 내비게이션 가정 금지 |
| 합류 사전 안내 + 경로 재탐색 | `경로 다시 찾는 중` | `State B · 경로 재탐색 중` | 재탐색 완료 후 유효 합류 안내 복귀 |
| Action Margin + 현재 위치 불가 | `현재 위치 확인 불가` | `위치 정확도 저하 · 정차 후 확인` | 배너 중첩 금지, 상태 우선 노출 |

---

## Deliverable E — Error Recovery Flow

1. **GPS 및 네트워크 독립·동시 발생 (`17`, `18`)**: 상호 배타적 화면 전환이 아닌 독립 State Flag(`GPS State`, `Network State`)로 관리하며, 복구 시 주행 안내 데이터 유효성을 확인한 뒤 정상 화면으로 복귀합니다.
2. **위치 권한 거부 (`19`)**: `권한 거부` / `권한 차단` / `위치 서비스 꺼짐`을 구분하고, 권한이 없어도 **출발지 직접 설정**(`02. 장소 검색`)으로 주행 탐색을 계속할 수 있습니다.
3. **검색 결과 없음(`22`) vs 조회 실패**: 0건 Empty State와 API 조회 실패를 명확히 분리합니다.
4. **경로 탐색 실패(`21`) & 분석 제한(`23`)**: 기존 출발지·목적지를 유지한 채 `다시 시도` 또는 `출발지·목적지 수정`으로 복귀합니다.

---

## Deliverable F — Theme & Responsive Interaction

- **Light & Dark Theme State (`12`, `26~32`, `35`, `40`, `43`)**: 테마 전환은 독립 화면 이동이 아니라 동일 화면의 `Theme State` 변경이며, 출발지·목적지·검색 결과·선택 경로·분석 결과·지도 상태·주행 상태·음성 설정·맞춤 설정·GPS/네트워크·데이터 검증 상태를 모두 유지합니다.
- **Responsive Layout Variants (`33~43`)**:
  - `Mobile Portrait (390×844)` / `Large Mobile (430×932)` / `Mobile Landscape (844×390)` / `Tablet Portrait (768×1024)` / `Tablet Landscape (1024×768)` / `Desktop Split View (1440×900)`
  - 화면 크기·방향 변경 시 모바일 Bottom Sheet와 데스크톱 Split View는 **동일한 서비스 상태**를 공유하며, 경로 초기화나 주행 종료를 유발하지 않습니다.

---

## Deliverable G — Prototype Connection Summary

현재 캔버스에서 클릭 가능한 프로토타입으로 연결된 핵심 흐름(모바일 기준, `--interaction-mode=interact`):
- `01. 메인 지도` (`MainMap.html`) → 검색창/변경 → `02. 장소 검색` (`PlaceSearch.html`) → 검색 결과 → `20. 경로 탐색 중` (`RouteLoading.html`) → `03. 경로 비교 (Step 03)` (`RouteComparisonV2.html`) ↔ `04. 경로 상세 (Step 03)` (`RouteDetailV2.html`) → `05. 실시간 주행 (Step 04)` (`LiveNavigationV2.html`) ↔ `25. 주행 종료 확인` (`EndNavigationConfirm.html`) → `01. 메인 지도`
- 보조 연결: `01. 메인 지도` / `03. 경로 비교` ↔ `07. 운전자 맞춤 설정 (Step 05)` (`DriverPreferencesV2.html`), `11. 목적지 도착` (`DestinationArrival.html`) → `01. 메인 지도`, `21. 경로 탐색 실패` (`RouteSearchFailed.html`) → `20. 경로 탐색 중` / `02. 장소 검색`, `19. 위치 권한 거부` (`LocationPermissionDenied.html`) → `02. 장소 검색` / `07. 운전자 맞춤 설정`
- **테스트용 프로토타입 구분**: 위 연결은 디자인 흐름 검증용 정적 HTML 전환이며, 실제 GPS·TMAP SDK·실시간 교통·음성 안내는 연결되어 있지 않습니다.

---

## Deliverable H — Implementation & Prototype Limitation Report

| 항목 | 현재 상태 (디자인/프로토타입) | 실제 개발 시 확인·구현 필요 사항 |
| :--- | :--- | :--- |
| TMAP 지도 조작 및 SDK | 정적 SVG/컨테이너(`#tmap-container`) | TMAP JavaScript SDK 확대·축소·이동·방향 변경·자동 추적 연동 |
| GPS 위치 및 경로 이탈 판정 | 상태 시뮬레이션 탭 | 브라우저 Geolocation 정확도 필터링 및 이탈/재탐색 임계값 연동 |
| 경로 탐색 및 난이도 산정 | 고정 샘플 데이터(32분·24점 등) | 백엔드 경로 탐색 API 및 R.D.N 난이도·Action Margin 알고리즘 연동 |
| 운전자 맞춤 설정 영속성 | 화면 내 UI 상태 전환 | 실제 저장소(LocalStorage/DB) 및 추천 알고리즘 반영 여부 확인 |
| 음성 안내 및 음량 조절 | 음소거 아이콘 토글 | 실제 TTS/음성 엔진 연결 및 브라우저 오디오 정책 대응 |
| 목적지 도착·주변 주차장 | 정적 안내 카드 | 도착 반경 판정 로직 및 실제 주차장 데이터 지원 여부 확인 |
| 주간·야간 자동 전환 | 수동 모드 선택 UI | OS `prefers-color-scheme` 및 TMAP 야간 지도 스타일 지원 여부 확인 |

---

## Final Screen Inventory & Mappings

### 1. Production Candidate (최신 개발 인계 우선 대상, 총 28종 + 반응형 12종)
- **핵심 플로우**: `01. 메인 지도`, `02. 장소 검색`, `03. 경로 비교 (Step 03 고도화)`, `04. 경로 상세 (Step 03 고도화)`, `05. 실시간 주행 (Step 04 고도화)`, `06. Desktop 경로 비교 Split View (Step 09 고도화)`, `07. 운전자 맞춤 설정 (Step 05 고도화)`, `08. 경로 이탈 및 재탐색 (Step 07 고도화)`, `09. 정체구간 합류 (Step 04 고도화)`, `10. 비보호 좌회전 (Step 04 고도화)`, `11. 목적지 도착`, `12. 야간 모드 실시간 주행 (Step 08 고도화)`
- **특화 주행 Variants**: `13. 연속 회전 및 Action Margin`, `14. 일반 합류`, `15. 도로 분기`, `16. 복잡한 교차로`
- **예외 및 시스템 상태 (Shared Component States)**: `17. GPS 신호 미약`, `18. 네트워크 끊김`, `19. 위치 권한 거부`, `20. 경로 탐색 중`, `21. 경로 탐색 실패`, `22. 장소 검색 결과 없음`, `23. 데이터 미확인 및 분석 제한`, `24. 속도·제한속도 미확인`, `25. 주행 종료 확인`
- **야간 Theme Variants**: `26. 야간 메인 지도`, `27. 야간 경로 비교`, `28. 야간 경로 상세`, `29. 야간 연속 회전`, `30. 야간 비보호 좌회전`, `31. 야간 GPS 위치 불가`, `32. 야간 운전자 맞춤 설정`
- **반응형 Responsive Layout Variants (STEP 09)**: `33. Large Mobile 메인 지도`, `34. Mobile Landscape 실시간 주행`, `35. Mobile Landscape 야간 실시간 주행`, `36. Tablet Portrait 메인 지도`, `37. Tablet Portrait 경로 비교`, `38. Tablet Portrait 실시간 주행`, `39. Tablet Landscape 실시간 주행`, `40. Tablet Landscape 야간 실시간 주행`, `41. Desktop 메인 지도 및 장소 검색`, `42. Desktop 경로 상세 및 난이도 분석`, `43. Desktop 야간 경로 비교 Split View`

### 2. Archived Design Mapping (이력 관리용 보존, 연결 대상 제외)
- `03. 경로 비교 (초기)`, `04. 경로 상세 (초기)`, `05. 실시간 주행 (초기)`, `06. PC Split View (초기)`, `07. 운전자 맞춤 설정 (초기)`, `08. 경로 이탈 재탐색 (초기)`, `09. 정체구간 합류 (초기)`, `10. 비보호 좌회전 (초기)`, `12. 야간 모드 실시간 주행 (초기)`

### 3. Development Verification Checklist (STEP 12 QA 연계)
- [ ] 최신 고도화 화면만 프로덕션 라우팅에 연결되고 초기 버전과 혼용되지 않았는가?
- [ ] `미확인`과 검증된 `0건`이 모든 분석·주행 화면에서 구분되는가?
- [ ] 현재 속도 미확인이 `0km/h`로, 제한속도 미확인이 `제한속도 없음`으로 표시되지 않는가?
- [ ] 주간·야간 전환 및 뷰포트 회전/리사이즈 시 출발지·목적지·선택 경로·주행 상태가 유지되는가?
- [ ] 모든 주요 터치 영역이 `48px` 이상이며 한국어 어절 줄바꿈(`keep-all`)이 유지되는가?
