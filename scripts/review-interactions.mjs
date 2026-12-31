// Additional interaction sweep. Run with scripts/browser-server.ts and a
// production build. Only the disposable demo creates records.
import { chromium } from "playwright";
import { strict as assert } from "node:assert";
import { existsSync } from "node:fs";
const origin = "http://127.0.0.1:3310";
const browser = await chromium.launch({
  executablePath: existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined,
});
const p = await browser.newPage({ viewport: { width: 1440, height: 960 }, reducedMotion: "reduce" });
p.setDefaultTimeout(5000);
const totals = { links: 0, dialogs: 0, options: 0, filters: 0, externalAddresses: 0 };
const errors = [];
p.on("pageerror", (error) => errors.push(error.message));
p.on("response", (r) => {
  if (
    r.status() >= 400 &&
    !(r.status() === 401 && ["/api/v1/site", "/api/v1/workspace"].includes(new URL(r.url()).pathname))
  )
    errors.push([r.status(), new URL(r.url()).pathname]);
});
p.on("console", (message) => {
  if (
    ["warning", "error"].includes(message.type()) &&
    !/Failed to load resource.*401/.test(message.text())
  )
    errors.push(message.text().slice(0, 100));
});
async function visit(path) {
  await p.goto(origin + path);
  await p.locator("h1").first().waitFor();
}
async function options(selector) {
  for (const dropdown of await p.locator(selector).all()) {
    const previous = await dropdown.inputValue();
    for (const option of await dropdown.locator("option:enabled").all()) {
      const value = await option.evaluate((o) => o.value);
      await dropdown.selectOption(value);
      assert.equal(await dropdown.inputValue(), value);
      totals.options++;
    }
    await dropdown.selectOption(previous);
  }
}
async function filters(selector) {
  const buttons = p.locator(selector);
  for (const button of await buttons.all()) {
    if (await button.isDisabled()) continue;
    await button.click();
    if ((await button.getAttribute("aria-pressed")) !== null)
      assert.equal(await button.getAttribute("aria-pressed"), "true");
    totals.filters++;
  }
  if (await buttons.count()) await buttons.first().click();
}
async function dialogs(selector) {
  const buttons = p.locator(selector);
  const count = await buttons.count();
  for (let i = 0; i < count; i++) {
    const target = buttons.nth(i);
    const inTrack = await target.evaluate((b) => b.classList.contains("cell"));
    await target.click(inTrack ? { position: { x: 14, y: 12 } } : {});
    const dialog = p.locator("dialog[open]");
    await dialog.waitFor();
    assert(await dialog.evaluate((d) => d.contains(document.activeElement)));
    for (const link of await dialog.locator('a[href^="tel:"],a[href^="mailto:"]').all()) {
      const target = new URL(await link.getAttribute("href"));
      assert(target.pathname);
      totals.externalAddresses++;
    }
    await p.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });
    totals.dialogs++;
  }
}
try {
  for (const path of ["/", "/agences/exemple", "/login", "/inscription", "/app/vitrine"]) {
    await visit(path);
    if (path === "/app/vitrine") await p.locator("main a").waitFor();
    const visible = p.locator('a[href^="/"]:visible,a[href^="#"]:visible');
    const count = await visible.count();
    for (let i = 0; i < count; i++) {
      if (i) await visit(path);
      const link = visible.nth(i);
      const href = await link.getAttribute("href");
      const url = new URL(href, p.url());
      assert.equal(url.origin, origin);
      await link.click();
      await p.waitForURL(url.href);
      if (url.hash && url.pathname === path) await p.locator(url.hash).waitFor();
      else await p.locator("h1").first().waitFor();
      totals.links++;
    }
  }
  console.log("Public navigation", totals);
  await visit("/agences/exemple");
  await options(".catalogue select");
  await filters(".category-picks button");
  await dialogs(
    ".agency-bar button.agency-action, .offers article button, .agency-end button.agency-action",
  );
  console.log("Agency catalogue", totals);
  await visit("/");
  await p.getByRole("button", { name: "Essayer la démo" }).click();
  const tabs = p.locator(".top nav button");
  await tabs.first().waitFor();
  for (const [tab, selector] of [
    [1, ".rows button.vehicle,.rows button.cell,.rows button.bar"],
    [2, ".list button.list-row"],
    [3, ".fleet-list button.list-row"],
    [4, ".list button.list-row"],
    [5, "button.assignment-row"],
    [
      0,
      "main button.list-row,button.metric.tone-reserved,button.metric.tone-return,.agency-tools button,button.column",
    ],
  ]) {
    await tabs.nth(tab).click();
    const initial = totals.dialogs;
    await dialogs(selector);
    assert(totals.dialogs > initial, "No detail actions for tab " + tab);
    await options("main select:visible");
    await filters("main .quick-choices button:visible");
    console.log("Tab", tab, totals);
  }
  const legend = p.locator(".ring-legend button");
  const groups = await legend.count();
  assert(groups > 0);
  for (let i = 0; i < groups; i++) {
    await legend.nth(i).click();
    await p.locator(".fleet-list").waitFor();
    assert.equal(new URL(p.url()).hash, "#fleet");
    await p.goBack();
    await legend.first().waitFor();
  }
  console.log("Vehicle status shortcuts", groups);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
