import { cookies } from "next/headers";
import { pageTitle } from "./page-titles";

export async function pageLanguage() {
  return (await cookies()).get("rove-language")?.value === "en" ? "en" : "fr";
}
export async function interfaceMetadata(path: string) {
  const language = await pageLanguage();
  return {
    title: pageTitle(path, language),
    description:
      language === "en"
        ? "Calendar, bookings, deposits and vehicle inspections for car rental agencies."
        : "Planning, réservations, cautions et états des lieux pour les agences de location de voitures.",
    ...(path.startsWith("/app") || path === "/trip" ? { robots: { index: false, follow: false } } : {}),
  };
}
