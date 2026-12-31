"use client";
import { Skeleton } from "@/components/journey";
import { useText, PreferencesBar } from "@/components/appearance";

import Image from "next/image";
import Link from "next/link";
import { useState, useEffect, useRef, type FormEvent } from "react";
import { ArrowLeft, ArrowUpRight, Copy, Eye, Globe, ImagePlus, X } from "lucide-react";
import { RequestError, loadSite, cataloguePhoto, post } from "@/lib/client";
import {
  type Site,
  type Offer,
  type EditorData,
  catalogue,
  gearboxes,
  services,
  themes,
} from "@/lib/showcase";
import { currencyCodes, minor } from "@/lib/money";
import { Thumb } from "@/components/identity";
import { AgencyPage } from "@/components/public/agency";
import "./editor.css";

export default function Page() {
  const tr = useText();

  const [data, setData] = useState<EditorData>();
  const [error, setError] = useState("");
  useEffect(() => {
    let disposed = false;
    loadSite()
      .then((value) => {
        if (!disposed) setData(value);
      })
      .catch((e) => {
        if (!disposed)
          setError(
            e.status === 403
              ? "Seul le propriétaire peut gérer cette vitrine."
              : e.status === 401
                ? "Connectez-vous avec le compte propriétaire."
                : "Impossible de charger la vitrine.",
          );
      });
    return () => {
      disposed = true;
    };
  }, []);
  if (data) return <Editor data={data} />;
  return (
    <main lang={tr.locale} className="access">
      <PreferencesBar />
      <span className="journey-line" aria-hidden />
      <h1>{tr("Vitrine de l’agence")}</h1>
      {error ? (
        <>
          <p role="alert">{tr(error)}</p>
          <Link className="link" href="/app">
            {tr("Retour au bureau")}
          </Link>
        </>
      ) : (
        <Skeleton />
      )}
    </main>
  );
}

