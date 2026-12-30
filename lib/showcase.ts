import type { Terms } from "./money";
import type { Vehicle } from "./types";
export const services = [
  "Livraison à l’aéroport",
  "Livraison en ville",
  "Location longue durée",
  "Siège enfant",
  "Conducteur supplémentaire",
  "Assistance 24 h/24",
] as const;
export const gearboxes = ["Automatique", "Manuelle"] as const;
export const themes = ["Indigo", "Émeraude", "Terracotta"] as const;
export type Profile = {
  name: string;
  city: string;
  description: string;
  phone: string;
  email: string;
  currency: Terms["currency"];
  services: (typeof services)[number][];
  theme: (typeof themes)[number];
};
export type Offer = {
  vehicle: string;
  rate: number | null;
  gearbox: (typeof gearboxes)[number] | "";
  seats: number | null;
  photo: string | null;
};
export type Site = Profile & { offers: Offer[]; slug: string; revision: number; published: boolean };
export type EditorData = {
  actor: string;
  site: Site;
  cars: Pick<Vehicle, "id" | "model" | "category" | "plate" | "picture" | "photoId">[];
};
export type DisplayCar = Pick<Offer, "rate" | "gearbox" | "seats"> &
  Pick<Vehicle, "model" | "category" | "picture"> & { image: string | null };
export type Catalogue = Profile & { cars: DisplayCar[] };

// Explicit projection shared by the private preview and public page.
// Never pass the source record or its vehicle key to a visitor.
export function catalogue(
  site: Site,
  cars: Omit<EditorData["cars"][number], "plate" | "photoId">[],
  preview = false,
): Catalogue {
  const { name, city, description, phone, email, currency, services, theme } = site;
  const models = new Map(cars.map((c) => [c.id, c]));
  return {
    name,
    city,
    description,
    phone,
    email,
    currency,
    services,
    theme,
    cars: site.offers.flatMap((o) => {
      const car = models.get(o.vehicle);
      if (!car) return [];
      return [
        {
          model: car.model,
          category: car.category,
          picture: car.picture,
          gearbox: o.gearbox,
          seats: o.seats,
          rate: o.rate,
          image: !o.photo
            ? null
            : preview
              ? "/api/v1/catalogue-image?id=" + o.photo
              : "/agences/" + site.slug + "/photos/" + o.photo,
        },
      ];
    }),
  };
}
export const sampleSite: Catalogue = {
  name: "Atlas Rentals",
  city: "Casablanca",
  theme: "Indigo",
  phone: "",
  email: "",
  description:
    "De la citadine au SUV, choisissez votre voiture pour un week-end en ville ou une escapade sur la côte.",
  currency: "MAD",
  services: ["Livraison à l’aéroport", "Location longue durée", "Siège enfant"],
  cars: [
    {
      model: "Renault Clio",
      category: "Citadine",
      gearbox: "Manuelle",
      seats: 5,
      rate: 25000,
      picture: 2,
      image: null,
    },
    {
      model: "Volkswagen Golf",
      category: "Compacte",
      gearbox: "Automatique",
      seats: 5,
      rate: 40000,
      picture: 0,
      image: null,
    },
    {
      model: "Dacia Duster",
      category: "SUV",
      gearbox: "Manuelle",
      seats: 5,
      rate: 45000,
      picture: 1,
      image: null,
    },
    {
      model: "Toyota Corolla",
      category: "Berline",
      gearbox: "Automatique",
      seats: 5,
      rate: 38000,
      picture: 3,
      image: null,
    },
    {
      model: "Peugeot 208",
      category: "Citadine",
      gearbox: "Automatique",
      seats: 5,
      rate: 30000,
      picture: 4,
      image: null,
    },
    {
      model: "Hyundai Tucson",
      category: "SUV",
      gearbox: "Automatique",
      seats: 5,
      rate: 60000,
      picture: 6,
      image: null,
    },
  ],
};
