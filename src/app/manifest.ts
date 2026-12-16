import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "تشبيك · Tashbek",
    short_name: "تشبيك",
    description: "نشبّك شركتك الناشئة بالفرصة الصح. We connect your startup with the right opportunity.",
    start_url: "/ar",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#0a0a0a",
    icons: [
      { src: "/icon.svg", type: "image/svg+xml", sizes: "any" },
      { src: "/apple-icon.png", type: "image/png", sizes: "180x180" },
    ],
  };
}
