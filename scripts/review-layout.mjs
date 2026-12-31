// Run against a local production build with LOCAL_DEMO=true.
// The two disposable browser profiles use only fictional demo records.
import { chromium } from "playwright";
import { existsSync } from "node:fs";
import { strict as assert } from "node:assert";
import { AxeBuilder } from "@axe-core/playwright";

const browser = await chromium.launch({
  executablePath: existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined,
});
try {
  const page = await (await browser.newContext({ locale: "fr-FR" })).newPage();
  const click = (name) => page.getByRole("button", { name, exact: true }).click();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  let verifications = 0;
  const violations = [],
    overflow = new Map();
  const check = async (name, axe = false) => {
    for (const [width, height] of [
      [320, 705],
      [360, 844],
      [375, 795],
      [390, 844],
      [430, 934],
      [690, 930],
      [768, 1024],
      [812, 375],
      [852, 690],
      [980, 810],
      [1024, 865],
      [1086, 890],
      [1190, 755],
      [1280, 960],
      [1440, 960],
      [1920, 1024],
    ]) {
      await page.setViewportSize({ width, height });
      await page.evaluate(() => document.fonts.ready);
      await page.evaluate(
        () =>
          new Promise((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))),
          ),
      );
      const bad = await page.evaluate(() => {
        const nodes = [
          document.documentElement,
          ...document.querySelectorAll(
            "header,main,dialog[open],.dialog-inner,.top .bar-inner,.surface,.metric,.preferences,.page,.stack,.stack>div,body,.lp-bar,.lp-actions,.agency-bar,.site-editor,.trip,.dialog-head,.summary,.offer-bottom,.list-header,.trip-tools,.trip-guide,.chart-tools,.segmented,.editor-top,.lp-buttons,.cash-register,.currency-switch,.category-picks,.agency-tools,.fleet-photo-actions,.fleet-photo-picker,.fleet-photo-form,.fleet-identity,.fleet-public-copy,.list-row,.roster,.bookings,.view,.pair",
          ),
        ];
        return [
          ...new Set(
            nodes
              .filter(
                (e) =>
                  e.clientWidth > 0 &&
                  e.scrollWidth > e.clientWidth + 3 &&
                  !["auto", "scroll"].includes(getComputedStyle(e).overflowX),
              )
              .map((e) => (e.className || e.tagName).slice(0, 32)),
          ),
        ];
      });
      if (bad.length) {
        const key = name + " " + bad.join(" ");
        overflow.set(key, (overflow.get(key) || []).concat(width));
      }
      verifications++;
    }
    if (axe) {
      const { violations: v } = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze();
      if (v.length)
        violations.push([
          name,
          v.map((v) => [
            v.id,
            v.nodes.slice(0, 3).map((n) => [n.target, n.failureSummary.slice(0, 125)]),
          ]),
        ]);
    }
  };
  const origin =
    process.env.ROVE_QA_PORT === "3310" ? "http://127.0.0.1:3310/" : "http://127.0.0.1:3300/";
  await page.emulateMedia({ reducedMotion: "reduce" });
  const url = async (path) => {
    await page.goto(origin + path);
    await page.locator("h1").first().waitFor();
    await page.locator(".preferences").first().waitFor();
  };
  for (const lang of ["fr", "en"]) {
    await page.context().clearCookies();
    await url("");
    if (lang === "en") await click("FR · Passer en anglais");
    const pref = lang === "fr" ? "Mode nuit" : "Dark mode";
    const words = (fr, en) => (lang === "fr" ? fr : en);
    for (const path of ["", "login", "inscription", "agences/exemple"]) {
      if (path) await url(path);
      await check(lang + "-light-" + (path || "home"));
      await click(pref);
      await check(lang + "-night-" + (path || "home"), lang === "fr");
      await click(pref);
    }
    for (const mode of ["light", "dark"]) {
      if (mode === "dark") await click(pref);
      await click(words("Devis pour Renault Clio", "Quote for Renault Clio"));
      await check(lang + mode + "dialog", mode === "dark" && lang === "fr");
      await page.keyboard.press("Escape");
    }
    await url("");
    await click(words("Essayer la démo", "Try the demo"));
    await page.locator(".top nav").waitFor();
    for (const [idx, name] of [
      "overview",
      "calendar",
      "bookings",
      "fleet",
      "deposits",
      "team",
    ].entries()) {
      await page.locator(".top nav button").nth(idx).click();
      await page.locator(".top nav button[aria-current=page]").waitFor();
      for (const mode of ["dark", "light"]) {
        if (mode === "light") await click(pref);
        await check(lang + mode + name);
        if (idx === 1) {
          await click(words("Nouvelle réservation", "New booking"));
          await check(lang + mode + "nouvelle", mode === "dark" && lang === "fr");
          await page.keyboard.press("Escape");
        }
        if (idx === 3) {
          const add = words("Ajouter un véhicule", "Add vehicle");
          const dialog = page.getByRole("dialog");
          await click(add);
          await check(lang + mode + "addVehicle", mode === "dark" && lang === "fr");
          await dialog.getByLabel(words("Marque et modèle", "Make and model")).fill("Sample " + mode);
          const plate = "QA-" + mode.toUpperCase();
          await dialog.getByLabel(words("Immatriculation", "License plate")).fill(plate);
          await dialog.getByLabel(words("Catégorie", "Category"), { exact: true }).fill("SUV");
          await dialog
            .getByLabel(words("Photo du véhicule", "Vehicle photo"), { exact: true })
            .setInputFiles("public/route.png");
          await dialog.locator(".fleet-photo-preview").waitFor();
          await check(lang + mode + "photoPreview");
          await dialog.getByRole("button", { name: add, exact: true }).click();
          const row = page.locator(".fleet-grid.list-row").filter({ hasText: plate });
          await row.click();
          await dialog.locator(".fleet-photo-preview").waitFor();
          await check(lang + mode + "vehicleDetails", mode === "dark" && lang === "fr");
          await click(words("Modifier la photo", "Edit photo"));
          await check(lang + mode + "editPhoto");
          await page.keyboard.press("Escape");
        }
        if (mode === "light") await click(pref);
      }
    }
    await url("app/vitrine");
    await page.getByLabel(words("Nom public", "Public name")).waitFor();
    await page.getByRole("checkbox", { name: /Volkswagen Golf/ }).check();
    await page.getByRole("checkbox", { name: /QA-DARK/ }).check();
    await check(lang + "darkeditor", lang === "fr");
    await click(pref);
    await check(lang + "lighteditor");
    console.log(lang, verifications, "layout checks completed so far");
  }
  assert.equal(verifications, 1088);
  assert.deepEqual(errors, []);
  assert.deepEqual([...overflow], []);
  assert.deepEqual(violations, []);
  console.log("Layout and selected accessibility checks passed.");
} finally {
  await browser.close();
}
