# STEP 17-B Stitch 화면별 재점검

2026-12-06. 로컬 Stitch HTML 52개와 설계 문서 9개를 확인했다. 화면 식별은 [동결 인벤토리](stitch/step_12_production_design_freeze_screen_inventory.md), 전환 조건은 [사용자 흐름 명세](stitch/step_10_user_flow_interaction_state_spec.md), 적용 범위는 [STEP 16-B 통합 기록](STITCH_INTEGRATION.md)을 기준으로 삼았다. 승인안 43개와 후속 V2로 대체된 보관본 9개를 아래에 기록한다.

‘기존 배치’는 Production 기준 코드에 대응 화면이 있는 상태며 각 화면의 Production 실기기 검증을 뜻하지 않는다. ‘기존 일부·수정 Preview’는 Production에서 공통 양식 또는 문구 위주였던 주행 상태를 Preview에서 보완한 상태다. 지도·음성·공간 분석의 실제 데이터 조건은 별도다.

## 승인 화면

| Stitch 원본 | React 대응 | 디자인 | 데이터 | 상태 전환 | 배포 | 미구현·미확인 |
| --- | --- | --- | --- | --- | --- | --- |
| [메인 지도](stitch/01/code.html) | NavigationApp, TmapMap | 지도·검색 패널 | TMAP 설정, 장소·지점 | 길 찾기 / 홈 | 기존 배치 | 드래그 시트 없음 |
| [출발지·목적지 설정](stitch/02/code.html) | PlaceSearch, NavigationApp | 검색 폼 | 실제 POI·주소·좌표·위치 | 검색·선택·교환 | 기존 배치 | 독립 페이지 대신 홈 안 검색 |
| [경로 비교 및 추천 V2](stitch/03._step_03/code.html) | NavigationApp, RouteCard | 비교 카드 | 실제 TMAP 후보·난이도·선호 | 조회 응답·카드 선택 | 기존 배치 | 후보 수는 응답에 따름 |
| [경로 상세 및 운전 난이도 V2](stitch/04._step_03/code.html) | RouteDetail, RouteConditionsPanel | 상세 브리핑 | 실제 점수·기상·교통·사고 | 비교에서 상세 선택 | 기존 배치 | 확인되지 않은 데이터는 미확인 |
| [실시간 주행 안내 V2](stitch/05._step_04/code.html) | LiveDrive, TmapMap | 공통 카드 → A/B 안내, 지도, GPS 속도, 하단 지표 | 출발 경로·GPS 진행·예상 시간·음성 | 출발 / 일반 주행 / 회전 준비·접근·직전 | 기존 일부·수정 Preview | 검증된 제한속도 공급 없음 |
| [Desktop 비교 Split View V2](stitch/06._desktop_split_view_step_09/code.html) | NavigationApp, RouteCard, TmapMap | PC 2열 | 경로와 추천 | 너비별 공통 레이아웃 | 기존 배치 | 고정 비율 일치 미검증 |
| [운전자 맞춤 설정 V2](stitch/07._step_05/code.html) | NavigationApp 설정 | 공통 설정 UI | 사용자 선호·테마 | 설정 진입·저장 | 기존 배치 | 원본의 프리셋·Action Margin 직접 조절 없음 |
| [경로 이탈 및 재탐색 V2](stitch/08._step_07/code.html) | LiveDrive | 상태 문구 → 이탈·진행 주 배너 및 결과 배너 | 이탈 판정·재탐색 응답 | 이탈 확인 / 탐색 중 / 성공 / 실패 | 기존 일부·수정 Preview | 자동·수동 한도 유지 |
| [정체구간 합류 조기 안내 V2](stitch/09._step_04/code.html) | LiveDrive, nextDriveCue | Zone B 별도 안내 | 최근 혼잡도와 도로 매칭 | 검증된 정체 합류 접근 | 기존 일부·수정 Preview | 실도로·계정 데이터 실기기 미검증 |
| [비보호 좌회전 안내 V2](stitch/10._step_04/code.html) | LiveDrive, nextDriveCue | Zone B 별도 안내·좌회전 표시 | verified 표지·진행 방향·회전 연결 | 검증 근거가 연결된 좌회전 접근 | 기존 일부·수정 Preview | 검증된 실데이터 없으면 일반 좌회전 |
| [목적지 도착](stitch/11/code.html) | LiveDrive | 도착 확인·하단 요약·홈 버튼 | 연속 GPS 도착 판정·현재 경로 | 도착 판정 후 종료·홈 복귀 | 기존 일부·수정 Preview | 원본의 감성 문구 및 상세 주행 기록 제외 |
| [야간 실시간 주행 V2](stitch/12._step_08/code.html) | LiveDrive, stitch.css | 05 V2와 동일한 야간 상태 | 동일 GPS·지도·음성 | 자동/주간/야간 테마 | 기존 일부·수정 Preview | TMAP 베이스맵 야간 스타일 미확인 |
| [연속 회전 및 Action Margin](stitch/13._action_margin/code.html) | LiveDrive, nextDriveCue | 주 회전 거리·연속 회전 배너 | 연속 안내점 간 실제 경로 거리·준비 여유 | 동일 경로 그룹의 연속 회전 접근 | 기존 일부·수정 Preview | 거리 간격과 현재 회전 거리 분리 |
| [일반 합류 사전 안내](stitch/14/code.html) | LiveDrive, nextDriveCue | 전용 안내 제목·준비 배너 | 문서화된 진입 코드 | 일반 합류 접근 | 기존 일부·수정 Preview | 차선 번호 안내 없음 |
| [도로 분기 사전 안내](stitch/15/code.html) | LiveDrive, nextDriveCue | 전용 안내 제목·분기 아이콘 | 문서화된 분기·진출 코드 | 분기·진출 접근 | 기존 일부·수정 Preview | 실제 차선 연결 확인 없음 |
| [복잡한 교차로 사전 안내](stitch/16/code.html) | LiveDrive, nextDriveCue | 전용 준비 배너 | 교차 시설과 점 간격의 분석 결과 | 복잡 가능성이 있는 교차로 접근 | 기존 일부·수정 Preview | 교차로 상세 차선·형상 미확인 |
| [GPS 신호 미약·위치 불가](stitch/17._gps/code.html) | LiveDrive, TmapMap | GPS 경고 및 속도 대시 표시 | 오차·시각·GPS API 결과 | 신호 약함·불확실·갱신 중단 및 복구 | 기존 일부·수정 Preview | 좌표를 사용자 화면에 노출하지 않음 |
| [네트워크 끊김·복구](stitch/18/code.html) | NavigationApp, LiveDrive | 연결 안내·갱신 대기 | online/offline·새 위치 | 단절·복귀 | 기존 일부·수정 Preview | 복귀 후 신선한 GPS 필요 |
| [위치 권한 거부](stitch/19/code.html) | NavigationApp, LiveDrive | 권한 오류 및 다시 시작 | 실제 Geolocation 오류 코드 | 거부/허용 재요청 | 기존 일부·수정 Preview | iOS 설정은 사용자 변경 필요 |
| [경로 탐색·분석 중](stitch/20/code.html) | NavigationApp | 로딩 상태 표시 | 경로 요청 진행 | 조회 시작/응답 | 기존 배치 | 원본 스켈레톤 전체 미구현 |
| [경로 탐색 실패·결과 없음](stitch/21/code.html) | NavigationApp | 재조회·오류·빈 결과 | 실제 요청 및 옵션별 반환 | 실패/0건 구분 | 기존 배치 | 별도 실패 페이지 없음 |
| [장소 검색 결과 없음](stitch/22/code.html) | PlaceSearch | 검색 내 빈 상태 | POI 실제 결과 | 0건·실패 구분 | 기존 배치 | 별도 빈 화면 없음 |
| [데이터 미확인·분석 제한](stitch/23/code.html) | RouteDetail, RouteConditionsPanel | 미확인 안내 | 실제 데이터 확보율·검증 상태 | 분석 상태 | 기존 배치 | 원본 항목 배치 일부 다름 |
| [현재 속도·제한속도 확인 불가](stitch/24/code.html) | TmapMap | GPS 속도 또는 대시 | 확보된 GPS 속도 | 속도 유효 여부 | 기존 일부·수정 Preview | 검증된 제한속도 피드 없음 |
| [주행 종료 확인](stitch/25/code.html) | LiveDrive | Stitch 종료 모달 구조 | 현재 주행 세션 | 종료 탭 → 계속 또는 종료·홈 | 기존 일부·수정 Preview | 백그라운드 위치 감시는 기존 세션 기준 |
| [야간 메인 지도](stitch/26/code.html) | NavigationApp, stitch.css | 01 야간 변형 | 같은 실제 지도·검색 | 테마 설정 | 기존 배치 | 공급자 지도 스타일 미확인 |
| [야간 경로 비교](stitch/27/code.html) | NavigationApp, RouteCard | 03 V2 야간 변형 | 같은 실제 경로 후보 | 테마 설정 | 기존 배치 | 카드 수는 반환 후보에 따름 |
| [야간 경로 상세](stitch/28/code.html) | RouteDetail | 04 V2 야간 변형 | 같은 난이도·주행 참고 자료 | 테마 설정 | 기존 배치 | 개별 화면 이동 없음 |
| [야간 연속 회전·Action Margin](stitch/29._action_margin/code.html) | LiveDrive | 13 야간 변형 | 같은 연속 회전·준비 여유 데이터 | 테마 및 회전 접근 | 기존 일부·수정 Preview | 실도로 야간 가독성 대기 |
| [야간 비보호 좌회전](stitch/30/code.html) | LiveDrive | 10 V2 야간 변형 | 같은 검증된 방향·표지 제한 | 테마 및 검증된 회전 접근 | 기존 일부·수정 Preview | 검증된 실데이터 미확보 시 비활성 |
| [야간 GPS 위치 불가](stitch/31._gps/code.html) | LiveDrive | 17 야간 변형 | 같은 GPS 상태 | 테마 및 GPS 상태 | 기존 일부·수정 Preview | 기종별 실제 정확도 대기 |
| [야간 운전자 맞춤 설정](stitch/32/code.html) | NavigationApp | 07 V2 야간 변형 | 같은 선호 저장 | 테마 설정 | 기존 배치 | 07 V2의 미구현 옵션 동일 |
| [대화면 모바일 메인 지도](stitch/33._large_mobile/code.html) | NavigationApp, TmapMap | 홈 반응형 | 같은 장소·지도 데이터 | 430×932 뷰포트 | 기존 배치 | 별도 라우트 없음 |
| [모바일 가로 주행](stitch/34._mobile_landscape/code.html) | LiveDrive, stitch.css | 2열 주행 변형 | 같은 GPS·경로·음성 | 가로/낮은 높이 | 기존 일부·수정 Preview | iPhone 주소창·안전 영역 실기기 대기 |
| [모바일 가로 야간 주행](stitch/35._mobile_landscape/code.html) | LiveDrive, stitch.css | 34 야간 변형 | 같은 GPS·경로·음성 | 가로 및 야간 | 기존 일부·수정 Preview | TMAP 야간 지도 미확인 |
| [태블릿 세로 메인 지도](stitch/36._tablet_portrait/code.html) | NavigationApp, TmapMap | 홈 반응형 | 같은 지도·검색 | 세로 뷰포트 | 기존 배치 | 전용 레이아웃 일부 공통화 |
| [태블릿 세로 경로 비교](stitch/37._tablet_portrait/code.html) | NavigationApp, RouteCard | 비교 반응형 | 같은 실제 추천 | 세로 뷰포트 | 기존 배치 | 전용 레이아웃 일부 공통화 |
| [태블릿 세로 주행](stitch/38._tablet_portrait/code.html) | LiveDrive | 05 V2의 세로 반응형 | 같은 GPS 진행률 | 세로 뷰포트 | 기존 일부·수정 Preview | 태블릿 실기기 대기 |
| [태블릿 가로 주행](stitch/39._tablet_landscape/code.html) | LiveDrive, TmapMap | 공통 2열 주행 | 같은 GPS·지도 | 가로 뷰포트 | 기존 일부·수정 Preview | 태블릿 실기기 대기 |
| [태블릿 가로 야간 주행](stitch/40._tablet_landscape/code.html) | LiveDrive, TmapMap | 39 야간 변형 | 같은 GPS·지도 | 가로 및 야간 | 기존 일부·수정 Preview | 태블릿·공급자 야간 지도 대기 |
| [데스크톱 메인·장소 검색](stitch/41._desktop/code.html) | NavigationApp, PlaceSearch | 지도·검색 나란히 | 실제 검색·지도 | 넓은 화면·홈 | 기존 배치 | 별도 데스크톱 페이지 없음 |
| [데스크톱 상세·난이도](stitch/42._desktop/code.html) | NavigationApp, RouteDetail | 상세·지도 나란히 | 실제 분석·지도 | 넓은 화면·상세 | 기존 배치 | 원본 패널 비율 일부 다름 |
| [데스크톱 야간 비교](stitch/43._desktop_split_view/code.html) | NavigationApp, RouteCard | 06 V2 야간 변형 | 실제 추천 결과 | 넓은 화면 및 야간 | 기존 배치 | 지도 스타일은 공급자 방식 유지 |

