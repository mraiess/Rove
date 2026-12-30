import { test, expect, type Page, observe } from "./observe";
import { AxeBuilder } from "@axe-core/playwright";

const press = (p: Page, name: string) => p.getByRole("button", { name, exact: true }).click();
async function audit(p: Page) {
  const { violations } = await new AxeBuilder({ page: p })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect
    .soft(violations.map((v) => [v.id, v.nodes[0].target, v.nodes[0].failureSummary]))
    .toEqual([]);
}
test("display preferences survive reload and the signup form keeps its values", async ({ page }) => {
  await page.goto("/inscription");
  await page.getByLabel("Nom de l’agence").fill("Fleet");
  await press(page, "Mode nuit");
  await press(page, "FR · Passer en anglais");
  await expect(page.getByLabel("Agency name")).toHaveValue("Fleet");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await page.reload();
  await expect(page).toHaveTitle("Rove · Create agency");
  await expect(page.getByRole("heading", { name: "Create agency" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-appearance", "dark");
  await page.goto("/agences/exemple");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Car rental in");
  await page.getByLabel("Transmission").selectOption({ label: "Automatic" });
  await expect(page).toHaveTitle(/Car rental in Casablanca/);
  const count = await page.locator("article").count();
  expect(count).toBeGreaterThan(0);
  expect(count).toBeLessThan(6);
  await press(page, "EN · Switch to French");
  await expect(page.locator("article")).toHaveCount(count);
  await expect(page.getByLabel("Boîte de vitesses")).toHaveValue("Automatique");
  await press(page, "Mode nuit");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-appearance", "light");
});
test("a French quote retains its amounts and terms when the customer switches languages", async ({
  page,
  browser,
}) => {
  test.setTimeout(60000);
  await page.goto("/");
  await press(page, "Mode nuit");
  await press(page, "Essayer la démo");
  await press(page, "Nouvelle réservation");
  await page.getByRole("combobox", { name: "Type" }).selectOption("quote");
  await page.getByLabel("Nom du client").fill("Calendar");
  await page.getByLabel("Départ", { exact: true }).fill("2043-06-21T09:00");
  await page.getByLabel("Retour", { exact: true }).fill("2043-06-24T09:00");
  await page.getByRole("combobox", { name: "Véhicule" }).selectOption({ index: 1 });
  await page.getByLabel("Total de la location").fill("1080.25");
  await page.getByLabel("Acompte dû").fill("300");
  await page.getByLabel("Caution remboursable").fill("1500");
  await page.getByLabel("Conditions de location").fill("Conditions de test · Pickups");
  await press(page, "Enregistrer le devis");
  await press(page, "Réservations");
  await page.getByRole("button", { name: /Calendar/ }).click();
  await press(page, "Espace locataire");
  await press(page, "Créer un lien privé");
  const url = await page.getByLabel("Lien client").inputValue();
  const code = await page.locator(".access-code").innerText();
  const visitor = await browser.newContext({ viewport: { width: 375, height: 812 } });
  const guest = await visitor.newPage();
  await observe(guest);
  await guest.goto(url);
  await guest.getByLabel("Code d’accès").fill(code);
  await press(guest, "Mode nuit");
  await press(guest, "Voir ma location");
  await expect(guest.getByRole("heading", { name: "Votre location" })).toBeVisible();
  await expect(guest.locator(".summary")).toContainText("1 080,25 MAD");
  await audit(guest);
  await press(guest, "FR · Passer en anglais");
  await expect(guest.locator(".summary")).toContainText("MAD 1,080.25");
  await expect(guest.getByText("Conditions de test · Pickups")).toBeVisible();
  await press(guest, "EN · Switch to French");
  await press(guest, "Accepter les conditions et réserver");
  await expect(guest.getByText("Confirmée", { exact: true })).toBeVisible();
  await press(guest, "Verrouiller l’accès");
  await expect(guest.getByLabel("Code d’accès")).toBeVisible();
  await visitor.close();
});
test("staff navigation, headings and primary actions fit on small screens in both languages", async ({
  page,
}) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: 375, height: 815 });
  await page.goto("/");
  await press(page, "Mode nuit");
  await press(page, "Essayer la démo");
  const tabs = page.locator(".top nav button");
  await expect(tabs).toHaveCount(6);
  for (const language of ["fr", "en"]) {
    if (language === "en") await press(page, "FR · Passer en anglais");
    for (let i = 0; i < 6; i++) {
      await tabs.nth(i).click();
      for (const width of [320, 390, 520, 812, 1024, 1440]) {
        await page.setViewportSize({ width, height: 815 });
        const clipped = await page.evaluate(() => {
          const title = document.querySelector("main h1")!.getBoundingClientRect();
          const action = document.querySelector(".heading .primary")?.getBoundingClientRect();
          const overlaps =
            !!action &&
            title.left < action.right &&
            title.right > action.left &&
            title.top < action.bottom &&
            title.bottom > action.top;
          const issues = [
            document.documentElement,
            ...document.querySelectorAll<HTMLElement>(
              ".top nav,.top .bar-inner,.page,.surface,.page h1,.heading,.preferences",
            ),
          ]
            .filter((n) => n.scrollWidth > n.clientWidth + 2)
            .map((n) => n.className || n.tagName);
          return overlaps ? [...issues, "heading overlap"] : issues;
        });
        expect.soft(clipped, language + " tab " + i + " at " + width).toEqual([]);
      }
      if (language === "fr") await audit(page);
    }
  }
});
