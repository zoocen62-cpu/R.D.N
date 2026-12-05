# STEP 16-A 모바일 최적화와 PWA

STEP 15 승인 상태는 구현 완료, 모의 주행 검증 완료, 실제 TMAP 재탐색 부분 검증 완료다. 실제 TMAP 응답 기반 전체 파이프라인과 스마트폰 도로 주행은 [STEP 17](DEVELOPMENT_PLAN.md#step-17-통합-테스트)의 필수 검증으로 유지한다. STEP 16-B의 Stitch 디자인은 확정 후 적용한다.

STEP 15 브라우저 중단은 목적지가 선택된 상태에서 출발지 이름을 기다린 테스트 조건으로 재현됐다. 모의 응답으로 새 경로를 적용하고 **A · 출발지**를 선택하자 **재탐색 시작 위치**가 표시됐다. 지도는 선호 위치 선택을 유지한다. 별도로 발견한 완료 알림 누락은 채택된 재탐색 경로 상태를 기준으로 표시하도록 보완했다. TMAP 자동차 경로 API는 다시 호출하지 않았다.

## 설치와 업데이트

- Manifest는 `/manifest.webmanifest`에서 제공한다. 앱 이름은 **R.D.N**, 시작 주소와 범위는 `/`이며, standalone 및 기존 아이콘을 사용한다. 화면 방향을 강제하지 않는다.
- Android Chrome은 브라우저가 설치 이벤트를 제공할 때 앱 설치 버튼을 표시한다. 브라우저 메뉴에 뜨는 설치 또는 홈 화면 추가도 사용할 수 있다. iOS Safari는 공유 메뉴의 홈 화면에 추가로 안내한다. 설치 가능 여부는 브라우저와 기기 상태에 따라 달라진다. [Chrome 설치 가이드](https://developer.chrome.com/docs/modern-web-guidance/guides/pwa/install-web-app) · [Apple Safari 홈 화면 추가](https://support.apple.com/en-az/guide/iphone/iphea86e5236/26/ios/26)
- 앱 하단 **앱 설치와 업데이트**에서 상태를 확인할 수 있다. 새 서비스 워커는 열려 있는 앱 창이 모두 종료될 때까지 대기한다. 주행 중 브라우저 강제 새로고침이나 강제 활성화를 호출하지 않는다. 다음에 앱을 열면 새 버전이 적용된다. [Chrome 서비스 워커 수명주기](https://developer.chrome.com/docs/workbox/service-worker-lifecycle)

## 캐싱과 연결

- 서비스 워커 저장 목록은 오프라인 안내 HTML과 앱 아이콘 4개다. 앱 문서와 API는 네트워크를 사용한다. 앱을 오프라인으로 다시 열면 연결 안내 페이지를 표시한다. TMAP 지도·경로·교통·POI, 공공데이터 응답, 인증 요청, GPS와 위치정보는 서비스 워커 저장 목록에 포함되지 않는다.
- 연결 불안정, 기기 오프라인, API 요청 실패, 연결 복구를 구분한다. 오프라인 동안 실시간 주행 안내는 일시 중지된다. 복구 후 기존 경로를 참고할 수 있으며 새 GPS 측정이 확인되면 경로 진행을 재개한다. 연결 중단 전 교통정보는 새 응답이 들어오기 전까지 최신으로 쓰지 않는다. 복구 이벤트 자체로 재탐색을 호출하지 않는다.

## 모바일 기기 지원과 테스트 환경

- Geolocation, Service Worker와 Screen Wake Lock에는 보안 컨텍스트가 필요하다. Android Chrome 및 iOS Safari/홈 화면 앱에서 포그라운드 권한과 기기 설정을 확인한다. 설치 상태에서도 화면 잠금이나 백그라운드 GPS·음성의 연속 동작은 검증이 필요하다. [W3C 보안 컨텍스트](https://www.w3.org/TR/secure-contexts/) · [W3C Geolocation](https://www.w3.org/TR/geolocation/)
- 화면 켜짐 유지는 주행 중 보이는 앱에서 요청하고, 숨김·종료·도착 시 해제한다. 복귀 시 지원 환경에서 재요청한다. iOS/iPadOS 홈 화면 웹앱의 Wake Lock은 Safari 18.4 개선 내역에 포함된다. 배터리 절약이나 플랫폼 정책에 따라 잠금을 거부하거나 해제할 수 있다. [Safari 18.4 릴리스 노트](https://developer.apple.com/documentation/safari-release-notes/safari-18_4-release-notes) · [W3C Screen Wake Lock](https://www.w3.org/TR/screen-wake-lock/)
- 한국어 음성은 사용자가 켠 뒤 브라우저에 노출된 음성을 사용한다. 목록이 준비되지 않았거나 한국어 음성이 없거나 재생에 실패하면 상태를 표시하고 시각 안내를 유지한다. [Web Speech API](https://webaudio.github.io/web-speech-api/)

| 환경 | 사용 방법과 확인 범위 |
| --- | --- |
| PC localhost | 기본 `npm run dev`와 `http://localhost:3000`을 유지한다. PC 브라우저의 보안 컨텍스트 예외를 이용해 기능과 모의 위치를 검증할 수 있다. 스마트폰의 localhost는 스마트폰 자신을 가리킨다. |
| 동일 Wi-Fi HTTP | 별도 포트에서 PC의 LAN 주소로 연결해 화면 배치·터치·API 도달성만 확인할 수 있다. 일반 사설 IP의 HTTP 연결은 보안 컨텍스트가 아니므로 GPS, SW, Wake Lock 검증에는 적합하지 않다. |
| 동일 Wi-Fi 로컬 HTTPS | 스마트폰이 신뢰하며 PC LAN 주소가 SAN에 포함된 인증서를 준비한 뒤 기존 3000 서버와 별개로 아래 명령을 사용한다. 키 파일은 프로젝트 밖에 둔다. 기기에서 인증서 경고가 해소된 주소를 사용한다. Windows 방화벽과 Wi-Fi 기기 격리 설정에 따라 접속이 제한될 수 있다. |
| Vercel Preview | 승인된 Preview에서 HTTPS와 모바일 기능을 확인할 수 있다. 배포 보호가 켜진 경우 익명 정적 자원 요청이 차단돼 서비스 워커 설치가 실패할 수 있다. 로컬 Windows SQLite/Python 분석은 개발 서버 전용이며 Preview에서 비보호·표지·정체 합류 근거가 없으면 기존 미확인 또는 구조 안내로 표시된다. 원본 전국 데이터, 로컬 인덱스 및 Windows 가상환경을 배포하지 않는다. |

```powershell
npm run dev -- --hostname 0.0.0.0 --port 3015 --experimental-https --experimental-https-key <key-path> --experimental-https-cert <cert-path>
```

테스트용 구현에서는 외부 터널과 Preview 배포를 실행하지 않았다. [Vercel Functions 런타임](https://vercel.com/docs/functions/runtimes)

## 실제 스마트폰 체크리스트

- [ ] Android Chrome 및 iOS Safari에서 설치 안내, 홈 화면 추가, 아이콘과 standalone 시작 확인.
- [ ] 세로와 가로 전환, Safe Area, 주소창 높이 변화, 브라우저 확대 및 큰 글꼴에서 지도·안내·주행 종료 버튼 확인.
- [ ] 위치 권한 최초 허용·거부·철회·재허용과 낮은 정확도, 화면 잠금, 홈 화면 이동 및 포그라운드 복귀 후 새 위치 확인.
- [ ] Wake Lock 요청·실패·일시 해제·다시 획득과 주행 종료·도착 해제 확인.
- [ ] 실제 한국어 음성 출력, 음량, 음소거, 재탐색 시 이전 음성 취소와 복귀 후 안내 확인.
- [ ] 오프라인 시작, 주행 중 연결 단절과 복구, 새 경로 조회 권한과 업데이트 대기·다음 실행 적용 확인.
- [ ] 실제 도로 검증은 [STEP 17 계획](DEVELOPMENT_PLAN.md#step-17-통합-테스트)에 따라 별도 기록.

## 구현 검증

STEP 16-B 적용 후 Edge에서 Manifest의 standalone 설정, Service Worker 등록, 허용된 캐시 리소스 5종 및 오프라인 대체 화면을 회귀 확인했다. 테마와 지도 패널 크기를 바꿀 때 주행 상태를 유지하는 브라우저 모의 시험은 [Stitch 통합 기록](design/STITCH_INTEGRATION.md)을 참고한다. Android 및 iOS의 실제 홈 화면 설치와 권한 동작은 STEP 17에서 확인한다.

- Node 23개와 Python 11개, ESLint, TypeScript, 프로덕션 빌드가 통과했다.
- Edge에서 앱의 Manifest·서비스 워커 등록과 제어, 네트워크를 차단해 다시 열었을 때 오프라인 문서, 모의 설치 이벤트를 확인했다. 격리된 루프백 테스트 페이지에서 동일 워커의 업데이트 대기, 문서 유지, 다음 실행 활성화와 이전 캐시 삭제를 검증했다.
- 모바일 크기 Edge의 모의 경로와 GPS로 320px 가로 폭과 가로 전환, 경로 탐색·재탐색, 지도 출발지 선택, 음성 중복 방지, 약한 GPS와 오래된 측정, 권한 철회, 네트워크 복구, 단일 위치 감시와 종료·도착 시 해제를 확인했다. Wake Lock은 모의 API로 요청·재요청·해제를 확인했다. 연결 불안정과 API 응답 실패 화면, iOS 사용자 에이전트의 설치 문구도 확인했다. 휴대폰 실제 설치, 기기의 음성 출력, 화면 잠금과 장시간 주행은 체크리스트에 남아 있다.
