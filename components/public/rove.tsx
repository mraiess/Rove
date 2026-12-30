"use client";
import { useText, PreferencesBar } from "@/components/appearance";

import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { useEffect, useState, useRef } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  Camera,
  CarFront,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Globe,
  Menu,
  Play,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { Brand, Thumb } from "../identity";
import { post } from "@/lib/client";
import "./rove.css";

const samples = [
  {
    car: "Volkswagen Golf",
    picture: 0,
    category: "Compacte",
    name: "Youssef Amrani",
    start: 0,
    end: 2,
    status: 0,
    deposit: 1500,
  },
  {
    car: "Dacia Duster",
    picture: 1,
    category: "SUV",
    name: "Sarah Martin",
    start: 2,
    end: 5,
    status: 1,
    deposit: 2000,
  },
  {
    car: "Renault Clio",
    picture: 2,
    category: "Citadine",
    name: "Adam El Fassi",
    start: 1,
    end: 3,
    status: 0,
    deposit: 1200,
  },
  {
    car: "Toyota Corolla",
    picture: 3,
    category: "Berline",
    name: "Omar Tazi",
    start: 3,
    end: 6,
    status: 2,
    deposit: 1800,
  },
];
const statuses = ["En location", "Confirmée", "En option"];
const days = ["Lun.", "Mar.", "Mer.", "Jeu.", "Ven.", "Sam.", "Dim."];
const tabs = [
  ["Planning", CalendarDays],
  ["Flotte", CarFront],
  ["Cautions", Wallet],
] as const;
const features = [
  [
    CalendarDays,
    "Planning partagé",
    "Vérifiez les disponibilités pour toute la durée de la location, temps de nettoyage compris.",
  ],
  [
    ClipboardList,
    "Devis et réservations",
    "Proposez plusieurs modèles. Le client compare les conditions et accepte l’offre de son choix.",
  ],
  [
    Camera,
    "États des lieux photo",
    "Photographiez chaque face au départ et au retour. Comparez les deux séries sur votre téléphone.",
  ],
  [
    Wallet,
    "Suivi des cautions",
    "Distinguez les sommes à encaisser, à restituer et les retenues à valider par le responsable.",
  ],
  [
    Users,
    "Gestion de l’équipe",
    "Répartissez les remises de clés, retrouvez les tâches sans responsable et repérez les retards.",
  ],
  [
    CarFront,
    "Espace locataire",
    "Un lien privé et un code permettent au client de retrouver son dossier et de demander une prolongation.",
  ],
] as const;
const faq = [
  [
    "Comment démarrer avec mes véhicules ?",
    "Créez votre agence, choisissez son fuseau horaire et ajoutez votre premier véhicule. Vous pouvez aussi importer votre flotte depuis un fichier CSV et vérifier les données avant de valider.",
  ],
  [
    "Que voient les visiteurs de ma vitrine ?",
    "Uniquement les coordonnées, les services et les véhicules que vous publiez. Vos réservations, les plaques enregistrées dans le logiciel et les photos d’inspection restent privées. Choisissez des visuels commerciaux adaptés.",
  ],
  [
    "Une demande de devis bloque-t-elle une voiture ?",
    "Non. Le visiteur prépare un message avec le modèle et les dates souhaités, puis vous le transmet. Vous vérifiez le planning et décidez de poser une option ou de confirmer la réservation.",
  ],
  [
    "Le logiciel encaisse-t-il les paiements ?",
    "Les encaissements et remboursements se font auprès de votre agence. Vous enregistrez ensuite chaque opération dans Rove pour suivre les soldes et les cautions.",
  ],
  [
    "Dans quelle langue est disponible Rove ?",
    "Les vitrines, le bureau et l’espace locataire sont disponibles en français et en anglais. Les textes saisis par votre agence restent dans leur langue d’origine.",
  ],
];