## 보관 원본

아래 화면의 배포·데이터·상태 전환은 V2 행에 기록한다. 보관 원본용 중복 React 화면은 없다.

| Stitch 원본 | 적용 대상 |
| --- | --- |
| [경로 비교](stitch/03/code.html) | 03 V2 |
| [경로 상세](stitch/04/code.html) | 04 V2 |
| [실시간 주행](stitch/05/code.html) | 05 V2 |
| [PC 비교 보기](stitch/06._pc_split_view/code.html) | 06 V2 |
| [운전자 설정](stitch/07/code.html) | 07 V2 |
| [이탈·재탐색](stitch/08/code.html) | 08 V2 |
| [정체 합류](stitch/09/code.html) | 09 V2 |
| [비보호 좌회전](stitch/10/code.html) | 10 V2 |
| [야간 주행](stitch/12/code.html) | 12 V2 |

## 주행 상태 연결

- Stitch 명세의 A–E를 하나의 주행 화면에 배치한다. A는 다음 행동·거리·도로명, B는 Action Margin·연속 회전·복잡 교차로 추정·합류 및 재탐색 상태, C는 지도와 경로, D는 GPS 속도, E는 남은 거리·시간·도착 예정·음성·종료다.
- 연속 회전 간격과 회전 지점까지 남은 거리를 구분한다. 확인되지 않은 교차로 세부 형상, 차선 변경 지시, 제한속도, 상습 정체는 만들지 않는다.
- iPhone 보고 화면은 GPS 수신 후 경로 매칭에 실패한 상태였다. 코드상 첫 매칭 전에 통과하지 못한 유효 GPS가 방향 추정에 전달되지 않는 경우를 확인했다. 수정 후 연속된 정확한 GPS 측정으로 방향을 추정할 수 있고, 유효한 경로 매칭 전에는 실시간 거리나 회전 음성을 생성하지 않는다. 과거 iPhone 위치 시계열이 없어 당시 미매칭의 세부 원인은 확정하지 않는다.
- Production의 지도 설정에서 브라우저용 키 반환이 없었다. 따라서 그 환경에서는 SDK가 초기화되기 전에 정적 지도 경로로 들어간다. Vector는 승인된 별도 브라우저 키와 정확한 Preview Origin이 있을 때 실기기 검증할 수 있다. [TMAP 공식 Vector 가이드](https://tmapapi.tmapmobility.com/main.html)
