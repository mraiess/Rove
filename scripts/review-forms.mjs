// Active field checks. Only run on the isolated test server. These workflows
// create a synthetic owner, car, booking, trip request and reply.
import { chromium } from "playwright";
import { strict as assert } from "node:assert";
import { existsSync } from "node:fs";
import { randomUUID } from "node:crypto";

const origin = "http://127.0.0.1:3310";
const browser = await chromium.launch({
  executablePath: existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined,
});
const errors = [];
async function page(width = 1440) {
  const p = await browser.newPage({ viewport: { width, height: 900 } });
  p.setDefaultTimeout(6500);
  p.on("pageerror", (e) => errors.push(e.message));
  await p.context().addCookies([{ name: "rove-language", value: "en", url: origin }]);
  return p;
}
const press = (p, name) => p.getByRole("button", { name, exact: typeof name === "string" }).click();
const field = (p, name) => p.getByLabel(name, { exact: true });
const checked = new Set();
async function invalid(name, target, wrong, limit) {
  await target.waitFor();
  for (const value of ["", wrong]) {
    await target.fill(value);
    await target.blur();
    const state = await target.evaluate((node) => {
      if (node.validity.valid) return false;
      node.form.requestSubmit();
      return node.getAttribute("aria-invalid") === "true";
    });
    assert(state, name + " should reject " + JSON.stringify(value));
  }
  if (limit) {
    await target.fill("z".repeat(5000));
    assert.equal((await target.inputValue()).length, limit);
  } else {
    await target.fill("-999999999999999");
    assert(await target.evaluate((n) => n.validity.rangeUnderflow));
  }
  checked.add(name);
  console.log(name, "required, format/range, long input");
}
try {
  const p = await page(),
    password = randomUUID();
  await p.goto(origin + "/inscription");
  await invalid("Agency", p.locator("[name=company]"), "   ", 80);
  await p.locator("[name=company]").fill("Pilot");
  await p.locator("[name=name]").fill("Camille");
  await invalid("Email", p.locator("[name=email]"), "wrong", 254);
  await p.locator("[name=email]").fill(randomUUID() + "@example.test");
  await p.locator("[name=password]").fill(password);
  await p.locator("form button.primary").click();
  await press(p, /Account and agency/);
  await press(p, "Password and recovery");
  await press(p, "Change password");
  await invalid("Password", p.locator("[name=current]"), "short", 128);
  await press(p, "Close");
  await press(p, "Team");
  await press(p, "Invite employee");
  await invalid("Invite", p.locator("[name=email]"), "wrong", 254);
  await p.locator("[name=email]").fill(randomUUID() + "@example.test");
  await press(p, "Create invitation link");
  await field(p, "Invitation link").waitFor();
  await press(p, "Close");
  const revoke = p.getByRole("button", { name: "Revoke invite", exact: true });
  p.once("dialog", (dialog) => dialog.dismiss());
  await revoke.click();
  assert(await revoke.isVisible());
  p.once("dialog", (dialog) => dialog.accept());
  await revoke.click();
  await revoke.waitFor({ state: "detached" });
  await press(p, "Overview");
  await press(p, "Agency settings");
  await invalid("Turnaround", p.locator("input[name=turnaround]"), "1441");
  await press(p, "Close");
  await press(p, "Fleet");
  await press(p, "Add vehicle");
  await invalid("Car", p.locator("input[name=model]"), " ", 80);
  await field(p, "Make and model").fill("Test van");
  await p.locator("[name=plate]").fill("QA-144");
  await p.locator("[name=category]").fill("Van");
  await p.locator("dialog button.primary").click();
  await press(p, "Bookings");
  await press(p, "New booking");
  await invalid("Booking", p.locator("[name=title]"), "  ", 80);
  await p.locator("[name=title]").fill("Test renter");
  await p.locator("dialog [type=datetime-local]").first().fill("2044-06-12T09:00");
  await p.locator("dialog [type=datetime-local]").last().fill("2044-06-11T09:00");
  assert(await p.locator("dialog button.primary").isDisabled());
  await p.locator("dialog [type=datetime-local]").last().fill("2044-06-15T09:00");
  await p.getByRole("combobox", { name: "Vehicle", exact: true }).selectOption({ index: 1 });
  await press(p, "Confirm booking");
  const row = p.locator("button.list-row").filter({ hasText: "Test renter" });
  await row.click();
  await press(p, "Set price and deposit");
  await invalid("Terms", p.locator("[name=rental]"), "-1");
  await p.locator("[name=rental]").fill("1200");
  await p.locator("[name=deposit]").fill("800");
  await press(p, "Save terms");
  await row.click();
  await press(p, "Payments and deposit");
  await press(p, "Record entry");
  await invalid("Transaction", p.locator("dialog [name=amount]"), "0");
  await press(p, "Close");
  await row.click();
  await press(p, "Customer trip");
  await press(p, "Create private link");
  const g = await page(390);
  const url = await field(p, "Trip link").inputValue();
  const code = await p.locator(".access-code").innerText();
  assert.equal(new URL(url).origin, origin);
  await g.goto(url);
  const key = g.locator("[autocomplete=one-time-code]");
  await press(g, "View trip");
  assert(await key.evaluate((n) => n.validity.valueMissing));
  await key.fill("z".repeat(5000));
  assert.equal((await key.inputValue()).length, 20);
  await press(g, "View trip");
  await g.locator("form [role=alert]").waitFor();
  await key.fill(code);
  await press(g, "View trip");
  const message = g.locator("form textarea");
  await message.waitFor();
  const submit = g.getByRole("button", { name: "Submit request" });
  for (const value of ["", "   "]) {
    await message.fill(value);
    assert(await submit.isDisabled());
  }
  await message.fill("z".repeat(5000));
  assert.equal((await message.inputValue()).length, 500);
  await message.fill("Is the office open at nine?");
  await submit.click();
  await g.getByText("Awaiting reply").waitFor();
  checked.add("Trip code");
  checked.add("Trip request");
  await p.reload();
  await row.click();
  await press(p, "Customer trip · Reply needed");
  const answer = p.locator("textarea[name=answer]");
  await press(p, "Post reply");
  assert(await answer.evaluate((n) => n.validity.valueMissing));
  await answer.fill("z".repeat(5000));
  assert.equal((await answer.inputValue()).length, 500);
  await answer.fill("   ");
  await press(p, "Post reply");
  await p.locator("dialog [role=alert]").waitFor();
  await answer.fill("Yes, we open at eight.");
  await press(p, "Post reply");
  await p.getByText(/Reply · Yes/).waitFor();
  checked.add("Reply");
  await p.goto(origin + "/app/vitrine");
  await invalid("Website address", p.locator("input[pattern]").first(), "Wrong address!", 60);
  const demo = await page();
  await demo.goto(origin);
  await press(demo, "Try the demo");
  await demo.locator(".top nav").waitFor();
  await press(demo, /Youssef Amrani/);
  await press(demo, "Return inspection");
  await invalid("Fuel", demo.locator("[name=fuel]:enabled"), "101");
  await demo.keyboard.press("Escape");
  await press(demo, /Youssef Amrani/);
  await press(demo, "Extend rental");
  await invalid("Extension fee", demo.locator("dialog input[type=number]"), "-1");
  assert.deepEqual(errors, []);
  console.log("Passed", checked.size, "input groups");
} finally {
  await browser.close();
}