function PlannerPreview() {
  const tr = useText();

  const [tab, show] = useState(0);
  const [selected, pick] = useState<number>();
  const [week, change] = useState(0);
  const first = 7 + 7 * week;
  const schedule = samples.map((r, i) => {
    if (!week) return r;
    const shift = week === 1 ? [3, 0, 4, 1] : [2, 3, 0, 1];
    return {
      ...r,
      name: samples[(i + week) % samples.length].name,
      status: (r.status + week) % 3,
      start: shift[i],
      end: shift[i] + 2,
    };
  });
  const detail = selected === undefined ? undefined : schedule[selected];
  return (
    <section
      className="rove-window"
      id="apercu"
      aria-label={tr("Aperçu interactif avec des exemples fictifs")}
    >
      <div className="mini-head">
        <Brand />
        <div className="mini-tabs">
          {tabs.map(([name, Icon], i) => (
            <button
              key={name}
              aria-pressed={tab === i}
              onClick={() => {
                show(i);
                pick(undefined);
              }}
            >
              <Icon />
              {tr(name)}
            </button>
          ))}
        </div>
        <span className="mini-user">
          <b>AK</b> Atlas Rentals
        </span>
      </div>
      <div className="mini-body">
        <div className="mini-line">
          <h2>
            {[tr("Planning de la flotte"), tr("Parc automobile"), tr("Suivi des cautions")][tab]}
          </h2>
          <div className="mini-date">
            <button
              aria-label={tr("Semaine précédente")}
              disabled={week === 0}
              onClick={() => change(week - 1)}
            >
              <ChevronLeft />
            </button>
            <span aria-live="polite" data-period={first + " – " + (first + 6)}>
              {first} – {first + 6} {tr("juin 2027")}
            </span>
            <button
              aria-label={tr("Semaine suivante")}
              disabled={week === 2}
              onClick={() => change(week + 1)}
            >
              <ChevronRight />
            </button>
          </div>
        </div>
        <div className="mini-table">
          <div className="mini-row">
            <span>{tr("Véhicules")}</span>
            {tab === 0 ? (
              <div className="mini-days">
                {days.map((day, i) => (
                  <span key={day} className={i === 2 ? "selected-day" : ""}>
                    {tr(day)}
                    <b>{first + i}</b>
                  </span>
                ))}
              </div>
            ) : (
              <div className="mini-record">
                <span>{tab === 1 ? tr("Catégorie") : tr("Locataire")}</span>
                <span>{tab === 1 ? tr("Départ prévu") : tr("Caution prévue")}</span>
                <span>{tr("Réservation")}</span>
              </div>
            )}
          </div>
          {schedule.map((r, i) => {
            const start = r.start + first,
              end = r.end + first;
            return (
              <button
                className="mini-row"
                key={r.car}
                aria-expanded={selected === i}
                onClick={() => pick(selected === i ? undefined : i)}
              >
                <span className="mini-car">
                  <Thumb vehicle={r} />
                  <strong>{r.car}</strong>
                </span>
                {tab === 0 ? (
                  <span className="mini-road">
                    <span
                      className={"mini-pill variant" + r.status}
                      style={{ gridColumn: r.start + 1 + " / " + (r.end + 2) }}
                    >
                      <strong>{r.name}</strong>
                      <span>{tr(statuses[r.status])}</span>
                    </span>
                  </span>
                ) : (
                  <span className="mini-record">
                    <span>{tab === 1 ? tr(r.category) : r.name}</span>
                    <span>{tab === 1 ? start + tr(" juin") : r.deposit + " MAD"}</span>
                    <span className={"variant" + r.status}>{tr(statuses[r.status])}</span>
                  </span>
                )}
                <span className="visually-hidden">
                  {tr("Du")} {start} {tr("au")} {end} {tr("juin")}
                </span>
              </button>
            );
          })}
        </div>
        <div className="mini-help" aria-live="polite">
          {detail ? (
            <>
              <strong>{detail.car}</strong>
              <span>
                {tr("Du")} {first + detail.start} {tr("au")} {first + detail.end}{" "}
                {tr("juin · Caution de")} {detail.deposit} MAD
              </span>
              <button aria-label={tr("Fermer le détail")} onClick={() => pick(undefined)}>
                <X />
              </button>
            </>
          ) : (
            <>
              {tr(
                "Aperçu interactif · Sélectionnez un véhicule pour voir un exemple de réservation.",
              )}
            </>
          )}
        </div>
      </div>
    </section>
  );
}

