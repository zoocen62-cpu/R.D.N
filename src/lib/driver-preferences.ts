export const burdenOptions = [
  { id: "uturn", label: "유턴 부담" },
  { id: "left", label: "좌회전 부담" },
  { id: "consecutive", label: "연속 회전 부담" },
  { id: "intersection", label: "복잡한 교차로 부담" },
  { id: "merge", label: "합류 및 분기 부담" },
  { id: "unprotected", label: "비보호 좌회전 부담" },
  { id: "highway", label: "고속도로 부담" },
] as const;

export const defaultPreferences = {
  uturn: "높음", left: "보통", consecutive: "보통", intersection: "높음", merge: "보통",
  unprotected: "높음", highway: "보통", extraMinutes: 10,
} as const satisfies Record<string, string | number>;

export type Preferences = {
  [key in (typeof burdenOptions)[number]["id"]]: "낮음" | "보통" | "높음";
} & { extraMinutes: number };
