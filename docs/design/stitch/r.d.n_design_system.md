---
name: "R.D.N Design System"
description: "Calm, high-legibility Korean automotive navigation design system built for novice drivers (rookie Driver Navigation)."
---

## Overview

R.D.N (rookie Driver Navigation) is a specialized Korean automotive navigation web app designed for novice drivers, hesitant drivers ("장롱면허"), and anyone who finds complex intersections, merges, and rapid consecutive turns stressful. Its visual identity balances the precision of modern automotive infotainment with the warmth and clarity of a calm co-pilot: **"빠른 길보다, 운전하기 편한 길. (Drive Easy, Arrive Confidently.)"**

- **Design Style:** Calm, minimal, high-legibility automotive UI. Map-first spatial hierarchy with generous whitespace, crisp 1px borders, and restrained elevation.
- **Strict Constraints:** No excessive gradients, no glassmorphism (`backdrop-blur`), no decorative illustrations, and no unnecessary animations. Color is never the sole indicator of state—every status, route difficulty, and data verification level pairs color with an icon and clear Korean label.

## Colors

The palette anchors trust and focus in **Primary Navy** (`#14263D`) and **Deep Navy** (`#0B1728`), highlights novice-friendly routes in **Easy Green** (`#16A36A`) with soft **Light Green** (`#E8F7EF`) containers, and distinguishes standard routes in **Route Blue** (`#3478F6`). **Warning Amber** (`#F59E0B`) and **Critical Red** (`#DC2626`) are reserved strictly for advance preparation cues and critical alerts.

```yaml
colors:
  primary-navy: "#14263D"
  deep-navy: "#0B1728"
  easy-green: "#16A36A"
  light-green: "#E8F7EF"
  on-light-green: "#005232"
  easy-green-accessible: "#006D44"
  on-easy-green-accessible: "#FFFFFF"
  route-blue: "#3478F6"
  route-blue-container: "#EEF0FF"
  on-route-blue-container: "#002C6F"
  secondary-text: "#64748B"
  neutral-text-muted: "#505F76"
  border: "#E2E8F0"
  warning-amber: "#F59E0B"
  warning-container: "#FFEEDE"
  on-warning-container: "#472A00"
  critical-red: "#DC2626"
  error-container: "#FFEDEA"
  on-error-container: "#690005"
  map-canvas: "#EEF2F6"
  map-road-major: "#FFFFFF"
  map-road-highway: "#FDE68A"
  map-park: "#DCFCE7"
  map-water: "#DBEAFE"
  light:
    primary: "#14263D"
    on-primary: "#FFFFFF"
    secondary: "#006D44"
    on-secondary: "#FFFFFF"
    background: "#F5F7FA"
    on-background: "#172435"
    surface: "#FFFFFF"
    on-surface: "#172435"
    surface-container: "#F5F7FA"
    surface-container-low: "#FFFFFF"
    surface-container-high: "#E2E8F0"
    outline: "#CBD5E1"
    outline-variant: "#E2E8F0"
  dark:
    primary: "#D4E3FF"
    on-primary: "#0B1728"
    secondary: "#62DD9E"
    on-secondary: "#002111"
    background: "#0B1728"
    on-background: "#F5F7FA"
    surface: "#14263D"
    on-surface: "#FFFFFF"
    surface-container: "#203149"
    surface-container-low: "#14263D"
    surface-container-high: "#374860"
    outline: "#4E5F79"
    outline-variant: "#374860"
    surface-elevated: "#1C3048"
    text-primary: "#E2E8F0"
    text-secondary: "#A8B5C7"
    text-muted: "#94A3B8"
    border: "#304258"
    recommended-surface: "#12382F"
    warning-surface: "#352B1B"
    critical-surface: "#3A2028"
    route-blue-surface: "#162C4D"
    map-canvas: "#0E1B2E"
```

## Typography

All text uses **Noto Sans KR** (Google Fonts) for crisp Korean Hangul legibility and clear weight hierarchy, with `tabular-nums` applied to all distances, durations, scores, and speeds. During active driving, the next-maneuver distance scales to `52px` (`nav-distance`) and primary maneuver instruction to `26px` (`nav-maneuver`) for instant glanceability.