export function Showroom({ demo, connected }: { demo: boolean; connected: boolean }) {
  const tr = useText();

  const router = useRouter();
  const menuButton = useRef<HTMLButtonElement>(null);
  const [menu, toggle] = useState(false);
  const [busy, wait] = useState(false);
  const [error, warn] = useState(false);
  useEffect(() => {
    const hash = location.hash;
    if (hash.startsWith("#invite=") || hash === "#overview") location.replace("/app" + hash);
  }, []);
  useEffect(() => {
    if (!menu) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        toggle(false);
        menuButton.current?.focus();
      }
    };
    const outside = (event: Event) => {
      if (event.target instanceof Element && !event.target.closest("#sections,.lp-menu"))
        toggle(false);
    };
    document.getElementById("sections")?.querySelector("a")?.focus();
    document.addEventListener("keydown", close);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    return () => {
      document.removeEventListener("keydown", close);
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
    };
  }, [menu]);
  async function tryDemo() {
    wait(true);
    warn(false);
    try {
      await post("demo");
      router.push("/app");
    } catch {
      warn(true);
      wait(false);
    }
  }
  const enter = connected ? (
    <Link prefetch={false} className="lp-main" href="/app">
      {tr("Mon espace")} <ArrowRight />
    </Link>
  ) : (
    <Link prefetch={false} className="lp-main" href="/inscription">
      {tr("Créer mon agence")} <ArrowRight />
    </Link>
  );
  return (
    <div className="rove-public">
      <button className="skip-content" onClick={() => document.querySelector("main")?.focus()}>
        {tr("Skip to content")}
      </button>
      <header className="lp-bar lp-width">
        <Link prefetch={false} aria-label="Accueil Rove" href="/">
          <Brand />
        </Link>
        <nav
          aria-label={tr("Navigation principale")}
          id="sections"
          className={menu ? "expanded" : ""}
        >
          {[
            ["fonctionnalites", "Fonctionnalités"],
            ["vitrine", "Vitrine agence"],
            ["faq", "Questions fréquentes"],
          ].map(([id, title]) => (
            <a key={id} href={"#" + id} onClick={() => toggle(false)}>
              {tr(title)}
            </a>
          ))}
          <Link prefetch={false} className="lp-mobile" href={connected ? "/inscription" : "/login"}>
            {connected ? tr("Créer une agence") : tr("Connexion")}
          </Link>
        </nav>
        <div className="lp-actions">
          <PreferencesBar />
          <Link prefetch={false} className="lp-login" href={connected ? "/inscription" : "/login"}>
            {connected ? tr("Créer une agence") : tr("Connexion")}
          </Link>
          {enter}
          <button
            ref={menuButton}
            className="lp-menu"
            aria-label={menu ? tr("Fermer le menu") : tr("Ouvrir le menu")}
            aria-expanded={menu}
            aria-controls="sections"
            onClick={() => toggle(!menu)}
          >
            {menu ? <X /> : <Menu />}
          </button>
        </div>
      </header>
      <main tabIndex={-1}>
        <section className="lp-hero">
          <div className="lp-scenery">
            <Image src="/horizon.png" sizes="100vw" alt="" fill preload fetchPriority="high" />
          </div>
          <div className="lp-intro">
            <span className="journey-line" aria-hidden />
            <h1>
              {tr("Votre agence de location")} <br />
              <em>
                {tr.locale === "fr" && <>de voitures </>}
                <span>{tr("en un coup d’œil.")}</span>
              </em>
            </h1>
            <p>
              {tr(
                "Gérez votre flotte, vos réservations et vos cautions. Réalisez vos états des lieux en photos, du départ au retour.",
              )}
            </p>
            <div className="lp-buttons">
              {enter}
              {!connected && demo ? (
                <button disabled={busy} className="lp-alt" onClick={tryDemo}>
                  <Play />
                  {busy ? tr("Ouverture…") : tr("Essayer la démo")}
                </button>
              ) : (
                <a className="lp-alt" href="#apercu">
                  <Play />
                  {tr("Explorer le planning")}
                </a>
              )}
            </div>
            {error && (
              <p role="alert" className="error">
                {tr("La démo est indisponible. Réessayez ou explorez le planning ci-dessous.")}
              </p>
            )}
          </div>
          <PlannerPreview />
        </section>
        <section id="fonctionnalites" className="lp-features lp-width">
          <span className="lp-label">{tr("Fonctionnalités")}</span>
          <h2>{tr("Du premier devis à la remise des clés.")}</h2>
          <div>
            {features.map(([Icon, title, copy]) => (
              <article key={title}>
                <i>
                  <Icon />
                </i>
                <h3>{tr(title)}</h3>
                <p>{tr(copy)}</p>
              </article>
            ))}
          </div>
        </section>
        <section id="vitrine" className="lp-store">
          <div className="lp-width">
            <div>
              <span className="lp-label">
                <Globe />
                {tr("Vitrine agence")}
              </span>
              <h2>{tr("Votre flotte a sa propre adresse.")}</h2>
              <p>
                {tr(
                  "Choisissez vos véhicules, vos photos et vos tarifs. Partagez un lien pour que vos clients puissent explorer votre catalogue et vous demander un devis.",
                )}
              </p>
              <Link prefetch={false} href="/agences/exemple" className="lp-main">
                {tr("Voir une vitrine")} <ArrowUpRight />
              </Link>
            </div>
            <Link
              className="lp-poster"
              href="/agences/exemple"
              aria-label={tr("Atlas Rentals · Casablanca, explorer la vitrine fictive")}
            >
              <Image
                src="/route.png"
                width={900}
                height={600}
                sizes="(max-width:760px) 93vw, 49vw"
                alt={tr("Voiture sur une route côtière")}
              />
              <span>
                <Check /> Atlas Rentals · Casablanca
              </span>
            </Link>
          </div>
        </section>
        <section id="faq" className="lp-width lp-faq">
          <div>
            <span className="lp-label">FAQ</span>
            <h2>{tr("Questions fréquentes")}</h2>
          </div>
          <div>
            {faq.map(([title, copy]) => (
              <details key={title}>
                <summary>
                  {tr(title)}
                  <ChevronDown />
                </summary>
                <p>{tr(copy)}</p>
              </details>
            ))}
          </div>
        </section>
        <section className="lp-end">
          <h2>{tr("Prêt à organiser vos locations ?")}</h2>
          {enter}
        </section>
      </main>
      <footer className="lp-width">
        <Link prefetch={false} href="/">
          <Brand />
        </Link>
        <Link prefetch={false} href="/agences/exemple">
          {tr("Exemple de vitrine")}
        </Link>
        <Link prefetch={false} href="/login">
          {tr("Connexion")}
        </Link>
        <Link prefetch={false} href="/inscription">
          {tr("Créer une agence")}
        </Link>
      </footer>
    </div>
  );
}
