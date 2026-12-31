import { test, expect, type Page, observe } from "./observe";
import { AxeBuilder } from "@axe-core/playwright";
import { randomUUID } from "node:crypto";
import sharp from "sharp";

const click = (page: Page, name: string) => page.getByRole("button", { name, exact: true }).click();
const accessible = async (page: Page) => {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect
    .soft(violations.map((v) => [v.id, v.nodes[0].target, v.nodes[0].failureSummary]))
    .toEqual([]);
};
test("the public home and interactive planning do not start a session, then French signup opens the desk", async ({
  page,
}) => {
  page.setDefaultTimeout(8000);
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("agence de location");
  await click(page, "Semaine suivante");
  await expect(page.locator(".mini-date")).toContainText("14 – 20 juin");
  await click(page, "Cautions");
  await page.getByRole("button", { name: /Dacia Duster/ }).click();
  await expect(page.locator(".mini-help")).toContainText("2000 MAD");
  expect((await page.request.get("/api/v1/workspace")).status()).toBe(401);
  await accessible(page);
  await page.locator(".lp-bar").getByRole("link", { name: "Créer mon agence" }).click();
  const email = randomUUID() + "@example.test",
    password = randomUUID();
  await page.getByLabel("Nom de l’agence").fill("Agence exemple");
  await page.getByLabel("Votre nom").fill("Camille");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Mot de passe").fill(password);
  await click(page, "Créer mon agence");
  await expect(page.getByRole("heading", { name: "Planning de la flotte", level: 1 })).toBeVisible();
  await page.goto("/");
  await page.locator(".lp-bar").getByRole("link", { name: "Mon espace" }).click();
  await page.getByRole("button", { name: /Compte et agence/ }).click();
  await click(page, "Se déconnecter");
  await expect(page.getByRole("heading", { name: "Se connecter" })).toBeVisible();
  await page.goto("/login");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Mot de passe").fill(password);
  await click(page, "Se connecter");
  await expect(page.getByRole("heading", { name: "Planning de la flotte", level: 1 })).toBeVisible();
});
test("a phone visitor filters the sample fleet and prepares a quote without booking or exposing a staff account", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 818 });
  await page.goto("/");
  await click(page, "Ouvrir le menu");
  await page.getByRole("link", { name: "Vitrine agence", exact: true }).click();
  await page.getByRole("link", { name: "Voir une vitrine" }).click();
  await page.getByRole("link", { name: "Explorer la flotte" }).click();
  await click(page, "SUV");
  await page.getByLabel("Boîte de vitesses").selectOption("Automatique");
  await expect(page.locator("article")).toHaveCount(1);
  await expect(page.locator("article")).toContainText("Hyundai Tucson");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  await accessible(page);
  await click(page, "Devis pour Hyundai Tucson");
  await page.getByLabel("Départ", { exact: true }).fill("2043-01-12");
  await page.getByLabel("Retour", { exact: true }).fill("2043-01-01");
  await expect(page.getByRole("button", { name: "Copier la demande" })).toBeDisabled();
  await page.getByLabel("Retour", { exact: true }).fill("2043-01-16");
  await expect(page.getByLabel("Message à transmettre")).toHaveValue(
    /Hyundai Tucson.*12\/01\/2043 au 16\/01\/2043/,
  );
  await expect(page.locator("dialog a")).toHaveCount(0);
  await accessible(page);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect((await page.request.get("/api/v1/workspace")).status()).toBe(401);
});
test("owner saves a draft, previews, publishes and withdraws its dedicated catalogue photo", async ({
  browser,
  page,
}) => {
  test.setTimeout(60000);
  page.setDefaultTimeout(9000);
  const outsider = await browser.newContext();
  const guest = await outsider.newPage();
  await observe(guest);
  const slug = "vitrine-" + randomUUID();
  const address = "/agences/" + slug;
  await page.goto("/");
  await click(page, "Essayer la démo");
  await click(page, "Vue d’ensemble");
  await page.getByRole("link", { name: "Vitrine de l’agence" }).click();
  await page.getByLabel("Adresse de la page").fill(slug);
  await page.getByLabel("Ville", { exact: true }).fill("Tanger");
  await page.getByLabel("Nom public").fill("Soleil Location");
  await page.getByLabel("E-mail public").fill("location@example.test");
  await page.getByLabel("Siège enfant").check();
  await page.getByRole("checkbox", { name: /Volkswagen Golf/ }).check();
  await page.getByLabel(/Tarif \/ jour/).fill("355.25");
  await page.getByLabel("Boîte").selectOption("Automatique");
  const file = await sharp({
    create: { width: 200, height: 100, channels: 3, background: "#4e33cb" },
  })
    .png()
    .toBuffer();
  await page
    .getByLabel("Photo de catalogue Volkswagen Golf")
    .setInputFiles({ name: "catalogue.png", mimeType: "image/png", buffer: file });
  await expect(page.getByText(/Photo prête/)).toBeVisible();
  await click(page, "Enregistrer le brouillon");
  await expect(page.getByText("Brouillon enregistré.")).toBeVisible();
  expect((await guest.request.get(address)).status()).toBe(404);
  expect(await (await guest.request.get("/sitemap.xml")).text()).not.toContain(address);
  expect((await guest.request.get("/api/v1/site")).status()).toBe(401);
  await page.reload();
  await expect(page.getByLabel("Adresse de la page")).toHaveValue(slug);
  await accessible(page);
  await click(page, "Aperçu");
  await expect(page.getByRole("heading", { name: "Volkswagen Golf" })).toBeVisible();
  await page.getByRole("button", { name: /Revenir à l’éditeur/ }).click();
  await click(page, "Publier la vitrine");
  await click(page, "Confirmer la publication");
  await expect(page.locator(".editor-state a")).toHaveAttribute("href", address);
  expect(await (await guest.request.get("/sitemap.xml")).text()).toContain(address);
  const response = await guest.goto(address);
  await expect(guest.locator('link[rel="canonical"]')).toHaveAttribute("href", guest.url());
  const html = await response!.text();
  expect(html).not.toMatch(
    /12458 A 6|Youssef Amrani|Dacia Duster|Amine Karim|inspection_photos|agency_id|catalogue-image\?id=/,
  );
  await expect(guest.locator("article")).toHaveCount(1);
  await expect(guest.locator("article")).toContainText("355,25 MAD");
  const photo = (await guest.locator("article img").getAttribute("src"))!;
  expect((await guest.request.get(photo)).status()).toBe(200);
  await click(guest, "Devis pour Volkswagen Golf");
  await expect(guest.locator("dialog a")).toHaveAttribute("href", /^mailto:location@example.test/);
  await click(page, "Retirer la vitrine");
  await click(page, "Confirmer le retrait");
  await expect(page.getByText("Hors ligne", { exact: true })).toBeVisible();
  expect((await guest.reload())?.status()).toBe(404);
  expect(await (await guest.request.get("/sitemap.xml")).text()).not.toContain(address);
  expect((await guest.request.get(photo)).status()).toBe(404);
  await outsider.close();
});
