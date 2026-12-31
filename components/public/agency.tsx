"use client";
import { categoryKey } from "@/lib/i18n";
import { useText, PreferencesBar } from "@/components/appearance";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  CarFront,
  Check,
  Copy,
  Mail,
  MapPin,
  Phone,
  Settings2,
  Users,
  X,
} from "lucide-react";
import { type Catalogue, type DisplayCar } from "@/lib/showcase";
import { Thumb } from "../identity";
import "./agency.css";

const money = (n: number, c: string, locale: string) =>
  new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(n / 100) + " " + c;

function Contact({
  site,
  car,
  sample,
  close,
}: {
  site: Catalogue;
  car?: DisplayCar;
  sample: boolean;
  close: () => void;
}) {
  const tr = useText();

  const text = useRef<HTMLTextAreaElement>(null);
  const [from, setFrom] = useState("");
  const [until, setUntil] = useState("");
  const [copy, setCopy] = useState("");
  const phone = site.phone.replace(/[^+\d]/g, "");
  const date = (value: string) => value.split("-").reverse().join("/");
  const [today] = useState(() => {
    const now = new Date();
    return new Date(+now - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  });
  const invalid = !!(from || until) && (!from || !until || until < from || from < today);
  const subject = car ? tr("Location · ") + car.model : tr("Demande de location");
  const question =
    tr.locale === "en"
      ? "Hello " +
        site.name +
        ",\nI would like to rent " +
        (car
          ? "a " + car.model + (car.gearbox ? " (" + tr(car.gearbox).toLowerCase() + ")" : "")
          : "a car") +
        " in " +
        site.city +
        (!invalid && from ? " from " + date(from) + " to " + date(until) : "") +
        ". Could you confirm availability, price and deposit?\nThank you."
      : "Bonjour " +
        site.name +
        ",\nJe souhaite louer " +
        (car
          ? "une " + car.model + (car.gearbox ? " (" + car.gearbox.toLowerCase() + ")" : "")
          : "une voiture") +
        " à " +
        site.city +
        (!invalid && from ? " du " + date(from) + " au " + date(until) : "") +
        ". Pouvez-vous me confirmer la disponibilité, le tarif et le montant de la caution ?\nMerci.";
  return (
    <div className="ask-body">
      <div>
        <h2 id="inquiry-heading">{car ? tr("Demander un devis") : tr("Contacter l’agence")}</h2>
        <button className="icon" aria-label={tr("Fermer")} onClick={close}>
          <X />
        </button>
      </div>
      {car && (
        <strong>
          {car.model} ·{" "}
          {car.rate !== null
            ? money(car.rate, site.currency, tr.locale) + tr(" / jour")
            : tr("Sur devis")}
        </strong>
      )}
      <p>
        {tr(
          "Choisissez vos dates ou contactez directement l’agence. Elle vous confirmera le prix et la disponibilité.",
        )}
      </p>
      <div className="ask-dates">
        <label>
          {tr("Départ")}
          <input
            type="date"
            min={today}
            value={from}
            onChange={(e) => {
              setFrom(e.target.value);
              setCopy("");
            }}
          />
        </label>
        <label>
          {tr("Retour")}
          <input
            type="date"
            min={from || today}
            value={until}
            onChange={(e) => {
              setUntil(e.target.value);
              setCopy("");
            }}
          />
        </label>
      </div>
      {invalid && (
        <small role="alert">
          {tr("Indiquez un départ à partir d’aujourd’hui et un retour le même jour ou plus tard.")}
        </small>
      )}
      <label>
        {tr("Message à transmettre")}
        <textarea ref={text} readOnly onFocus={(e) => e.target.select()} value={question} />
      </label>
      <button
        className="agency-action"
        disabled={invalid}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(question);
            setCopy(tr("Message copié. Vous pouvez le transmettre à l’agence."));
          } catch {
            text.current?.select();
            setCopy(tr("Sélectionnez et copiez le texte ci-dessus."));
          }
        }}
      >
        <Copy />
        {tr("Copier la demande")}
      </button>
      <small role="status">
        {copy || tr("Aucun envoi automatique. Cette demande ne réserve pas de véhicule.")}
      </small>
      {sample ? (
        <p>{tr("Vitrine de démonstration. Les coordonnées sont désactivées.")}</p>
      ) : (
        <div className="agency-contacts">
          {site.phone && (
            <a href={"tel:" + phone}>
              <Phone />
              {site.phone}
            </a>
          )}
          {site.email && (
            <a
              href={
                "mailto:" +
                site.email +
                (!invalid
                  ? "?subject=" +
                    encodeURIComponent(subject) +
                    "&body=" +
                    encodeURIComponent(question)
                  : "")
              }
            >
              <Mail />
              {site.email}
            </a>
          )}
        </div>
      )}
    </div>
  );
}

