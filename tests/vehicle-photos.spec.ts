import { test, expect, type Page, observe } from "./observe";
import { randomUUID } from "node:crypto";
import { AxeBuilder } from "@axe-core/playwright";
import sharp from "sharp";

const click = (page: Page, name: string) => page.getByRole("button", { name, exact: true }).click();
const dialog = (page: Page) => page.getByRole("dialog");
const submit = (page: Page, name = "Ajouter un véhicule") =>
  dialog(page).getByRole("button", { name, exact: true }).click();
const car = (page: Page) => page.getByRole("button", { name: /ZZ 504/ });
const photo = async (color: string) => ({
  name: "fleet.png",
  mimeType: "image/png",
  buffer: await sharp({ create: { width: 700, height: 480, channels: 3, background: color } })
    .png()
    .toBuffer(),
});
async function upload(page: Page, color = "#308274") {
  const picker = page.waitForEvent("filechooser");
  await click(page, color === "#308274" ? "Ajouter une photo" : "Remplacer la photo");
  await (await picker).setFiles(await photo(color));
  await expect(dialog(page).locator(".fleet-photo-preview")).toBeVisible();
}
async function fill(page: Page, plate = "ZZ 504", category = "Compacte") {
  await page.getByLabel("Marque et modèle").fill("Seat Leon");
  await page.getByLabel("Immatriculation").fill(plate);
  await dialog(page).getByLabel("Catégorie", { exact: true }).fill(category);
}
async function signup(page: Page) {
  await page.goto("/inscription");
  await page.getByLabel("Nom de l’agence").fill("Garage Soleil");
  await page.getByLabel("Votre nom").fill("Ana");
  await page.getByLabel("E-mail").fill(randomUUID() + "@example.test");
  await page.getByLabel("Mot de passe").fill(randomUUID());
  await click(page, "Créer mon agence");
  await expect(page.getByRole("heading", { name: "Planning de la flotte", level: 1 })).toBeVisible();
}
async function audit(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect
    .soft(violations.map((v) => [v.id, v.nodes[0].target, v.nodes[0].failureSummary]))
    .toEqual([]);
}

