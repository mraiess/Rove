// Run only with the disposable Playwright server on port 3310.
import { chromium } from "playwright";
import { AxeBuilder } from "@axe-core/playwright";
import { mkdir, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { strict as assert } from "node:assert";
const phase = process.argv[2] ?? "after";
assert(["before", "after"].includes(phase));
const root = "docs/polish/" + phase;
await mkdir(root, { recursive: true });
await mkdir(".git/polish", { recursive: true });
if (phase === "after") await mkdir("docs/polish/night", { recursive: true });
const origin = "http://127.0.0.1:3310";
const browser = await chromium.launch({
  executablePath: existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined,
});
const results = { views: {}, console: [], errors: [], requests: [], issues: [], axe: [], states: 0 };
const viewports = [
  [360, 800],
  [390, 844],
  [768, 1024],
  [1024, 768],
  [1440, 960],
  [1920, 1080],
];
async function create() {
  const context = await browser.newContext({
    locale: "fr-FR",
    reducedMotion: "reduce",
    viewport: { width: 1440, height: 960 },
  });
  const p = await context.newPage();
  p.setDefaultTimeout(10000);
  p.on("pageerror", (e) => results.errors.push(e.message.slice(0, 120)));
  p.on("console", (m) => {
    if (
      ["error", "warning"].includes(m.type()) &&
      !/Failed to load resource.*(401|404)/.test(m.text())
    )
      results.console.push([m.type(), m.text().split("#")[0].slice(0, 160)]);
  });
  p.on("response", (r) => {
    const path = new URL(r.url()).pathname;
    if (
      r.status() >= 400 &&
      !(r.status() === 401 && ["/api/v1/workspace", "/api/v1/site"].includes(path)) &&
      !(r.status() === 404 && ["/indisponible", "/agences/indisponible"].includes(path))
    )
      results.requests.push([r.status(), path]);
  });
  p.on("requestfailed", (r) => {
    if (r.failure()?.errorText !== "net::ERR_ABORTED")
      results.requests.push([r.failure()?.errorText, new URL(r.url()).pathname]);
  });
  return p;
}
const click = (p, name) => p.getByRole("button", { name, exact: true }).click();
async function inspect(p, name, selector = "h1", screens = true) {
  await p.locator(selector).first().waitFor();
  await p.evaluate(() => document.fonts.ready);
  const controls = await p.evaluate(() => ({
    links: [...document.links]
      .map((a) => a.getAttribute("href")?.split("?")[0].split("#invite")[0])
      .filter((x) => x && !x.includes("mailto") && !x.includes("tel:")),
    buttons: [...document.querySelectorAll("button")]
      .filter((b) => b.getClientRects().length)
      .map(
        (b) => b.getAttribute("aria-label") || b.textContent.trim().replace(/\s+/g, " ").slice(0, 48),
      ),
    fields: [...document.querySelectorAll("input,select,textarea")].map(
      (f) => f.name || f.getAttribute("aria-label") || f.type,
    ),
  }));
  results.views[name] = controls;
  for (const [width, height] of viewports) {
    await p.setViewportSize({ width, height });
    await p.evaluate(async () => {
      window.scrollTo(0, 0);
      await document.fonts.ready;
      await Promise.all(
        [...document.images].map((img) => {
          img.loading = "eager";
          return img.decode().catch(() => {});
        }),
      );
      await new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      );
    });
    const bad = await p.evaluate(() => {
      const issues = [];
      const list = document.querySelectorAll(
        "body,main,header,dialog[open],.stack,.surface,.preferences,.fleet-photo-picker,.top nav,.bar-inner,button:not(.block),h1,.agency-bar,.lp-bar,.editor-top,.trip,.access-box",
      );
      if (document.documentElement.scrollWidth > innerWidth + 1) issues.push("page");
      for (const el of list)
        if (
          el.clientWidth > 0 &&
          el.scrollWidth > el.clientWidth + 3 &&
          getComputedStyle(el).overflowX === "visible"
        )
          issues.push((el.tagName + "." + el.className).slice(0, 60));
      if ([...document.images].some((img) => img.getClientRects().length && !img.naturalWidth))
        issues.push("image");
      return [...new Set(issues)];
    });
    results.states++;
    if (bad.length) results.issues.push({ name, width, bad });
    if (![390, 1440].includes(width)) continue;
    const night = phase === "after" && screens;
    const theme = p.locator(".preferences button[aria-pressed]").first();
    // The open quote dialog makes the toolbar inert. Exercise the same
    // preference callback for that screenshot without dismissing the form.
    const switchTheme = () =>
      name === "quote-form" ? theme.evaluate((button) => button.click()) : theme.click();
    for (const themeName of night ? [phase, "night"] : [phase]) {
      if (themeName === "night") {
        await switchTheme();
        await p.locator('html[data-appearance="dark"]').waitFor();
        await p.evaluate(() => window.scrollTo(0, 0));
      }
      if (screens)
        await p.screenshot({
          type: "jpeg",
          quality: 82,
          path: "docs/polish/" + themeName + "/" + name + "-" + width + ".jpg",
          fullPage: true,
          animations: "disabled",
        });
      const audit = await new AxeBuilder({ page: p })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
        .analyze();
      for (const v of audit.violations)
        results.axe.push([
          name,
          width,
          v.id,
          v.impact,
          v.nodes.slice(0, 3).map((n) => [n.target, n.failureSummary?.slice(0, 135)]),
          themeName,
        ]);
      if (themeName === "night") {
        await switchTheme();
        await p.locator('html[data-appearance="light"]').waitFor();
      }
    }
  }
  console.log(name, results.states, results.issues.length, results.axe.length);
  await writeFile(".git/polish/" + phase + "-raw.json", JSON.stringify(results, null, 2));
}
try {
  const p = await create();
  for (const [name, path, sel] of [
    ["home", "/"],
    ["agency", "/agences/exemple"],
    ["login", "/login"],
    ["signup", "/inscription"],
    ["trip-missing", "/trip"],
    ["trip-code", "/trip#" + "0".repeat(64)],
    ["agency-missing", "/agences/indisponible"],
    ["not-found", "/indisponible"],
    ["desk-login", "/app"],
    ["editor-locked", "/app/vitrine", '[role="alert"]'],
  ]) {
    await p.goto(origin + path);
    await inspect(p, name, sel);
  }
  await p.goto(origin + "/");
  await click(p, "Essayer la démo");
  await p.locator(".top nav").waitFor();
  for (const [i, name] of [
    "overview",
    "calendar",
    "bookings",
    "fleet",
    "deposits",
    "team",
  ].entries()) {
    await p.locator(".top nav button").nth(i).click();
    await inspect(p, name);
  }
  await p.goto(origin + "/app/vitrine");
  await p.getByLabel("Nom public").waitFor();
  await p.getByRole("checkbox", { name: /Volkswagen Golf/ }).check();
  await inspect(p, "editor");
  await p.goto(origin + "/app");
  await p.locator(".top nav").waitFor();
  await click(p, "Nouvelle réservation");
  await p.getByRole("combobox", { name: "Type" }).selectOption("quote");
  await p.getByLabel("Nom du client").fill("Camille Martin");
  await p.getByLabel("Départ", { exact: true }).fill("2040-05-12T10:00");
  await p.getByLabel("Retour", { exact: true }).fill("2040-05-16T10:00");
  await p.getByRole("combobox", { name: "Véhicule", exact: true }).selectOption({ index: 1 });
  await p.getByLabel("Total de la location").fill("1600");
  await p.getByLabel("Acompte dû").fill("300");
  await p.getByLabel("Caution remboursable").fill("1000");
  await p.getByLabel("Conditions de location").fill("Retour avec le même niveau de carburant.");
  await inspect(p, "quote-form", "dialog");
  await click(p, "Enregistrer le devis");
  await click(p, "Réservations");
  await p.getByRole("button", { name: /Camille Martin/ }).click();
  await click(p, "Espace locataire");
  await click(p, "Créer un lien privé");
  const url = await p.getByLabel("Lien client").inputValue();
  const key = await p.locator(".access-code").innerText();
  const g = await create();
  await g.goto(url);
  await g.getByLabel("Code d’accès").fill(key);
  await click(g, "Voir ma location");
  await inspect(g, "trip-offer", ".summary");
  await click(g, "Accepter les conditions et réserver");
  await g.getByText("Confirmée", { exact: true }).waitFor();
  await inspect(g, "trip-booked", ".summary");
  console.log(
    JSON.stringify({
      ...results,
      views: Object.keys(results.views),
      axe: results.axe.length,
      console: results.console.slice(0, 3),
    }).slice(0, 1600),
  );
  if (phase === "after") {
    assert.equal(results.states, 120);
    for (const key of ["issues", "axe", "console", "errors", "requests"])
      assert.deepEqual(results[key], [], key);
  }
} finally {
  await browser.close();
}
