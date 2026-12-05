# R.D.N — STEP 11: Design Tokens Reference

> **토큰 상태 구분**: `확정` (`DESIGN.md` / `tailwind.config.js` 기존 확정값) · `추출` (기존 화면 HTML에서 추출한 값) · `제안` (개발 인계용 표준화 제안값) · `QA필요` (STEP 12 확인 대상)

---

## 1. Markdown Token Table

### A. Brand & Semantic Color Tokens
| Token Name | Light Value | Dark Value | Status | Usage |
| :--- | :--- | :--- | :--- | :--- |
| `primary-navy` | `#14263D` | `#14263D` | 확정 | 브랜드 기본, 주간 Primary CTA, 야간 Surface/배너 |
| `deep-navy` | `#0B1728` | `#0B1728` | 확정 | 주간 Zone A 보조 배너, 야간 Background |
| `easy-green` | `#16A36A` | `#16A36A` | 확정 | 추천 경로 폴리라인·선택 테두리·아이콘 |
| `easy-green-accessible` | `#006D44` | `#006D44` | 확정 | 흰색 텍스트(`#FFFFFF`) 대비용 Primary Green CTA |
| `light-green` / `dark-recommended-surface` | `#E8F7EF` | `#12382F` | 확정 | 추천 경로/성공 배지·배너 표면 |
| `on-light-green` / `dark-secondary` | `#005232` | `#62DD9E` | 확정 | 추천 표면 위 고대비 텍스트·아이콘 |
| `route-blue` | `#3478F6` | `#3478F6` | 확정 | 일반 추천 경로, 현재 위치 헤딩 콘, Focus 링 |
| `route-blue-container` / `dark-route-blue-surface` | `#EEF0FF` | `#162C4D` | 확정 | 일반 추천 배지/안내 표면 |
| `background` | `#F5F7FA` | `#0B1728` | 확정 | 앱 최하위 배경 |
| `surface` | `#FFFFFF` | `#14263D` | 확정 | 카드, 헤더, Bottom Sheet 기본 표면 |
| `surface-elevated` | `#FFFFFF` | `#1C3048` | 확정 | 야간 상향 카드/컨트롤 표면 |
| `text-primary` | `#172435` | `#E2E8F0` | 확정 | 기본 제목·본문 텍스트 |
| `text-secondary` | `#64748B` | `#A8B5C7` | 확정 | 보조 설명·메타데이터 |
| `text-muted` | `#505F76` | `#94A3B8` | 확정 | 컨테이너 위 저채도 텍스트·도로 라벨 |
| `border` | `#E2E8F0` | `#304258` | 확정 | 1px 경계선·구분선 |
| `warning-amber` | `#F59E0B` | `#F59E0B` | 확정 | 주의 안내, 조기 준비, 일부 확인됨 |
| `warning-container` / `dark-warning-surface` | `#FFEEDE` | `#352B1B` | 확정 | 주의 배너·배지 표면 |
| `critical-red` | `#DC2626` | `#DC2626` | 확정 | 제한속도, 어려움 등급, 주행 종료/오류 |
| `error-container` / `dark-critical-surface` | `#FFEDEA` | `#3A2028` | 확정 | 오류·경고 표면 |
| `map-canvas` | `#EEF2F6` | `#0E1B2E` | 확정 | 지도 컨테이너 배경 |

### B. Typography, Spacing, Radius & Motion Tokens
| Category | Token Name | Value | Status |
| :--- | :--- | :--- | :--- |
| Typography | `nav-distance` / `nav-distance-mobile` | `52px/56px (700)` / `32px/36px (700)` | 확정 |
| Typography | `nav-maneuver` / `display-sm` | `26px/32px (700)` / `28px/36px (700)` | 확정 |
| Typography | `headline-md` / `headline-sm` | `22px/30px (700)` / `20px/28px (700)` | 확정 |
| Typography | `title-lg` / `title-md` | `18px/24px (600)` / `16px/22px (600)` | 확정 |
| Typography | `body-lg` / `body-md` / `body-sm` | `16px/24px (400)` / `14px/20px (400)` / `13px/18px (400)` | 확정 |
| Typography | `label-lg` / `label-md` / `label-sm` | `15px/20px (600)` / `12px/16px (600)` / `11px/14px (500)` | 확정 |
| Spacing | `gutter-xs` ~ `gutter-xl`, `page-margin` | `4px, 8px, 16px, 24px, 32px`, `16px` | 확정 |
| Touch Target | `touch-target` | `48px` (최소 `48×48px`) | 확정 |
| Radius | `sm / md / lg / xl / full` | `8px / 12px / 16px / 20px / 9999px` | 확정 |
| Breakpoints | `mobile / large-mobile / tablet / desktop` | `390px / 430px / 768px / 1024px / 1440px` | 추출·제안 |

---

## 2. JSON Design Tokens (개발 참고용)

```json
{
  "brand": {
    "name": "R.D.N",
    "fullName": "rookie Driver Navigation",
    "primaryNavy": "#14263D",
    "deepNavy": "#0B1728",
    "easyGreen": "#16A36A",
    "routeBlue": "#3478F6"
  },
  "theme": {
    "light": {
      "background": "#F5F7FA",
      "surface": "#FFFFFF",
      "textPrimary": "#172435",
      "textSecondary": "#64748B",
      "textMuted": "#505F76",
      "border": "#E2E8F0",
      "recommendedSurface": "#E8F7EF",
      "warningSurface": "#FFEEDE",
      "criticalSurface": "#FFEDEA"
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
      "warningSurface": "#352B1B",
      "criticalSurface": "#3A2028"
    }
  },
  "spacing": {
    "xs": "4px",
    "sm": "8px",
    "md": "16px",
    "lg": "24px",
    "xl": "32px",
    "touchTarget": "48px"
  },
  "radius": {
    "sm": "8px",
    "md": "12px",
    "lg": "16px",
    "xl": "20px",
    "full": "9999px"
  }
}
```

---

## 3. CSS Custom Properties (개발 참고용)

```css
:root {
  --rdn-bg: #F5F7FA;
  --rdn-surface: #FFFFFF;
  --rdn-surface-elevated: #FFFFFF;
  --rdn-text-primary: #172435;
  --rdn-text-secondary: #64748B;
  --rdn-text-muted: #505F76;
  --rdn-border: #E2E8F0;
  --rdn-brand-primary: #14263D;
  --rdn-recommended: #16A36A;
  --rdn-recommended-surface: #E8F7EF;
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

---

## 4. TypeScript Token Reference & Tailwind Mapping (개발 참고용)

```ts
export const RDN_DIFFICULTY_THRESHOLDS = {
  EASY_MAX: 35,     // 0 <= score < 35: 쉬움
  MODERATE_MAX: 65, // 35 <= score < 65: 보통
  // >= 65: 어려움
} as const;

export const RDN_ACTION_MARGIN_TIERS = [
  'UNDER_200M',
  'M200_TO_400',
  'M400_TO_800',
  'OVER_800M',
] as const;
```

- **Tailwind Theme Mapping**: 기존 `/workspace/tailwind.config.js`에 `darkMode: 'class'`와 모든 시맨틱 컬러·타이포·간격·모션 토큰이 정의되어 있습니다. 실제 Next.js 저장소의 Tailwind 버전(v3/v4) 확인 후 점진적으로 매핑하세요.