export function AgencyPage({
  site,
  sample = false,
  back,
}: {
  site: Catalogue;
  sample?: boolean;
  back?: () => void;
}) {
  const tr = useText();

  useEffect(() => {
    if (!back) document.title = site.name + " · " + tr("Location de voitures à") + " " + site.city;
  }, [site.name, site.city, tr, back]);
  const dialog = useRef<HTMLDialogElement>(null);
  const [selected, pick] = useState<DisplayCar>();
  const [asking, setAsking] = useState(false);
  const [category, filter] = useState("");
  const [gearbox, setGear] = useState("");
  const [sorted, sort] = useState(false);
  const types = [...new Set(site.cars.map((c) => categoryKey(c.category)))];
  const cars = site.cars.filter(
    (c) => (!category || categoryKey(c.category) === category) && (!gearbox || c.gearbox === gearbox),
  );
  if (sorted) cars.sort((a, b) => (a.rate ?? Infinity) - (b.rate ?? Infinity));
  const open = (car?: DisplayCar) => {
    pick(car);
    setAsking(true);
    dialog.current?.showModal();
  };
  const initials = site.name
    .split(/\s+/)
    .map((s) => s[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
  return (
    <div lang={tr.locale} className="agency-public" data-theme={site.theme}>
      {(back || sample) && (
        <div className="example-banner">
          {back ? (
            <button onClick={back}>{tr("← Revenir à l’éditeur")}</button>
          ) : (
            <>
              {tr("Exemple d’agence fictive")}{" "}
              <Link prefetch={false} href="/">
                {tr("Découvrir Rove")} <ArrowUpRight />
              </Link>
            </>
          )}
        </div>
      )}
      <button className="skip-content" onClick={() => document.getElementById("accueil")?.focus()}>
        {tr("Skip to content")}
      </button>
      <header className="agency-bar agency-width">
        <a className="agency-wordmark" href="#accueil">
          <span>{initials}</span>
          {site.name}
        </a>
        <div>
          <a href="#voitures">{tr("Nos véhicules")}</a>
          {site.services.length > 0 && <a href="#services">Services</a>}
        </div>
        <PreferencesBar />
        <button className="agency-action" onClick={() => open()}>
          <Phone />
          Contact
        </button>
      </header>
      <main id="accueil" tabIndex={-1}>
        <section className="agency-hero">
          <div className="road">
            <Image
              src="/route.png"
              fill
              alt=""
              sizes="(max-width: 740px) 100vw, 65vw"
              preload
              fetchPriority="high"
            />
          </div>
          <div className="agency-width">
            <div className="agency-copy">
              <span>
                <MapPin />
                {site.name}
              </span>
              <h1>
                {tr("Location de voitures à")} <em>{site.city}.</em>
              </h1>
              {site.description && <p>{sample ? tr(site.description) : site.description}</p>}
              <a className="agency-action" href="#voitures">
                {tr("Explorer la flotte")} <ArrowDown />
              </a>
            </div>
          </div>
        </section>
        <section className="agency-width catalogue" id="voitures">
          <div className="agency-section-head">
            <h2>{tr("Nos véhicules")}</h2>
            <div>
              {site.cars.some((c) => c.gearbox) && (
                <select
                  aria-label={tr("Boîte de vitesses")}
                  value={gearbox}
                  onChange={(e) => setGear(e.target.value)}
                >
                  <option value="">{tr("Toutes les boîtes")}</option>
                  {[...new Set(site.cars.map((c) => c.gearbox).filter(Boolean))].map((g) => (
                    <option key={g} value={g}>
                      {tr(g)}
                    </option>
                  ))}
                </select>
              )}
              {site.cars.length > 1 && (
                <select
                  aria-label={tr("Trier les véhicules")}
                  value={sorted ? "rate" : "default"}
                  onChange={(e) => sort(e.target.value === "rate")}
                >
                  <option value="default">{tr("Notre sélection")}</option>
                  <option value="rate">{tr("Prix croissant")}</option>
                </select>
              )}
            </div>
          </div>
          {types.length > 1 && (
            <div className="category-picks">
              {["", ...types].map((c) => (
                <button key={c} aria-pressed={category === c} onClick={() => filter(c)}>
                  {c ? tr.category(c) : tr("Tous les véhicules")}
                </button>
              ))}
            </div>
          )}
          <div className="offers" aria-live="polite">
            {cars.map((car, i) => (
              <article key={car.model + i}>
                <div className="offer-picture">
                  {car.image ? (
                    <Image src={car.image} alt={car.model} fill unoptimized />
                  ) : car.picture === null ? (
                    <CarFront />
                  ) : (
                    <Thumb vehicle={car} />
                  )}
                </div>
                <div className="offer-copy">
                  <small>{tr.category(car.category)}</small>
                  <h3>{car.model}</h3>
                  {(car.gearbox || car.seats) && (
                    <div className="specs">
                      {car.gearbox && (
                        <span>
                          <Settings2 />
                          {tr(car.gearbox)}
                        </span>
                      )}
                      {car.seats && (
                        <span>
                          <Users />
                          {car.seats} {tr("places")}
                        </span>
                      )}
                    </div>
                  )}
                  <div className="offer-bottom">
                    <strong>
                      {car.rate === null ? (
                        tr("Sur devis")
                      ) : (
                        <>
                          <small>{tr("À partir de")}</small>
                          {money(car.rate, site.currency, tr.locale)} <span>{tr("/ jour")}</span>
                        </>
                      )}
                    </strong>
                    <button onClick={() => open(car)} aria-label={tr("Devis pour ") + car.model}>
                      {tr("Devis")} <ArrowRight />
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
          {!cars.length && (
            <div className="no-models">
              <span className="journey-line" aria-hidden />
              {site.cars.length ? (
                <>
                  {tr("Aucun véhicule ne correspond aux filtres.")}{" "}
                  <button
                    onClick={() => {
                      filter("");
                      setGear("");
                    }}
                  >
                    {tr("Réinitialiser")}
                  </button>
                </>
              ) : (
                tr("Aucun véhicule sélectionné.")
              )}
            </div>
          )}
          <p>
            {tr(
              "Tarifs indicatifs. L’agence confirme les conditions et la disponibilité pour vos dates.",
            )}
          </p>
        </section>
        {site.services.length > 0 && (
          <section className="agency-services" id="services">
            <div className="agency-width">
              <h2>{tr("Nos services")}</h2>
              <ul>
                {site.services.map((s) => (
                  <li key={s}>
                    <Check />
                    {tr(s)}
                  </li>
                ))}
              </ul>
            </div>
          </section>
        )}
      </main>
      <footer className="agency-width agency-end">
        <div>
          <strong>{site.name}</strong>
          <p>{site.city}</p>
        </div>
        <button className="agency-action" onClick={() => open()}>
          {tr("Nous contacter")} <ArrowUpRight />
        </button>
        <Link prefetch={false} href="/">
          {tr("Vitrine créée avec Rove")}
        </Link>
      </footer>
      <dialog
        ref={dialog}
        className="offer-inquiry"
        aria-labelledby="inquiry-heading"
        onClose={() => setAsking(false)}
        onClick={(e) => {
          if (e.target === e.currentTarget) dialog.current?.close();
        }}
      >
        {asking && (
          <Contact
            key={selected ? String(site.cars.indexOf(selected)) : "general"}
            site={site}
            car={selected}
            sample={sample}
            close={() => dialog.current?.close()}
          />
        )}
      </dialog>
    </div>
  );
}
