import { pageLanguage } from "@/lib/metadata";
import { translator } from "@/lib/i18n";
import { notFound } from "next/navigation";
import { cache } from "react";
import { transaction } from "@/lib/db";
import { readCatalogue } from "@/lib/publication";
import { sampleSite } from "@/lib/showcase";
import { AgencyPage } from "@/components/public/agency";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ slug: string }> };
const getSite = cache(async (slug: string) => {
  if (slug === "exemple") return sampleSite;
  const page = await transaction((db) => readCatalogue(db, slug));
  if (!page) notFound();
  return page;
});
export async function generateMetadata({ params }: Props) {
  const { slug } = await params;
  const site = await getSite(slug);
  const tr = translator(await pageLanguage());
  const metadata = {
    title: site.name + " · " + tr("Location de voitures à") + " " + site.city,
    description:
      (slug === "exemple" ? tr(site.description) : site.description) ||
      (tr.locale === "fr"
        ? "Consultez le catalogue de " + site.name + " et demandez un devis."
        : "Browse the fleet at " + site.name + " and request a quote."),
  };
  const url = "/agences/" + encodeURIComponent(slug);
  return {
    ...metadata,
    alternates: { canonical: url },
    openGraph: { ...metadata, url },
    robots: { index: slug !== "exemple" },
  };
}
export default async function Page({ params }: Props) {
  const { slug } = await params;
  return <AgencyPage site={await getSite(slug)} sample={slug === "exemple"} />;
}
