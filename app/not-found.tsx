import { RoadEnd } from "@/components/journey";
import { pageLanguage } from "@/lib/metadata";

export async function generateMetadata() {
  return {
    title: (await pageLanguage()) === "fr" ? "Rove · Page introuvable" : "Rove · Page not found",
    robots: { index: false },
  };
}
export default function NotFound() {
  return <RoadEnd />;
}
