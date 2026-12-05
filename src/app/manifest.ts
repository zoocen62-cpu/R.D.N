import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "R.D.N",
    short_name: "R.D.N",
    description: "Rookie Driver Navigation. 빠른 길보다, 운전하기 편한 길.",
    lang: "ko",
    start_url: "/",
    scope: "/",
    display: "standalone",
    theme_color: "#0b1422",
    background_color: "#0b1422",
    icons: [
      { src: "/pwa/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/pwa/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/pwa/icon-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
