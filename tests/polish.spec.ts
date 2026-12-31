import { test, expect, type Page } from "./observe";
import { randomUUID } from "node:crypto";
const action = (p: Page, name: string) => p.getByRole("button", { name, exact: true });
async function demo(p: Page) {
  await p.goto("/");
  await action(p, "Essayer la démo").click();
  await expect(p.locator(".top nav")).toBeVisible();
}

test("public metadata, links, keyboard navigation and error recovery", async ({ page, request }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  const result = await page.goto("/");
  const h = result!.headers();
  expect(h["x-frame-options"]).toBe("DENY");
  expect(h["permissions-policy"]).toContain("camera=(self)");
  expect(h["content-security-policy"]).toContain("form-action 'self'");
  expect(new URL((await page.locator('link[rel="canonical"]').getAttribute("href"))!).href).toBe(
    page.url(),
  );
  const preview = await page.locator('meta[property="og:image"]').first().getAttribute("content");
  expect((await request.get(preview!)).status()).toBe(200);
  for (const link of ["/favicon.ico", "/icon.svg", "/robots.txt", "/sitemap.xml"]) {
    const resource = await request.get(link);
    expect(resource.status()).toBe(200);
    if (link === "/robots.txt") expect(await resource.text()).toContain(page.url() + "sitemap.xml");
    if (link === "/sitemap.xml")
      expect(await resource.text()).not.toMatch(/exemple|\/trip|\/login|\/app/);
  }
  await page.keyboard.press("Tab");
  await expect(action(page, "Aller au contenu")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("main")).toBeFocused();
  await action(page, "Ouvrir le menu").click();
  await expect(page.locator("#sections a").first()).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(action(page, "Ouvrir le menu")).toBeFocused();
  for (const anchor of ["fonctionnalites", "vitrine", "faq"]) {
    await action(page, "Ouvrir le menu").click();
    await page.locator('#sections a[href="#' + anchor + '"]').click();
    await expect(page).toHaveURL(new RegExp("#" + anchor + "$"));
    await expect(page.locator("#" + anchor)).toBeInViewport();
  }
  for (const item of await page.locator("details").all()) {
    await item.locator("summary").click();
    await expect(item.locator("p")).toBeVisible();
    await item.locator("summary").press("Space");
    await expect(item.locator("p")).toBeHidden();
  }
  const links = await page
    .locator('a[href^="/"]')
    .evaluateAll((list) => [...new Set(list.map((a) => (a as HTMLAnchorElement).href))]);
  for (const url of links) expect((await request.get(url)).ok()).toBeTruthy();
  expect((await page.goto("/introuvable"))?.status()).toBe(404);
  await expect(page.locator("h1")).toContainText("404");
  await page.getByRole("link").click();
  await expect(page.locator(".lp-intro")).toBeVisible();
});
test("showroom controls work at the three sample periods", async ({ page }) => {
  await page.goto("/");
  const box = page.locator(".rove-window");
  const next = action(page, "Semaine suivante"),
    prev = action(page, "Semaine précédente");
  await expect(prev).toBeDisabled();
  for (let i = 0; i < 3; i++) {
    for (const tab of await box.locator(".mini-tabs button").all()) {
      await tab.click();
      await expect(tab).toHaveAttribute("aria-pressed", "true");
      const rows = box.locator("button.mini-row");
      await expect(rows).toHaveCount(4);
      for (const row of await rows.all()) {
        await row.click();
        await action(page, "Fermer le détail").click();
      }
    }
    await box.locator(".mini-tabs button").first().click();
    if (i < 2) await next.click();
  }
  await expect(next).toBeDisabled();
  await prev.click();
  await expect(box.locator(".mini-date")).toContainText("14 – 20 juin");
});
test("invalid and long access fields show local guidance and retain input offline", async ({
  page,
  context,
}) => {
  await page.goto("/login");
  const login = action(page, "Se connecter");
  await login.click();
  const email = page.locator("[name=email]"),
    pass = page.locator("[name=password]");
  await expect(email).toBeFocused();
  await expect(email).toHaveAccessibleDescription("Renseignez ce champ.");
  await email.fill("incorrect");
  await login.click();
  await expect(email).toHaveAccessibleDescription(/exemple.fr/);
  await email.fill("a".repeat(8000));
  await pass.fill("x".repeat(8000));
  await expect(email).toHaveValue("a".repeat(254));
  await expect(pass).toHaveValue("x".repeat(128));
  await action(page, "Afficher la saisie").click();
  await expect(pass).toHaveAttribute("type", "text");
  await action(page, "Masquer la saisie").click();
  await email.fill("qa@example.test");
  await pass.fill(randomUUID());
  await context.setOffline(true);
  await login.click();
  await expect(page.locator("form").getByRole("alert")).toContainText("Connexion interrompue");
  await expect(login).toBeEnabled();
  await expect(email).toHaveValue("qa@example.test");
  await context.setOffline(false);
  await page.goto("/inscription");
  await email.fill("incorrect");
  await email.press("Enter");
  await expect(page.locator('[name=company]')).toBeFocused();
  await expect(email).toHaveAccessibleDescription(/exemple.fr/);
  await action(page, "Créer mon agence").click();
  await expect(page.locator("[name=company]")).toHaveAttribute("aria-invalid", "true");
  await page.locator("[name=company]").fill("a".repeat(2000));
  await expect(page.locator("[name=company]")).toHaveValue("a".repeat(80));
  await page.locator("[name=name]").fill("Test");
  await email.fill(randomUUID() + "@example.test");
  await pass.fill(randomUUID());
  let sent = 0;
  let resume!: () => void;
  const gate = new Promise<void>((resolve) => {
    resume = resolve;
  });
  await page.route("**/api/v1/register", async (route) => {
    sent++;
    await gate;
    await route.continue();
  });
  await action(page, "Créer mon agence").dblclick();
  await expect(page.locator("form button.primary")).toBeDisabled();
  resume();
  await expect(page.locator(".top nav")).toBeVisible();
  expect(sent).toBe(1);
});
test("desk back, forward, refresh and pending editor changes", async ({ page }) => {
  await demo(page);
  const nav = page.locator(".top nav");
  await nav.getByText("Flotte", { exact: true }).click();
  await nav.getByText("Équipe", { exact: true }).click();
  await page.goBack();
  await expect(nav.locator("[aria-current]")).toHaveText("Flotte");
  await page.goForward();
  await expect(nav.locator("[aria-current]")).toHaveText("Équipe");
  await page.reload();
  await expect(nav.locator("[aria-current]")).toHaveText("Équipe");
  await page.goto("/app/vitrine");
  await page.getByLabel("Nom public").fill("Ma vitrine");
  const back = page.locator(".editor-top a");
  page.once("dialog", (d) => d.dismiss());
  await back.click();
  await expect(page.getByLabel("Nom public")).toHaveValue("Ma vitrine");
  page.once("dialog", (d) => d.accept());
  await back.click();
  await expect(nav.locator("[aria-current]")).toHaveText("Vue d’ensemble");
});
test("week and phone views keep the same day and accessible booking targets", async ({ page }) => {
  await demo(page);
  const view = page
    .locator("select")
    .filter({ has: page.locator('option[value="7"]') })
    .first();
  await expect(view).toHaveValue("7");
  const cell = page.locator(".track:has(.bar) .cell").first();
  const rect = await cell.boundingBox();
  expect(rect).not.toBeNull();
  await page.mouse.click(rect!.x + rect!.width / 2, rect!.y + 18);
  await expect(page.locator("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 360, height: 800 });
  await expect(view).toHaveValue("1");
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(view).toHaveValue("7");
});

test("anonymous reads, cross-site requests and invalid bodies get explicit responses", async ({
  request,
}) => {
  for (const op of ["workspace", "site", "vehicle-photo", "catalogue-image", "photo"]) {
    const response = await request.get("/api/v1/" + op);
    expect(response.status()).toBe(401);
    expect(response.headers()["cache-control"]).toContain("no-store");
  }
  const headers = { Origin: "http://127.0.0.1:3310", "Content-Type": "application/json" };
  const send = (data: string, origin = headers.Origin) =>
    request.post("/api/v1/register", { headers: { ...headers, Origin: origin }, data });
  expect((await send("{}", "https://example.invalid")).status()).toBe(403);
  for (const data of ["", "{", "null", "[]", "42", "{}"])
    expect((await send(data)).status()).toBe(422);
  expect((await send(JSON.stringify({ name: "é".repeat(9000) }))).status()).toBe(413);
  const invalid = JSON.stringify({
    name: "Demo",
    email: randomUUID() + "@example.test",
    password: randomUUID(),
    company: "",
    zone: "UTC",
  });
  for (let i = 0; i < 10; i++) expect((await send(invalid)).status()).toBe(422);
  expect((await send(invalid)).status()).toBe(429);
});

test("a failed workspace read offers a keyboard retry, and invalid inputs do not leak into the catalogue", async ({
  page,
}) => {
  await page.route(
    "**/api/v1/workspace",
    (route) => route.fulfill({ status: 503, body: "Unavailable" }),
    { times: 1 },
  );
  await page.goto("/app");
  await expect(page.locator("main [role=alert]")).toContainText("Connexion interrompue");
  await page.locator("main button.outline").press("Enter");
  await expect(page.locator("form [name=email]")).toBeVisible();
  await demo(page);
  await action(page, "Flotte").click();
  await action(page, "Ajouter un véhicule").click();
  const dialog = page.getByRole("dialog");
  const add = dialog.locator("button.primary");
  await add.click();
  await expect(dialog.locator("input[name=model]")).toHaveAttribute("aria-invalid", "true");
  for (const [key, max] of [
    ["model", 80],
    ["plate", 24],
    ["category", 30],
  ] as const) {
    const field = dialog.locator("input[name=" + key + "]");
    await field.fill("a".repeat(2048));
    await expect(field).toHaveValue("a".repeat(max));
  }
  await dialog.locator("[name=model]").fill("   ");
  await add.click();
  await expect(dialog.locator("[name=model]")).toHaveAccessibleDescription("Renseignez ce champ.");
  const label = "QA <em>véhicule</em> & l’agence";
  await dialog.locator("[name=model]").fill(label);
  await dialog.locator("[name=plate]").fill("QA-123");
  await dialog.locator("[name=category]").fill("SUV");
  await add.click();
  const row = page.locator(".fleet-grid.list-row").filter({ hasText: "QA-123" });
  await expect(row).toContainText(label);
  await expect(row.locator("em")).toHaveCount(0);
  await page.goto("/agences/exemple");
  await expect(page.locator("article").filter({ hasText: "QA-123" })).toHaveCount(0);
});

test("the daily register selection and its totals stay in sync in both languages", async ({
  page,
}) => {
  await demo(page);
  await action(page, "Vue d’ensemble").click();
  const register = page.locator(".cash-register");
  const select = register.locator("select").first();
  await select.selectOption("deposits");
  await expect(select).toHaveValue("deposits");
  await expect(register).toContainText("Cautions reçues moins remboursements");
  await action(page, "FR · Passer en anglais").click();
  await expect(select).toHaveValue("deposits");
  await expect(register).toContainText("Deposits received less refunds");
  await select.selectOption("rentals");
  await expect(select).toHaveValue("rentals");
  await expect(register).toContainText("Net rental receipts");
  await action(page, "EN · Switch to French").click();
  await expect(select).toHaveValue("rentals");
});
