import type { Language } from "./i18n";
const titles: Record<string, [string, string]> = {
  "/": ["Gestion de location de voitures", "Car rental management"],
  "/app": ["Bureau de location", "Rental desk"],
  "/login": ["Connexion", "Sign in"],
  "/inscription": ["Créer mon agence", "Create agency"],
  "/trip": ["Votre location", "Your trip"],
  "/app/vitrine": ["Vitrine de l’agence", "Agency website"],
};
export function pageTitle(path: string, language: Language) {
  const title = titles[path]?.[language === "fr" ? 0 : 1];
  return title ? "Rove · " + title : undefined;
}
