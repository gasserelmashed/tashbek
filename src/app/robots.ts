import type { MetadataRoute } from "next";

const BASE = process.env.NEXT_PUBLIC_SITE_URL ?? "https://tashbek.example";

// Public tree is indexable; authenticated workspaces never are.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/dashboard", "/messages", "/matches", "/onboarding", "/s/", "/p/", "/i/"] },
    sitemap: `${BASE}/sitemap.xml`,
  };
}