function Editor({ data }: { data: EditorData }) {
  const tr = useText();

  const [site, setSite] = useState<Site>(data.site);
  const [preview, view] = useState(false);
  const [busy, wait] = useState(false);
  const [notice, notify] = useState("");
  const [error, warn] = useState("");
  const [confirm, ask] = useState<"publish" | "withdraw" | null>(null);
  const confirmBox = useRef<HTMLDialogElement>(null);
  const [search, query] = useState("");
  const [rates, setRates] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      data.site.offers.map((o) => [o.vehicle, o.rate === null ? "" : String(o.rate / 100)]),
    ),
  );
  const { cars, actor } = data;
  const link = "/agences/" + site.slug;
  const [dirty, markDirty] = useState(false);
  useEffect(() => {
    if (!dirty) return;
    const leave = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener("beforeunload", leave);
    return () => window.removeEventListener("beforeunload", leave);
  }, [dirty]);
  const update = (patch: Partial<Site>) => {
    markDirty(true);
    setSite((current) => ({ ...current, ...patch }));
    warn("");
    notify("");
  };
  const updateOffer = (vehicle: string, fields: Partial<Offer>) =>
    update({ offers: site.offers.map((o) => (o.vehicle === vehicle ? { ...o, ...fields } : o)) });
  function toggle(vehicle: string, selected: boolean) {
    const entry: Offer = { vehicle, rate: null, photo: null, gearbox: "", seats: null };
    update({
      offers: selected ? [...site.offers, entry] : site.offers.filter((o) => o.vehicle !== vehicle),
    });
    if (!selected) setRates({ ...rates, [vehicle]: "" });
  }
  async function save(action: "draft" | "publish" | "withdraw") {
    const { slug, revision, published, ...profile } = site;
    if (action === "draft" && published) return;
    if (action !== "withdraw" && site.slug === "exemple")
      return warn(tr("Cette adresse est réservée à la démonstration. Choisissez-en une autre."));
    wait(true);
    warn("");
    notify("");
    try {
      await post(
        "site",
        action === "withdraw" ? { action, revision } : { action, slug, revision, site: profile },
        crypto.randomUUID(),
        actor,
      );
      if (action !== "withdraw") markDirty(false);
      setSite({ ...site, published: action === "publish", revision: revision + 1 });
      notify(
        action === "publish"
          ? tr("Votre vitrine est en ligne.")
          : action === "draft"
            ? tr("Brouillon enregistré.")
            : tr("Vitrine retirée. Les modifications en cours restent à enregistrer."),
      );
      window.scrollTo(0, 0);
    } catch (e) {
      warn(
        e instanceof RequestError
          ? e.status === 422 && e.message.startsWith("Check")
            ? tr("Vérifiez vos coordonnées, votre adresse et les tarifs.")
            : e.message
          : tr("Connexion interrompue. Vérifiez la publication avant de réessayer."),
      );
    } finally {
      wait(false);
    }
  }
  function confirmAction(action: "publish" | "withdraw") {
    ask(action);
    confirmBox.current?.showModal();
  }
  function submit(e: FormEvent) {
    e.preventDefault();
    if (!site.offers.length || (!site.phone.trim() && !site.email))
      return warn(
        tr("Sélectionnez au moins un véhicule et indiquez un téléphone ou un e-mail public."),
      );
    confirmAction("publish");
  }
  async function upload(vehicle: string, file: File) {
    warn("");
    notify("");
    if (file.size > 8388608) return warn(tr("Choisissez une photo de 8 Mo maximum."));
    wait(true);
    try {
      const { id } = await cataloguePhoto(actor, vehicle, file);
      updateOffer(vehicle, { photo: id });
      notify(tr("Photo prête. Enregistrez la vitrine pour conserver la modification."));
    } catch {
      warn(tr("Photo indisponible. Choisissez un fichier JPEG, PNG ou WebP de 8 Mo maximum."));
    } finally {
      wait(false);
    }
  }
  async function copyFleetPhoto(vehicleId: string, photoId: string) {
    warn("");
    notify("");
    wait(true);
    try {
      const result = await post("catalogue-copy", { vehicleId, photoId }, crypto.randomUUID(), actor);
      if (!result.id) throw new Error();
      updateOffer(vehicleId, { photo: result.id });
      notify(tr("Copy ready. The public photo is independent of the fleet photo."));
    } catch (error) {
      warn(
        tr(
          error instanceof RequestError && error.status === 404
            ? "This photo is unavailable. Reopen the editor to see the current fleet."
            : "Connexion interrompue. Vérifiez la publication avant de réessayer.",
        ),
      );
    } finally {
      wait(false);
    }
  }
  const matches = cars.filter((car) =>
    [car.model, car.plate].some((s) => s.toLowerCase().includes(search.trim().toLowerCase())),
  );
  if (preview)
    return (
      <AgencyPage
        site={catalogue(site, cars, true)}
        back={() => {
          view(false);
          window.scrollTo(0, 0);
        }}
      />
    );
  return (
    <main lang={tr.locale} className="site-editor">
      <div className="editor-top">
        <PreferencesBar />
        <Link
          href="/app#overview"
          onNavigate={(event) => {
            if (dirty && !window.confirm(tr("Leave without saving your website changes?")))
              event.preventDefault();
          }}
        >
          <ArrowLeft />
          {tr("Retour au bureau")}
        </Link>
        <button
          type="button"
          className="outline"
          disabled={busy}
          onClick={() => {
            view(true);
            window.scrollTo(0, 0);
          }}
        >
          <Eye />
          {tr("Aperçu")}
        </button>
      </div>
      <span className="journey-line" aria-hidden />
      <h1>{tr("Vitrine de l’agence")}</h1>
      <p>
        {tr(
          "Présentez votre agence et choisissez ce que vos clients pourront consulter sans compte.",
        )}
      </p>
      <div className="editor-state">
        <Globe />
        <div>
          <strong>
            {site.published ? tr("En ligne") : site.revision ? tr("Hors ligne") : tr("Non publiée")}
          </strong>
          {site.published ? (
            <a href={link} target="_blank" rel="noreferrer">
              {link} <ArrowUpRight />
            </a>
          ) : (
            <small>{tr("Votre catalogue reste privé jusqu’à la publication.")}</small>
          )}
        </div>
        {site.published && (
          <>
            <button
              disabled={busy}
              type="button"
              className="outline"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(location.origin + link);
                  notify(tr("Lien copié."));
                } catch {
                  notify(tr("Lien à copier · ") + location.origin + link);
                }
              }}
            >
              <Copy />
              {tr("Copier le lien")}
            </button>
            <button
              className="link red"
              type="button"
              disabled={busy}
              onClick={() => confirmAction("withdraw")}
            >
              {tr("Retirer la vitrine")}
            </button>
          </>
        )}
      </div>
      <form onSubmit={submit}>
        <fieldset disabled={busy}>
          <section className="surface">
            <h2>{tr("Identité publique")}</h2>
            <div className="editor-fields">
              <label>
                {tr("Nom public")}
                <input
                  required
                  value={site.name}
                  maxLength={80}
                  onChange={(e) => update({ name: e.target.value })}
                />
              </label>
              <label>
                {tr("Ville")}
                <input
                  required
                  value={site.city}
                  placeholder="Casablanca"
                  maxLength={80}
                  onChange={(e) => update({ city: e.target.value })}
                />
              </label>
              <label>
                {tr("Adresse de la page")}
                <input
                  required
                  value={site.slug}
                  readOnly={site.revision > 0}
                  pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
                  minLength={3}
                  maxLength={60}
                  onChange={(e) => update({ slug: e.target.value.toLowerCase() })}
                />
                <small>
                  /agences/{site.slug} {tr("· Adresse fixe après le premier enregistrement.")}
                </small>
              </label>
              <label>
                {tr("Couleur")}
                <select
                  value={site.theme}
                  onChange={(e) => update({ theme: e.target.value as Site["theme"] })}
                >
                  {themes.map((t) => (
                    <option key={t} value={t}>
                      {tr(t)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label>
              {tr("Présentation")}
              <textarea
                rows={3}
                maxLength={380}
                value={site.description}
                placeholder={tr("Parlez de votre agence et de votre zone de livraison.")}
                onChange={(e) => update({ description: e.target.value })}
              />
            </label>
          </section>
          <section className="surface">
            <h2>{tr("Contact et services")}</h2>
            <p>{tr("Un e-mail ou un téléphone professionnel est nécessaire pour publier.")}</p>
            <div className="editor-fields">
              <label>
                {tr("E-mail public")}
                <input
                  type="email"
                  maxLength={254}
                  value={site.email}
                  onChange={(e) => update({ email: e.target.value.trim() })}
                />
              </label>
              <label>
                {tr("Téléphone public")}
                <input
                  type="tel"
                  placeholder="+212 …"
                  value={site.phone}
                  maxLength={25}
                  onChange={(e) => update({ phone: e.target.value })}
                />
              </label>
            </div>
            <div className="editor-fields service-list">
              {services.map((s) => (
                <label key={s}>
                  <input
                    type="checkbox"
                    checked={site.services.includes(s)}
                    onChange={(e) =>
                      update({
                        services: e.target.checked
                          ? [...site.services, s]
                          : site.services.filter((t) => t !== s),
                      })
                    }
                  />
                  {tr(s)}
                </label>
              ))}
            </div>
          </section>
          <section className="surface">
            <h2>
              {tr("Véhicules sélectionnés (")}
              {site.offers.length})
            </h2>
            <p>
              {tr(
                "Seuls les véhicules cochés seront affichés. Les plaques restent ici. Utilisez des photos commerciales sans plaque lisible ni personne identifiable. Les photos d’inspection restent privées.",
              )}
            </p>
            <div className="editor-fields">
              <label>
                {tr("Recherche")}
                <input
                  type="search"
                  value={search}
                  placeholder={tr("Modèle ou immatriculation")}
                  onChange={(e) => query(e.target.value)}
                />
              </label>
              <label>
                {tr("Devise des tarifs")}
                <select
                  value={site.currency}
                  onChange={(e) => update({ currency: e.target.value as Site["currency"] })}
                >
                  {currencyCodes.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
                <small>{tr("Les montants saisis ne sont pas convertis.")}</small>
              </label>
            </div>
            {matches.map((car) => {
              const o = site.offers.find((o) => o.vehicle === car.id);
              return (
                <div className="editor-car" key={car.id}>
                  <label>
                    <input
                      type="checkbox"
                      checked={!!o}
                      onChange={(e) => toggle(car.id, e.target.checked)}
                    />
                    {o?.photo ? (
                      <Image
                        src={"/api/v1/catalogue-image?id=" + o.photo}
                        alt=""
                        unoptimized
                        width={68}
                        height={46}
                      />
                    ) : (
                      <Thumb vehicle={{ picture: car.picture }} />
                    )}
                    <span>
                      {car.model}
                      <small>
                        {tr.category(car.category)} · {car.plate}
                      </small>
                    </span>
                  </label>
                  {o && (
                    <>
                      <div className="offer-fields">
                        <label>
                          {tr("Tarif / jour (")}
                          {site.currency})
                          <input
                            type="number"
                            step=".01"
                            min="0"
                            max="99999999.99"
                            value={rates[car.id] ?? ""}
                            placeholder={tr("Sur devis")}
                            onChange={(e) => {
                              setRates({ ...rates, [car.id]: e.target.value });
                              updateOffer(car.id, {
                                rate: e.target.value ? minor(e.target.value) : null,
                              });
                            }}
                          />
                        </label>
                        <label>
                          {tr("Boîte")}
                          <select
                            value={o.gearbox}
                            onChange={(e) =>
                              updateOffer(car.id, { gearbox: e.target.value as Offer["gearbox"] })
                            }
                          >
                            <option value="">{tr("Non précisée")}</option>
                            {gearboxes.map((g) => (
                              <option key={g} value={g}>
                                {tr(g)}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label>
                          {tr("Places")}
                          <input
                            type="number"
                            min={1}
                            max={99}
                            value={o.seats ?? ""}
                            onChange={(e) =>
                              updateOffer(car.id, {
                                seats: e.target.value ? Number(e.target.value) : null,
                              })
                            }
                          />
                        </label>
                      </div>
                      {car.photoId && (
                        <div className="fleet-public-copy">
                          <Image
                            unoptimized
                            alt={tr("Private fleet photo")}
                            width={84}
                            height={56}
                            src={"/api/v1/vehicle-photo?size=thumb&id=" + car.photoId}
                          />
                          <div>
                            <button
                              type="button"
                              className="link"
                              disabled={busy}
                              onClick={() => copyFleetPhoto(car.id, car.photoId!)}
                            >
                              <Copy />
                              {tr("Use fleet photo")}
                            </button>
                            <small>
                              {tr("Check that the plate and any faces can be shown publicly.")}
                            </small>
                          </div>
                        </div>
                      )}
                      <div className="editor-photo">
                        <label>
                          <ImagePlus /> {o.photo ? tr("Remplacer") : tr("Ajouter une photo")}
                          <input
                            type="file"
                            accept="image/jpeg,image/webp,image/png"
                            aria-label={tr("Photo de catalogue ") + car.model}
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) void upload(car.id, file);
                              e.target.value = "";
                            }}
                          />
                        </label>
                        {o.photo && (
                          <button
                            type="button"
                            className="link red"
                            onClick={() => updateOffer(car.id, { photo: null })}
                          >
                            <X />
                            {tr("Retirer la photo")}
                          </button>
                        )}
                      </div>
                    </>
                  )}
                </div>
              );
            })}
            {!matches.length && (
              <p>
                {cars.length
                  ? tr("Aucun modèle trouvé.")
                  : tr("Ajoutez un véhicule dans Flotte pour commencer.")}
              </p>
            )}
          </section>
        </fieldset>
        <div className="publish-row">
          {error ? (
            <p className="error" role="alert">
              {tr(error)}
            </p>
          ) : (
            <p role="status">{busy ? tr("Enregistrement…") : notice}</p>
          )}
          {!site.published && (
            <button
              type="button"
              disabled={busy}
              className="outline"
              onClick={(e) => {
                if (e.currentTarget.form?.reportValidity()) void save("draft");
              }}
            >
              {tr("Enregistrer le brouillon")}
            </button>
          )}
          <button disabled={busy} className="primary">
            {site.published ? tr("Mettre à jour") : tr("Publier la vitrine")}
          </button>
        </div>
      </form>
      <dialog ref={confirmBox} aria-labelledby="confirm-site">
        <div className="dialog-inner stack">
          <h2 id="confirm-site">
            {confirm === "withdraw"
              ? tr("Retirer la vitrine ?")
              : tr("Rendre ces informations publiques ?")}
          </h2>
          <p>
            {confirm === "withdraw"
              ? tr(
                  "Le lien ne donnera plus accès au catalogue. Vous pourrez le republier à la même adresse.",
                )
              : tr(
                  "Tout visiteur pourra voir le nom public, la ville, vos coordonnées, la présentation, les services et les véhicules sélectionnés avec leurs tarifs et photos de catalogue.",
                )}
          </p>
          <button
            className={confirm === "withdraw" ? "danger" : "primary"}
            onClick={() => {
              confirmBox.current?.close();
              if (confirm) void save(confirm);
            }}
          >
            {confirm === "withdraw" ? tr("Confirmer le retrait") : tr("Confirmer la publication")}
          </button>
          <button className="outline" onClick={() => confirmBox.current?.close()}>
            {tr("Annuler")}
          </button>
        </div>
      </dialog>
    </main>
  );
}
