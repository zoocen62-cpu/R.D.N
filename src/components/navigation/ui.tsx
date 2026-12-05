import type { ButtonHTMLAttributes, ReactNode } from "react";

const icons = {
  logo: "M5 19 10 5l3 9 6-3-3 8M5 19h11",
  route: "M5 6h10a4 4 0 0 1 0 8H9a3 3 0 1 0 0 6h10M5 3v6m-3-3h6m8 11 3 3-3 3",
  pin: "M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Zm-5 0a3 3 0 1 0-6 0 3 3 0 0 0 6 0Z",
  origin: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-5a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z",
  locate: "M12 2v3m0 14v3M2 12h3m14 0h3M12 19a7 7 0 1 0 0-14 7 7 0 0 0 0 14Zm0-4a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z",
  settings: "M4 6h16M4 12h16M4 18h16M8 3v6m8 0v6m-5 0v6",
  compare: "M4 6h16M4 12h12M4 18h8",
  map: "m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3V6Zm6-3v15m6-12v15",
  right: "M5 20v-8a4 4 0 0 1 4-4h10m-5-5 5 5-5 5",
  left: "M19 20v-8a4 4 0 0 0-4-4H5m5-5L5 8l5 5",
  straight: "M12 21V4m-6 6 6-6 6 6",
  back: "m13 5-7 7 7 7M6 12h14",
  warning: "M10.4 4 2.6 18a1.3 1.3 0 0 0 1.1 2h16.6a1.3 1.3 0 0 0 1.1-2L13.6 4a1.8 1.8 0 0 0-3.2 0ZM12 9v4m0 3v.1",
  sun: "M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19m0-14-1.5 1.5m-11 11L5 19m12-7a5 5 0 1 0-10 0 5 5 0 0 0 10 0Z",
  check: "m5 12 4 4L19 6",
  swap: "M7 20V4m-4 4 4-4 4 4m6-4v16m-4-4 4 4 4-4",
  navigation: "m12 3 8 17-8-4-8 4 8-17Z",
} as const;

export function Icon({ name, size = 20 }: { name: keyof typeof icons; size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d={icons[name]} />
    </svg>
  );
}

export function Button({
  variant = "secondary", className = "", ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "quiet" }) {
  return <button type="button" className={`ui-button button-${variant} ${className}`} {...props} />;
}

export function ExampleBadge() {
  return <span className="example-badge"><span aria-hidden="true" />예시 데이터</span>;
}

export function Metric({ label, children }: { label: string; children: ReactNode }) {
  return <div className="metric"><dt>{label}</dt><dd>{children}</dd></div>;
}
