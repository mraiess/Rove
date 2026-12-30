import en from "./en.json";
import fr from "./fr.json";

export type Language = "fr" | "en";

// Translate UI copy at the point of display. Never translate arbitrary form
// values, customer notes or identifiers. A language change cannot affect writes.
function messages(language: Language, dictionary: Record<string, string>) {
  const lookup = (key: string) => (Object.hasOwn(dictionary, key) ? dictionary[key] : key);
  function translate(text: string): string {
    const key = text.trim().replace(/\s+/g, " ");
    if (Object.hasOwn(dictionary, key))
      return text.slice(0, text.search(/\S/)) + dictionary[key] + text.slice(text.trimEnd().length);
    if (language === "fr") {
      const inspection = /^(Pickup inspection|Return inspection) · (.+)$/.exec(text);
      if (inspection) return lookup(inspection[1]) + " · " + inspection[2];
      const row = /^Row (\d+) · (.*)$/.exec(text);
      if (row) return "Ligne " + row[1] + " · " + translate(row[2]);
      const plate = /^Plate (.+) is assigned to a different vehicle\.$/.exec(text);
      if (plate) return "La plaque " + plate[1] + " est attribuée à un autre véhicule.";
      const reason =
        /^(Duplicate vehicle-only row for|Overlapping assignment for|Unable to complete your request. Reference) (.+)$/.exec(
          text,
        );
      if (reason) return lookup(reason[1]) + " " + reason[2];
    }
    return text;
  }
  function category(value: string) {
    const key = categoryKey(value);
    return ["Compact", "Sedan", "Van", "City car", "Hatchback"].includes(key) ? lookup(key) : value;
  }
  return Object.assign(translate, { locale: language, category });
}
const languages = { fr: messages("fr", fr), en: messages("en", en) };
export function translator(language: Language) {
  return languages[language];
}

// Match the built-in bilingual suggestions without modifying custom fleet data.
const categories = new Map([
  ["Citadine", "City car"],
  ["Compacte", "Compact"],
  ["Berline", "Sedan"],
  ["Utilitaire", "Van"],
  ["À hayon", "Hatchback"],
]);
export function categoryKey(value: string) {
  return categories.get(value) ?? value;
}
