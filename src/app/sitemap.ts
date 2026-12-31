import type { MetadataRoute } from "next";
import { getDefaultClinicConfig } from "@/lib/clinic-storage";
import { SITE_URL } from "@/lib/seo";

export default function sitemap(): MetadataRoute.Sitemap {
  const config = getDefaultClinicConfig();

  return [
    {
      url: SITE_URL,
      lastModified: config.updatedAt || "2026-12-22T11:35:00+08:00",
      changeFrequency: "weekly",
      priority: 1,
    },
  ];
}