test.describe("mobile fleet", () => {
  test.use({ viewport: { width: 375, height: 812 }, hasTouch: true });
  test("first car with a photo survives an interrupted response, editing and removal", async ({
    page,
    browser,
  }) => {
    test.setTimeout(60000);
    await signup(page);
    await click(page, "Mode nuit");
    await expect(page.getByRole("button", { name: "Nouvelle réservation" })).toHaveCount(0);
    await click(page, "Ajouter votre premier véhicule");
    await fill(page);
    await expect(page.getByRole("button", { name: "Prendre une photo" })).toBeVisible();
    await expect(dialog(page).locator("[capture=environment]")).toHaveCount(1);
    await page
      .getByLabel("Photo du véhicule", { exact: true })
      .setInputFiles({ name: "bad.png", mimeType: "image/png", buffer: Buffer.from("not a photo") });
    await expect(dialog(page).getByRole("alert")).toContainText("JPEG");
    await expect(dialog(page).getByRole("button", { name: "Ajouter un véhicule" })).toBeDisabled();
    await upload(page);
    await audit(page);
    const save = dialog(page).getByRole("button", { name: "Ajouter un véhicule" });
    await expect(save).toBeInViewport({ ratio: 0.98 });
    await page.route(
      "**/api/v1/vehicles",
      async (route) => {
        const committed = await route.fetch();
        expect(committed.status()).toBe(200);
        await route.abort();
      },
      { times: 1 },
    );
    await submit(page);
    await expect(dialog(page).getByRole("alert")).toBeVisible();
    await expect(page.getByLabel("Immatriculation")).toHaveValue("ZZ 504");
    await submit(page);
    await expect(dialog(page)).toHaveCount(0);
    await page.reload();
    await expect(car(page)).toHaveCount(1);
    const thumb = car(page).locator("img");
    await expect(thumb).toBeVisible();
    await expect
      .poll(() => thumb.evaluate((el: HTMLImageElement) => el.naturalWidth))
      .toBeGreaterThan(0);
    const old = (await thumb.getAttribute("src"))!;
    const stranger = await browser.newContext();
    expect((await stranger.request.get(new URL(old, page.url()).href)).status()).toBe(401);
    await stranger.close();
    await click(page, "Flotte");
    for (const width of [320, 375, 390, 812, 1280]) {
      await page.setViewportSize({ width, height: 812 });
      await expect(thumb).toBeVisible();
      expect(await car(page).evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBeTruthy();
    }
    await page.setViewportSize({ width: 375, height: 812 });
    await car(page).click();
    await expect(dialog(page).locator(".fleet-photo-preview")).toBeVisible();
    await click(page, "Modifier la photo");
    await upload(page, "#e28832");
    await submit(page, "Enregistrer les modifications");
    await expect(thumb).not.toHaveAttribute("src", old);
    expect((await page.request.get(old)).status()).toBe(404);
    await car(page).click();
    await click(page, "Modifier la photo");
    await click(page, "Retirer la photo");
    await click(page, "Annuler");
    await expect(dialog(page).locator(".fleet-photo-preview")).toBeVisible();
    await click(page, "Retirer la photo");
    await submit(page, "Enregistrer les modifications");
    await expect(thumb).toHaveCount(0);
    await car(page).click();
    await click(page, "Ajouter une photo");
    await upload(page);
    await submit(page, "Enregistrer les modifications");
    await expect(thumb).toBeVisible();
    await click(page, "FR · Passer en anglais");
    await car(page).click();
    await click(page, "Edit photo");
    await expect(dialog(page).getByRole("button", { name: "Replace photo" })).toBeVisible();
    await audit(page);
  });
});

test("fleet filters, new booking dates and the private thumbnail agree across the desk", async ({
  page,
}) => {
  await signup(page);
  await click(page, "Flotte");
  await page.getByLabel("Rechercher dans la flotte").fill("unmatched");
  await click(page, "Ajouter un véhicule");
  await fill(page);
  await upload(page);
  await submit(page);
  await expect(car(page)).toBeVisible();
  await click(page, "Ajouter un véhicule");
  await fill(page, "ZZ 504", "Compact");
  await upload(page);
  await submit(page);
  await expect(dialog(page).getByRole("alert")).toContainText("plaque");
  await expect(dialog(page).locator(".fleet-photo-preview")).toBeVisible();
  await page.getByLabel("Immatriculation").fill("BB 202");
  await submit(page);
  await expect(page.locator(".fleet-grid.list-row")).toHaveCount(2);
  const filter = page.getByLabel("Filtrer par type de véhicule");
  await expect(filter.locator("option")).toHaveCount(2);
  await filter.selectOption({ label: "Compacte" });
  await expect(page.locator(".fleet-grid.list-row")).toHaveCount(2);
  await click(page, "Planning");
  const go = page.getByLabel("Aller à la date");
  await go.fill("2041-01-31");
  await expect(go).toHaveValue("2041-01-31");
  await page.getByLabel("Vue du planning").selectOption("1");
  await expect(go).toHaveValue("2041-01-31");
  await click(page, "Nouvelle réservation");
  await expect(page.getByLabel("Départ", { exact: true })).toHaveValue(/^2041-01-31/);
  await page.getByRole("combobox", { name: "Véhicule", exact: true }).selectOption({ index: 1 });
  await expect(dialog(page).locator(".fleet-thumb img")).toBeVisible();
  await page.getByLabel("Nom du client").fill("Test Photo");
  await submit(page, "Confirmer la réservation");
  await expect(dialog(page)).toHaveCount(0);
  await click(page, "Réservations");
  await page.getByRole("button", { name: /Test Photo/ }).click();
  await expect(dialog(page).locator(".fleet-thumb img")).toBeVisible();
});

test("the quote and public catalogue receive only the separately published copy", async ({
  page,
  browser,
}) => {
  test.setTimeout(60000);
  const outsider = await browser.newContext();
  const guest = await outsider.newPage();
  await observe(guest);
  const slug = "fleet-" + randomUUID();
  await signup(page);
  await click(page, "Ajouter votre premier véhicule");
  await fill(page);
  await upload(page);
  await submit(page);
  const thumb = car(page).locator("img");
  await expect(thumb).toBeVisible();
  const original = (await thumb.getAttribute("src"))!;
  const privateId = new URL(original, page.url()).searchParams.get("id")!;
  await click(page, "Nouvelle réservation");
  await page.getByRole("combobox", { name: "Type" }).selectOption("quote");
  await page.getByLabel("Nom du client").fill("Client exemple");
  await page.getByLabel("Départ", { exact: true }).fill("2043-02-03T10:00");
  await page.getByLabel("Retour", { exact: true }).fill("2043-02-05T10:00");
  await page.getByRole("combobox", { name: "Véhicule", exact: true }).selectOption({ index: 1 });
  await page.getByLabel("Total de la location").fill("1250");
  await page.getByLabel("Acompte dû").fill("50");
  await page.getByLabel("Caution remboursable").fill("1500");
  await page.getByLabel("Conditions de location").fill("Conditions de test");
  await submit(page, "Enregistrer le devis");
  await click(page, "Réservations");
  await page.setViewportSize({ width: 320, height: 800 });
  const row = page.getByRole("button", { name: /Client exemple/ });
  await expect(row.locator("img")).toBeVisible();
  await row.click();
  await click(page, "Espace locataire");
  await click(page, "Créer un lien privé");
  const link = await page.getByLabel("Lien client").inputValue();
  const code = await page.locator(".access-code").innerText();
  const openTrip = async () => {
    await guest.goto(link);
    await guest.getByLabel("Code d’accès").fill(code);
    const response = guest.waitForResponse((r) => r.url().endsWith("/api/v1/trip"));
    await click(guest, "Voir ma location");
    expect(await (await response).text()).not.toContain(privateId);
    await expect(guest.getByRole("heading", { name: "Seat Leon" })).toBeVisible();
  };
  await openTrip();
  await expect(guest.locator(".car-line img")).toHaveCount(0);
  await page.goto("/app/vitrine");
  await page.getByLabel("Adresse de la page").fill(slug);
  await page.getByLabel("Ville", { exact: true }).fill("Tanger");
  await page.getByLabel("E-mail public").fill("fleet@example.test");
  await page.getByRole("checkbox", { name: /Seat Leon/ }).check();
  await click(page, "Utiliser la photo de la flotte");
  await expect(page.getByRole("status")).toContainText("Copie prête");
  await audit(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  await click(page, "Aperçu");
  const editorPhoto = (await page.locator("article img").getAttribute("src"))!;
  expect(editorPhoto).toContain("catalogue-image");
  expect(editorPhoto).not.toContain(privateId);
  expect((await guest.request.get(new URL(editorPhoto, page.url()).href)).status()).toBe(401);
  await page.getByRole("button", { name: /Revenir à l’éditeur/ }).click();
  await click(page, "Publier la vitrine");
  await click(page, "Confirmer la publication");
  await expect(page.locator(".editor-state a")).toHaveAttribute("href", "/agences/" + slug);
  const published = new URL("/agences/" + slug, page.url()).href;
  const html = await (await guest.goto(published))!.text();
  expect(html).not.toContain(privateId);
  expect(html).not.toContain("ZZ 504");
  const image = (await guest.locator("article img").getAttribute("src"))!;
  const publicURL = new URL(image, published).href;
  const publicBytes = await (await guest.request.get(publicURL)).body();
  expect(publicBytes.length).toBeGreaterThan(100);
  await openTrip();
  await expect(guest.locator(".car-line img")).toHaveJSProperty("src", publicURL);
  await page.goto("/app");
  await click(page, "Flotte");
  await car(page).click();
  await click(page, "Modifier la photo");
  await click(page, "Retirer la photo");
  await submit(page, "Enregistrer les modifications");
  await expect(thumb).toHaveCount(0);
  expect((await page.request.get(original)).status()).toBe(404);
  expect(await (await guest.request.get(publicURL)).body()).toEqual(publicBytes);
  await page.goto("/app/vitrine");
  await click(page, "Retirer la vitrine");
  await click(page, "Confirmer le retrait");
  await expect(page.getByText("Hors ligne", { exact: true })).toBeVisible();
  expect((await guest.request.get(publicURL)).status()).toBe(404);
  await guest.goto(published);
  await openTrip();
  await expect(guest.locator(".car-line img")).toHaveCount(0);
  await outsider.close();
});

test("an invited teammate can see but cannot change the fleet photo and loses access on revocation", async ({
  page,
  browser,
}) => {
  await signup(page);
  await click(page, "Vue d’ensemble");
  await click(page, "Ajouter un véhicule");
  await fill(page);
  await upload(page);
  await submit(page);
  await expect(dialog(page)).toHaveCount(0);
  await click(page, "Équipe");
  await click(page, "Inviter un employé");
  const address = randomUUID() + "@example.test";
  await page.getByLabel("E-mail de l’employé").fill(address);
  await click(page, "Créer le lien d’invitation");
  const invitation = await page.getByLabel("Lien d’invitation").inputValue();
  await click(page, "Fermer");
  const worker = await browser.newPage();
  await observe(worker);
  await worker.goto(invitation);
  await worker.getByLabel("Votre nom").fill("Sample employee");
  await worker.getByLabel("E-mail", { exact: true }).fill(address);
  await worker.getByLabel("Mot de passe", { exact: true }).fill(randomUUID());
  await click(worker, "Rejoindre votre équipe");
  await click(worker, "Flotte");
  await expect(worker.getByRole("button", { name: "Ajouter un véhicule" })).toHaveCount(0);
  await car(worker).click();
  const picture = dialog(worker).locator(".fleet-photo-preview");
  await expect(picture).toBeVisible();
  const privateURL = new URL((await picture.getAttribute("src"))!, worker.url()).href;
  const response = await worker.request.get(privateURL);
  expect(response.status()).toBe(200);
  expect(response.headers()["cache-control"]).toContain("no-store");
  expect(response.headers()["content-type"]).toBe("image/jpeg");
  await expect(worker.getByRole("button", { name: "Modifier la photo" })).toHaveCount(0);
  await page.reload();
  await click(page, "Équipe");
  const member = page.locator(".list-row").filter({ hasText: "Sample employee" });
  await expect(member).toBeVisible();
  page.once("dialog", (d) => d.accept());
  await member.getByRole("button", { name: "Révoquer l’accès" }).click();
  await expect(member).toHaveCount(0);
  expect((await worker.request.get(privateURL)).status()).toBe(401);
  expect((await page.request.get(privateURL)).status()).toBe(200);
  await worker.close();
});