```yaml
typography:
  nav-distance:
    fontFamily: "Noto Sans KR"
    fontSize: 52px
    fontWeight: 700
    lineHeight: 56px
    letterSpacing: -1px
  nav-distance-mobile:
    fontFamily: "Noto Sans KR"
    fontSize: 32px
    fontWeight: 700
    lineHeight: 36px
    letterSpacing: -0.5px
  nav-maneuver:
    fontFamily: "Noto Sans KR"
    fontSize: 26px
    fontWeight: 700
    lineHeight: 32px
    letterSpacing: -0.4px
  display-sm:
    fontFamily: "Noto Sans KR"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 36px
    letterSpacing: -0.5px
  headline-md:
    fontFamily: "Noto Sans KR"
    fontSize: 22px
    fontWeight: 700
    lineHeight: 30px
    letterSpacing: -0.3px
  headline-sm:
    fontFamily: "Noto Sans KR"
    fontSize: 20px
    fontWeight: 700
    lineHeight: 28px
    letterSpacing: -0.2px
  title-lg:
    fontFamily: "Noto Sans KR"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: -0.2px
  title-md:
    fontFamily: "Noto Sans KR"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 22px
    letterSpacing: -0.1px
  body-lg:
    fontFamily: "Noto Sans KR"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  body-md:
    fontFamily: "Noto Sans KR"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Noto Sans KR"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Noto Sans KR"
    fontSize: 15px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0px
  label-md:
    fontFamily: "Noto Sans KR"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0px
  label-sm:
    fontFamily: "Noto Sans KR"
    fontSize: 11px
    fontWeight: 500
    lineHeight: 14px
    letterSpacing: 0px
```

## Layout & Spacing

Mobile-first responsive layout anchored on a `390 × 844px` viewport with a strict **8px spacing grid** (4px half-step for micro-alignments). On mobile, the interactive map occupies the full viewport while search, route comparison, and detail panels live in an elevated Bottom Sheet or focused full-screen sheet with Safe Area padding. All primary touch targets (buttons, map controls, route cards) maintain a minimum `48px` height/width for reliable one-handed or parked vehicle operation. On desktop (`1440 × 900`), the layout expands to a Split View with a left analysis/search panel and right full-bleed map.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  page-margin: 16px
  touch-target: 48px
```

## Elevation & Depth

Hierarchy relies on crisp `1px` borders (`#E2E8F0`), high-contrast surface stepping (`#F5F7FA` canvas vs `#FFFFFF` cards), and restrained ambient shadows on floating map controls and Bottom Sheets (`0 4px 16px rgba(11, 23, 40, 0.08)`). No glassmorphism or heavy drop shadows.

## Shapes

Friendly yet structured automotive geometry with `12px–20px` rounded corners on cards, inputs, and bottom sheets, and pill (`9999px`) shapes for status badges and floating map controls.

```yaml
rounded:
  sm: 8px
  DEFAULT: 12px
  md: 12px
  lg: 16px
  xl: 20px
  full: 9999px
```

## Motion & Micro-interaction

Motion is crisp, predictable, and strictly restrained—no decorative loops or bouncy springs. State transitions complete in `120ms`, and bottom sheets settle smoothly in `240ms`.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  sheet-enter:
    duration: 240ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  sheet-exit:
    duration: 180ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

- **Tone of Voice:** Calm, reassuring, concise, and practical Korean ("초보운전자를 위한, 초보운전자에 의한 내비게이션"). Avoids alarmist safety claims or robotic jargon.
- **Difficulty Framing:** Driving difficulty (`0~100점`, lower is easier: `<35 쉬움`, `35~64 보통`, `>=65 어려움`) describes driving workload and preparation margin—never framed as a guarantee of accident safety.
- **Data Verification Transparency:** Explicitly distinguishes `확인됨`, `일부 확인됨`, `미확인`, `갱신 필요`, and `조회 실패`. Unverified data is never shown as `0건` or normal.
- **Action Labels:** Clear outcome-driven Korean verbs (`편한 길 찾기`, `이 경로로 주행 시작`, `경로 상세 보기`, `주행 종료`).

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Searchbar** → `@components/searchbar.html` — `searchbar-standard`, `searchbar-with-suggestions`
- **Typography** → `@components/typography.html` — `typography-display`, `typography-body`, `typography-label`
