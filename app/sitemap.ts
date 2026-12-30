import type { MetadataRoute } from "next";
import { pool } from "@/lib/db";
export const dynamic = "force-dynamic";
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { rows } = await pool().query<{ slug: string }>(
    "SELECT slug FROM agency_sites WHERE published ORDER BY slug",
  );
  return ["/", ...rows.map(({ slug }) => "/agences/" + encodeURIComponent(slug))].map((path) => ({
    url: new URL(path, process.env.APP_BASE_URL!).href,
  }));
}
