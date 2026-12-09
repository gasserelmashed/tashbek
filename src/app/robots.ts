import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/supabase/env";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/auth/", "/ar/admin", "/en/admin", "/ar/settings", "/en/settings", "/ar/dashboard", "/en/dashboard"] },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
