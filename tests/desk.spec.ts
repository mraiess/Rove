import { AxeBuilder } from "@axe-core/playwright";
import { test, expect, type Page, observe } from "./observe";
import { randomUUID } from "node:crypto";

// Run the original rental workflows in English, including separate customer browsers.
test.use({
  storageState: {
    cookies: [
      {
        name: "rove-language",
        value: "en",
        domain: "127.0.0.1",
        path: "/",
        expires: -1,
        httpOnly: false,
        secure: false,
        sameSite: "Lax",
      },
    ],
    origins: [],
  },
});

const click = (page: Page, name: string) => page.getByRole("button", { name, exact: true }).click();
async function signOut(page: Page) {
  await page.getByRole("button", { name: /Account and agency/ }).click();
  await click(page, "Sign out");
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
}
async function loginFields(page: Page, email: string, password: string) {
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
}
async function openDemo(page: Page) {
  await page.goto("/");
  await click(page, "Try the demo");
  await checkCalendar(page);
}
async function checkCalendar(page: Page) {
  await expect(page.getByRole("heading", { name: "Fleet calendar", level: 1 })).toBeVisible();
}
test("owner creates an agency, invites two employees and resolves a real overlapping write", async ({
  browser,
  page,
}) => {
  const password = randomUUID();
  const address = "owner-" + randomUUID() + "@example.test";
  await openDemo(page);
  await signOut(page);
  await click(page, "Create an agency");
  await page.getByLabel("Agency name").fill("Sample agency");
  await page.getByLabel("Agency time zone").selectOption("UTC");
  await page.getByLabel("Your name").fill("Owner");
  await loginFields(page, address, password);
  await click(page, "Create agency");
  await checkCalendar(page);
  await click(page, "Add your first vehicle");
  await page.getByLabel("Make and model").fill("Test car");
  await page.getByLabel("License plate").fill("AA-123");
  await page.getByLabel("Category").fill("Compact");
  await click(page, "Add vehicle");
  await expect(page.getByText("Test car")).toBeVisible();
  await signOut(page);
  await loginFields(page, address, password);
  await click(page, "Sign in");
  await checkCalendar(page);
  await click(page, "Team");
  const employees: Page[] = [];
  for (const name of ["First", "Second"]) {
    const email = randomUUID() + "@example.test";
    await click(page, "Invite employee");
    await page.getByLabel("Employee email").fill(email);
    await click(page, "Create invitation link");
    const url = await page.getByLabel("Invitation link").inputValue();
    await click(page, "Close");
    const employee = await browser.newPage();
    await observe(employee);
    employees.push(employee);
    await employee.goto(url);
    await employee.getByLabel("Your name").fill(name);
    await loginFields(employee, email, password);
    await click(employee, "Join your team");
    await checkCalendar(employee);
    await employee.goto("/app#team");
    await employee.reload();
    await checkCalendar(employee);
    expect((await employee.request.get("/api/v1/site")).status()).toBe(403);
    await expect(employee.getByRole("button", { name: "Team" })).toHaveCount(0);
    await click(employee, "New booking");
    await employee.getByLabel("Customer name").fill(name + " customer");
    await employee.getByLabel("Pickup", { exact: true }).fill("2037-01-01T09:00");
    await employee.getByLabel("Return", { exact: true }).fill("2037-01-02T09:00");
    await employee.getByRole("combobox", { name: "Vehicle", exact: true }).selectOption({ index: 1 });
  }
  const requests = employees.map((p) => p.waitForResponse((r) => r.url().endsWith("/bookings")));
  await Promise.all(employees.map((employee) => click(employee, "Confirm booking")));
  const responses = await Promise.all(requests);
  expect(responses.map((r) => r.status()).sort()).toEqual([200, 409]);
  const conflict = employees[responses.findIndex((response) => response.status() === 409)];
  await expect(conflict.getByText(/This car is already reserved/)).toBeVisible();
  await expect(conflict.getByLabel("Customer name")).toHaveValue(/customer/);
  await page.reload();
  await expect(page.locator(".top nav [aria-current]")).toHaveText("Team");
  await click(page, "Bookings");
  await expect(page.locator(".list-row")).toHaveCount(1);
  await page.locator(".list-row").click();
  await page.getByRole("combobox", { name: "Pickup assigned to" }).selectOption({ label: "First" });
  await click(page, "Save assignment");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await employees[0].reload();
  await click(employees[0], "Bookings");
  await employees[0].locator(".list-row").click();
  await expect(employees[0].getByRole("button", { name: "Release handover" })).toBeVisible();
  await click(employees[0], "Close");
  await click(page, "Team");
  page.once("dialog", (d) => d.accept());
  await page
    .locator(".list-row")
    .filter({ hasText: "First" })
    .getByRole("button", { name: "Revoke access" })
    .click();
  await expect(page.getByText("First", { exact: true })).toHaveCount(0);
  expect((await employees[0].request.get("http://127.0.0.1:3310/api/v1/workspace")).status()).toBe(
    401,
  );
  await click(page, "Bookings");
  await page.locator(".list-row").click();
  await expect(page.getByRole("combobox", { name: "Pickup assigned to" })).toHaveValue("");
  for (const person of employees) await person.close();
});

test("demo calendar captures holds, preserves changes and handles return clearance", async ({
  page,
}) => {
  await openDemo(page);
  const sample = page.getByRole("button", { name: /Youssef Amrani/ });
  await expect(sample).toContainText("09:00");
  await sample.click();
  await click(page, "Record return");
  await click(page, "Fleet");
  await page.getByRole("button", { name: /Volkswagen Golf.*Needs clearance/ }).click();
  await click(page, "Confirm inspection and cleaning complete");
  await expect(page.getByRole("button", { name: /Volkswagen Golf.*Available/ })).toBeVisible();
  await click(page, "Calendar");
  await click(page, "New booking");
  await page.getByRole("combobox", { name: "Type", exact: true }).selectOption("hold");
  await page.getByLabel("Customer name").fill("Example renter");
  await page.getByLabel("Pickup", { exact: true }).fill("2037-03-02T09:00");
  await page.getByLabel("Return", { exact: true }).fill("2037-03-04T12:00");
  await page.getByRole("combobox", { name: "Vehicle", exact: true }).selectOption({ index: 2 });
  await click(page, "Place hold");
  await page.getByRole("button", { name: /Example renter/ }).click();
  await click(page, "Confirm booking");
  await page.reload();
  await click(page, "Bookings");
  await page.getByRole("button", { name: /Example renter/ }).click();
  await click(page, "Edit details");
  await page.getByRole("combobox", { name: "Vehicle", exact: true }).selectOption({ index: 3 });
  await click(page, "Save changes");
  await page.getByRole("button", { name: /Example renter.*Renault Clio/ }).click();
  await click(page, "Cancel booking");
  await click(page, "Confirm cancellation");
  await expect(page.getByRole("button", { name: /Example renter.*Cancelled/ })).toBeVisible();
});

test("phone day view opens on today and has no page overflow", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await openDemo(page);
  await expect(page.getByLabel("Calendar view")).toHaveValue("1");
  await expect(page.locator(".strip [aria-pressed=true]")).toHaveCount(1);
  await expect(page.locator(".day-row")).toHaveCount(9);
  await page.setViewportSize({ width: 320, height: 700 });
  expect(await page.locator("nav").evaluate((nav) => nav.scrollWidth <= nav.clientWidth)).toBe(true);
  await page.setViewportSize({ width: 375, height: 812 });
  await click(page, "New booking");
  await expect(page.getByLabel("Customer name")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  await click(page, "Close");
  await page.getByLabel("Calendar view").selectOption("7");
  await expect(page.locator(".bar").first()).toBeVisible();
});

test("a customer's code opens only their quote, accepts it and shows manual settlement", async ({
  page,
  browser,
}) => {
  page.setDefaultTimeout(7500);
  await openDemo(page);
  await click(page, "New booking");
  await page.getByRole("combobox", { name: "Type" }).selectOption("quote");
  await page.getByLabel("Customer name").fill("Travel example");
  await page.getByLabel("Pickup", { exact: true }).fill("2038-05-21T09:00");
  await page.getByLabel("Return", { exact: true }).fill("2038-05-24T09:00");
  await page.getByRole("combobox", { name: "Vehicle" }).selectOption({ index: 1 });
  await page.getByLabel("Rental total").fill("1080");
  await page.getByLabel("Advance due").fill("300");
  await page.getByLabel("Refundable deposit").fill("1500");
  await click(page, "Save quote");
  await click(page, "Bookings");
  await page.getByRole("button", { name: /Travel example/ }).click();
  await click(page, "Customer trip");
  await click(page, "Create private link");
  const url = await page.getByLabel("Trip link").inputValue();
  const code = await page.locator(".access-code").innerText();
  const customer = await browser.newPage({ viewport: { width: 390, height: 840 } });
  await observe(customer);
  customer.setDefaultTimeout(7500);
  await customer.goto(url);
  await customer.getByLabel("Access code").fill(code);
  await click(customer, "View trip");
  await click(customer, "Accept terms and book");
  await expect(customer.getByText("Confirmed", { exact: true })).toBeVisible();
  await customer.getByLabel("Ask about a change or charge").fill("May I arrive late?");
  await click(customer, "Submit request");
  await expect(customer.getByText("Awaiting reply")).toBeVisible();
  await page.reload();
  await click(page, "Bookings");
  await page.getByRole("button", { name: /Travel example/ }).click();
  await click(page, "Customer trip · Reply needed");
  await page.getByRole("textbox", { name: "Response", exact: true }).fill("Yes, until 11 am.");
  await click(page, "Post reply");
  await expect(page.getByText(/Reply · Yes/)).toBeVisible();
  await click(page, "Close");
  await page.getByRole("button", { name: /Travel example/ }).click();
  await click(page, "Payments and deposit");
  for (const [kind, value] of [
    ["collect", "1500"],
    ["rental", "300"],
    ["refund", "1200"],
    ["review", "300"],
  ]) {
    await click(page, "Record entry");
    await page.getByRole("combobox", { name: "Transaction" }).selectOption(kind);
    await page.getByLabel("Amount (MAD)").fill(value);
    if (kind === "review") await page.getByLabel("Reason").fill("Fuel difference");
    await click(page, "Save entry");
  }
  await click(page, "Close");
  await click(page, "Deposits");
  await page.getByRole("button", { name: /Owner review.*MAD.*300/ }).click();
  await expect(page.getByRole("heading", { name: "Owner review (1)" })).toBeVisible();
  await page.getByRole("button", { name: /Travel example/ }).click();
  await click(page, "Approve retention");
  await page.getByLabel("Reason").fill("Agreed with customer");
  await click(page, "Save entry");
  await expect(page.getByText("Retention approved")).toBeVisible();
  await click(customer, "Refresh");
  await expect(customer.getByText("Yes, until 11 am.")).toBeVisible();
  await expect(customer.getByText("Retention approved")).toBeVisible();
  await expect(customer.getByText(/-05 · For #.+-04/)).toBeVisible();
  expect(await customer.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
    true,
  );
  await click(page, "Close");
  await expect(page.getByRole("heading", { name: "Owner review (0)" })).toBeVisible();
  await click(page, "Bookings");
  await page.getByRole("button", { name: /Travel example/ }).click();
  await click(page, "Customer trip");
  page.once("dialog", (d) => d.accept());
  await click(page, "Revoke customer access");
  await expect(page.getByText("Create private link")).toBeVisible();
  await click(customer, "Refresh");
  await expect(customer.getByText("Open your trip")).toBeVisible();
  await customer.close();
});

test("a phone resumes an interrupted inspection and the private trip gets a paired condition report", async ({
  page,
  browser,
}) => {
  page.setDefaultTimeout(8000);
  await page.setViewportSize({ width: 390, height: 850 });
  await openDemo(page);
  await click(page, "Fleet");
  await click(page, "Add vehicle");
  await page.getByLabel("Make and model").fill("Sample van");
  await page.getByLabel("License plate").fill("PHOTO 42");
  await page.getByLabel("Category").fill("Van");
  await page.getByRole("dialog").getByRole("button", { name: "Add vehicle" }).click();
  await page.getByRole("button", { name: /Sample van/ }).click();
  await click(page, "New booking");
  await page.getByLabel("Customer name").fill("Test van rental");
  await click(page, "Confirm booking");
  const openTrip = async () => {
    await click(page, "Bookings");
    await page.getByRole("button", { name: /Test van rental/ }).click();
  };
  await openTrip();
  await click(page, "Pickup inspection");
  await page.route("**/api/v1/photo", (r) => r.abort(), { times: 1 });
  await expect(page.getByText("0 of 4 saved")).toBeVisible();
  await page.locator(".photo-guide button").first().click();
  await expect(page.getByLabel("Camera front")).toBeFocused();
  await expect(page.getByLabel("Camera front")).toHaveAttribute("capture", "environment");
  await page.getByLabel("Odometer (km)").fill("7010");
  await page.getByLabel("Fuel (%)").fill("65");
  const front = page.getByLabel("Photo front");
  await front.setInputFiles("public/fleet.png");
  await expect(page.getByText(/Upload interrupted/)).toBeVisible();
  await expect(page.getByText("0 of 4 saved")).toBeVisible();
  await page.reload();
  await click(page, "Overview");
  await page.getByRole("button", { name: /Inspection drafts.*Resume on this device/ }).click();
  await expect(page.getByText(/1 pending photo/)).toBeVisible();
  await click(page, "Resume inspection");
  await expect(page.getByRole("img", { name: "Pending front photo" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Confirm pickup inspection" })).toBeDisabled();
  await expect(page.getByLabel("Odometer (km)")).toHaveValue("7010");
  await expect(page.getByLabel("Fuel (%)")).toHaveValue("65");
  await click(page, "Retry");
  await expect(page.getByText("1 of 4 saved")).toBeVisible();
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  await page.getByLabel("Odometer (km)").fill("7010");
  await page.getByLabel("Fuel (%)").fill("65");
  await page.getByLabel("Reason for missing exterior photos").fill("Simulated capture");
  await click(page, "Confirm pickup inspection");
  await openTrip();
  await click(page, "Return inspection");
  await expect(page.getByText("0 of 4 saved")).toBeVisible();
  await page.getByLabel("Photo front").setInputFiles("public/fleet.png");
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  await page.getByLabel("Odometer (km)").fill("7410");
  await page.getByLabel("Fuel (%)").fill("55");
  await page.getByLabel("Reason for missing exterior photos").fill("Simulated capture");
  await click(page, "Confirm return inspection");
  await openTrip();
  await click(page, "Compare condition");
  await expect(page.getByRole("img")).toHaveCount(2);
  await click(page, "Close");
  await openTrip();
  await click(page, "Customer trip");
  await click(page, "Create private link");
  const url = await page.getByLabel("Trip link").inputValue();
  const code = await page.locator(".access-code").innerText();
  const customer = await browser.newPage();
  await observe(customer);
  await customer.goto(url);
  await customer.getByLabel("Access code").fill(code);
  await click(customer, "View trip");
  await expect(customer.getByRole("img")).toHaveCount(2);
  await expect(customer.getByText("7,410 km")).toBeVisible();
  await click(customer, "I reviewed the pickup report");
  await expect(customer.getByText(/Reviewed by customer/)).toBeVisible();
  await customer.getByLabel("Concerning").selectOption({ label: "PHOTO 42 · Return inspection" });
  await customer.getByLabel("Ask about a change or charge").fill("Please check the bumper.");
  await click(customer, "Submit request");
  await expect(customer.getByText(/Return inspection · PHOTO 42/)).toBeVisible();
  await page.reload();
  await click(page, "Overview");
  await page.getByRole("button", { name: /Test van rental.*Reply needed/ }).click();
  await expect(page.getByText(/Return inspection · PHOTO 42/)).toBeVisible();
  await expect(page.getByText("Please check the bumper.")).toBeVisible();
  await customer.close();
});

test("owner reviews an import, traces an opening deposit and downloads their agency records", async ({
  page,
}) => {
  page.setDefaultTimeout(8000);
  await openDemo(page);
  await click(page, "Overview");
  await click(page, "Import and export");
  const headings = "plate,model,category,customer,phone,pickup,return,currency,rental,deposit,held";
  const csv =
    headings +
    "\nIMPORT-123,Test hatchback,Small,Example guest,,2041-05-01T14:00:00Z,2041-05-04T14:00:00Z,EUR,123.45,500,400";
  await page
    .getByLabel("CSV file")
    .setInputFiles({ name: "test.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  await click(page, "Preview import");
  await expect(page.getByText(/Held · EUR/)).toBeVisible();
  await click(page, "Confirm 1 reviewed row");
  await click(page, "Deposits");
  await page.getByRole("button", { name: /Held deposits.*EUR.*400/ }).click();
  await expect(page.getByLabel("Filter by currency")).toHaveValue("EUR");
  await expect(page.locator(".list-row")).toHaveCount(1);
  await page.getByRole("button", { name: /Example guest/ }).click();
  await expect(page.getByText("Imported opening balance")).toBeVisible();
  await click(page, "Close");
  await click(page, "Overview");
  await click(page, "Agency activity");
  await expect(page.getByText("Imported data")).toBeVisible();
  await click(page, "Close");
  await click(page, "Import and export");
  const download = page.waitForEvent("download");
  await click(page, "Export JSON");
  const file = await download;
  const { readFile } = await import("node:fs/promises");
  const archive = JSON.parse(await readFile(await file.path(), "utf8"));
  expect(archive.vehicles).toHaveLength(10);
  expect(archive.bookings.at(-1).ledger[0].amount).toBe(40000);
  expect(archive).not.toHaveProperty("team");
});

test("a vehicle swap preserves the first report and deposit through an agreed extension", async ({
  page,
}) => {
  page.setDefaultTimeout(7500);
  await openDemo(page);
  await click(page, "Fleet");
  await click(page, "Add vehicle");
  await page.getByLabel("Make and model").fill("Replacement van");
  await page.getByLabel("License plate").fill("SWAP 12");
  await page.getByLabel("Category").fill("Van");
  await page.getByRole("dialog").getByRole("button", { name: "Add vehicle" }).click();
  await click(page, "Bookings");
  const rental = page.getByRole("button", { name: /Sofia Rossi/ });
  await rental.click();
  await click(page, "Return inspection");
  const record = async (mileage: string) => {
    await page.getByLabel("Odometer (km)").fill(mileage);
    await page.getByLabel("Fuel (%)").fill("70");
    await page.getByLabel("Reason for missing exterior photos").fill("Synthetic handover");
  };
  await record("36120");
  await page.getByLabel("After return").selectOption({ label: "Swap to Replacement van · SWAP 12" });
  await click(page, "Confirm return inspection");
  await expect(rental).toContainText("Replacement van");
  await rental.click();
  await expect(page.getByRole("button", { name: "Record pickup", exact: true })).toHaveCount(0);
  await click(page, "Pickup inspection");
  await record("500");
  await click(page, "Confirm pickup inspection");
  await expect(rental).toContainText("On rent");
  await rental.click();
  await click(page, "Extend rental");
  await page.getByLabel(/Additional rental fee/).fill("25");
  await click(page, "Confirm agreed extension");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.reload();
  await click(page, "Bookings");
  await rental.click();
  await expect(
    page
      .locator(".summary div")
      .filter({ hasText: "Deposit held" })
      .getByText(/1,500.00/),
  ).toBeVisible();
  await expect(page.getByText(/1,075.00/).first()).toBeVisible();
  await click(page, "Compare condition");
  await page.getByText(/Previous vehicle/).click();
  await expect(page.getByText("36,120 km")).toBeVisible();
  await expect(page.getByText("500 km", { exact: true })).toBeVisible();
});

test("owner defaults reach the next booking and guard the calendar until cleaning ends", async ({
  page,
}) => {
  page.setDefaultTimeout(7500);
  await openDemo(page);
  await click(page, "Overview");
  await click(page, "Agency settings");
  await page.getByLabel("Turnaround time (minutes)").fill("90");
  await page.getByLabel("Default currency").selectOption("EUR");
  await page.getByLabel("Pickup instructions").fill("Station office, door 3");
  await page.getByLabel("Require guided inspections").check();
  await click(page, "Save settings");
  await click(page, "Calendar");
  await click(page, "New booking");
  await page.getByLabel("Customer name").fill("Buffer customer");
  await page.getByLabel("Pickup", { exact: true }).fill("2041-05-08T09:00");
  await page.getByLabel("Return", { exact: true }).fill("2041-05-10T12:00");
  await page.getByRole("combobox", { name: "Vehicle" }).selectOption({ index: 1 });
  await expect(page.getByLabel("Pickup instructions")).toHaveValue("Station office, door 3");
  await page.getByLabel("Add pricing and deposit").check();
  await expect(page.getByLabel("Currency")).toHaveValue("EUR");
  await page.getByLabel("Rental total").fill("123");
  await click(page, "Confirm booking");
  await expect(page.locator(".turnaround")).toBeVisible();
  await click(page, "New booking");
  await page.getByLabel("Pickup", { exact: true }).fill("2041-05-10T13:29");
  await page.getByLabel("Return", { exact: true }).fill("2041-05-11T12:00");
  const golf = page.getByRole("option", { name: /Volkswagen Golf/ });
  await expect(golf).toBeDisabled();
  await page.getByLabel("Pickup", { exact: true }).fill("2041-05-10T13:30");
  await expect(golf).toBeEnabled();
});

test("automated accessibility checks on the desk and the booking form", async ({ page }) => {
  test.setTimeout(90000);
  await openDemo(page);
  for (const name of [
    "Overview",
    "Fleet",
    "Bookings",
    "Team",
    "Deposits",
    "Calendar",
    "New booking",
  ]) {
    await click(page, name);
    const result = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    const violations = result.violations.map((v) => ({
      id: v.id,
      target: v.nodes[0].target,
      problem: v.nodes[0].failureSummary,
    }));
    expect.soft(violations, name).toEqual([]);
  }
});

test("a customer compares a quote on a phone and books the second vehicle with its own terms", async ({
  page,
  browser,
}) => {
  page.setDefaultTimeout(8500);
  await openDemo(page);
  await click(page, "New booking");
  await page.getByRole("combobox", { name: "Type" }).selectOption("quote");
  await page.getByLabel("Customer name").fill("Option guest");
  await page.getByLabel("Pickup", { exact: true }).fill("2042-05-21T09:00");
  await page.getByLabel("Return", { exact: true }).fill("2042-05-24T09:00");
  await page.getByRole("combobox", { name: "Vehicle", exact: true }).selectOption({ index: 1 });
  await page.getByLabel("Pickup instructions").fill("Terminal 3, ground floor");
  await page.getByLabel("Rental total").fill("900");
  await page.getByLabel("Refundable deposit").fill("1200");
  await click(page, "Add vehicle option");
  const alternative = page.getByRole("group", { name: "Option 2" });
  await alternative.getByLabel("Alternative vehicle").selectOption({ index: 2 });
  await alternative.getByLabel("Rental total").fill("1100");
  await alternative.getByLabel("Advance due").fill("250");
  await alternative.getByLabel("Refundable deposit").fill("1750");
  await alternative.getByLabel("Rental terms").fill("Extra driver included.");
  await click(page, "Save quote");
  await click(page, "Bookings");
  const row = page.getByRole("button", { name: /Option guest/ });
  await row.click();
  await click(page, "Customer trip");
  await click(page, "Create private link");
  const customer = await browser.newPage({ viewport: { width: 375, height: 800 } });
  await observe(customer);
  customer.setDefaultTimeout(8000);
  await customer.goto(await page.getByLabel("Trip link").inputValue());
  await customer.getByLabel("Access code").fill(await page.locator(".access-code").innerText());
  await click(customer, "View trip");
  await expect(customer.getByRole("radio")).toHaveCount(2);
  await expect(customer.getByRole("button", { name: "Add to calendar" })).toHaveCount(0);
  await customer.getByRole("radio", { name: /Dacia Duster/ }).check();
  await expect(customer.getByText("Extra driver included.")).toBeVisible();
  await expect(customer.getByText("Terminal 3, ground floor")).toBeVisible();
  expect(
    await customer.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBeTruthy();
  await click(customer, "Accept terms and book");
  await expect(customer.getByText("Confirmed", { exact: true })).toBeVisible();
  await expect(customer.getByRole("heading", { name: "Dacia Duster" })).toBeVisible();
  await expect(customer.getByText(/1,750.00/)).toBeVisible();
  await page.reload();
  await click(page, "Bookings");
  await expect(row).toContainText("Dacia Duster");
  await expect(row).toContainText("Confirmed");
  await customer.close();
});

test("a customer saves pickup directions and gets an approved later pickup", async ({
  page,
  browser,
}) => {
  page.setDefaultTimeout(8500);
  await openDemo(page);
  await click(page, "New booking");
  await page.getByLabel("Customer name").fill("Arrival example");
  await page.getByLabel("Pickup", { exact: true }).fill("2042-05-21T09:00");
  await page.getByLabel("Return", { exact: true }).fill("2042-05-24T09:00");
  await page.getByRole("combobox", { name: "Vehicle", exact: true }).selectOption({ index: 1 });
  await page.getByLabel("Pickup instructions").fill("West entrance, desk 2");
  await click(page, "Confirm booking");
  await click(page, "Bookings");
  const row = page.getByRole("button", { name: /Arrival example/ });
  await row.click();
  await click(page, "Customer trip");
  await click(page, "Create private link");
  const code = await page.locator(".access-code").innerText();
  const ctx = await browser.newContext({ viewport: { width: 375, height: 800 } });
  const customer = await ctx.newPage();
  await observe(customer);
  customer.setDefaultTimeout(8500);
  await customer.goto(await page.getByLabel("Trip link").inputValue());
  await customer.getByLabel("Access code").fill(code);
  await click(customer, "View trip");
  const download = customer.waitForEvent("download");
  await click(customer, "Save pickup details offline");
  const { readFile } = await import("node:fs/promises");
  const text = await readFile(await (await download).path(), "utf8");
  expect(text).toContain("West entrance, desk 2");
  expect(text).not.toContain(code);
  expect(text).not.toContain("Arrival example");
  expect(text).not.toContain("/trip");
  await expect(customer.locator('[aria-current="step"]')).toHaveText("2Booked");
  const calendar = customer.waitForEvent("download");
  await click(customer, "Add to calendar");
  const event = await readFile(await (await calendar).path(), "utf8");
  expect(event).toMatch(/DTSTART:20420521T\d{6}Z\r\nDTEND:20420524T\d{6}Z/);
  expect(event).not.toMatch(/West entrance|Arrival example|\/trip|access code/i);
  await customer.getByLabel("Request type").selectOption("pickup");
  await customer.getByLabel("Requested pickup time").fill("2042-05-21T11:30");
  await customer.getByLabel("Ask about a change or charge").fill("My train has been delayed.");
  await click(customer, "Submit request");
  await expect(customer.getByText("Awaiting reply")).toBeVisible();
  await expect(customer.locator(".prices time").first()).toContainText("2042 09:00");
  await page.reload();
  await click(page, "Overview");
  await page.getByRole("button", { name: /Arrival example.*Reply needed/ }).click();
  await page.getByLabel("Decision").selectOption("approved");
  await page.getByRole("textbox", { name: "Response", exact: true }).fill("We will meet you then.");
  await click(page, "Confirm decision");
  await expect(page.getByText(/approved · Agreement 2/i)).toBeVisible();
  await click(customer, "Refresh");
  await expect(customer.getByText(/approved · Agreement 2/i)).toBeVisible();
  await expect(customer.locator(".prices")).toContainText("11:30");
  await expect(customer.getByText("We will meet you then.")).toBeVisible();
  const report = await new AxeBuilder({ page: customer })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(report.violations.map((v) => [v.id, v.nodes[0].target])).toEqual([]);
  await ctx.close();
});

test("return clearance leaves the deposit in the settlement queue until its refund is recorded", async ({
  page,
}) => {
  page.setDefaultTimeout(8000);
  await openDemo(page);
  await page.getByRole("button", { name: /Youssef Amrani/ }).click();
  await click(page, "Record return");
  await click(page, "Fleet");
  await page.getByRole("button", { name: /Volkswagen Golf.*Needs clearance/ }).click();
  await click(page, "Confirm inspection and cleaning complete");
  await click(page, "Overview");
  await expect(page.getByRole("button", { name: /Youssef Amrani.*Deposit to settle/ })).toBeVisible();
  await click(page, "Deposits");
  await page.getByRole("button", { name: /To settle.*MAD.*1,500/ }).click();
  await expect(page.getByRole("heading", { name: "To settle (1)" })).toBeVisible();
  await page.getByLabel("Search deposits").fill("12458");
  await page.getByRole("button", { name: /Youssef Amrani/ }).click();
  await click(page, "Record entry");
  await expect(page.getByLabel("Transaction")).toHaveValue("refund");
  await expect(page.getByLabel("Amount (MAD)")).toHaveValue("1500.00");
  await page.getByLabel("Receipt reference or note").fill("Fictional refund");
  await click(page, "Save entry");
  await expect(page.getByText("Fictional refund")).toBeVisible();
  await click(page, "Close");
  await expect(page.getByRole("heading", { name: "To settle (0)" })).toBeVisible();
  await click(page, "Overview");
  await expect(page.getByRole("button", { name: /Youssef Amrani.*Deposit to settle/ })).toHaveCount(
    0,
  );
});

test("a local draft can be discarded without removing an uploaded angle or leaking to another account", async ({
  page,
}) => {
  page.setDefaultTimeout(9000);
  await openDemo(page);
  await signOut(page);
  const email = randomUUID() + "@example.test",
    password = randomUUID();
  await click(page, "Create an agency");
  await page.getByLabel("Agency name").fill("Draft agency");
  await page.getByLabel("Agency time zone").selectOption("UTC");
  await page.getByLabel("Your name").fill("Test staff");
  await loginFields(page, email, password);
  await click(page, "Create agency");
  await click(page, "Add your first vehicle");
  await page.getByLabel("Make and model").fill("Demo wagon");
  await page.getByLabel("License plate").fill("DRAFT-1");
  await page.getByLabel("Category").fill("Compact");
  await click(page, "Add vehicle");
  await click(page, "New booking");
  await page.getByLabel("Customer name").fill("Example handover");
  await page.getByRole("combobox", { name: "Vehicle", exact: true }).selectOption({ index: 1 });
  await click(page, "Confirm booking");
  const openInspection = async () => {
    await click(page, "Bookings");
    await page.getByRole("button", { name: /Example handover/ }).click();
    await click(page, "Pickup inspection");
  };
  await openInspection();
  await page.getByLabel("Odometer (km)").fill("1200");
  await page.getByLabel("Photo front").setInputFiles("public/fleet.png");
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  await click(page, "Close");
  await signOut(page);
  await click(page, "Create an agency");
  await page.getByLabel("Agency name").fill("Another test desk");
  await page.getByLabel("Agency time zone").selectOption("UTC");
  await page.getByLabel("Your name").fill("Another owner");
  await loginFields(page, randomUUID() + "@example.test", randomUUID());
  await click(page, "Create agency");
  const drafts = async () => {
    await page.getByRole("button", { name: /Account and agency/ }).click();
    await page.getByRole("button", { name: /Inspection drafts/ }).click();
  };
  await drafts();
  await expect(page.getByText("No local inspection drafts")).toBeVisible();
  await click(page, "Close");
  await signOut(page);
  await loginFields(page, email, password);
  await click(page, "Sign in");
  await drafts();
  await expect(page.getByText(/Pickup · Demo wagon/)).toBeVisible();
  await click(page, "Discard");
  await click(page, "Keep draft");
  await click(page, "Discard");
  await click(page, "Delete local draft");
  await expect(page.getByText("No local inspection drafts")).toBeVisible();
  await click(page, "Close");
  await openInspection();
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Odometer (km)")).toHaveValue("");
});

test("mobile staff can page through earlier bookings, search them and revisit a closed ledger", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await openDemo(page);
  const desk = await (await page.request.get("/api/v1/workspace")).json();
  const headers = { Origin: "http://127.0.0.1:3310", "X-Staff-Id": desk.actor.id };
  async function send(action: string, data: object) {
    const response = await page.request.post("/api/v1/" + action, {
      data,
      headers: { ...headers, "Idempotency-Key": randomUUID() },
    });
    expect(response.status()).toBe(200);
    return response.json();
  }
  for (let index = 1; index <= 41; index++) {
    const { id } = await send("bookings", {
      vehicleId: desk.vehicles[0].id,
      title: "Archive guest " + String(index).padStart(2, "0"),
      phone: "555-00" + index,
      start: "2044-03-01T12:00:00Z",
      end: "2044-03-02T12:00:00Z",
      status: "confirmed",
      terms: {
        currency: "GBP",
        rental: 40000,
        deposit: 150000,
        advance: 0,
        conditions: "Test terms",
      },
    });
    await send("transition", { id, revision: 1, action: "cancel" });
  }
  const invalid = await page.request.post("/api/v1/history", {
    data: { before: "invalid" },
    headers,
  });
  expect(invalid.status()).toBe(422);
  const switched = await page.request.post("/api/v1/history", {
    data: { before: "9999" },
    headers: { ...headers, "X-Staff-Id": randomUUID() },
  });
  expect(switched.status()).toBe(409);
  await page.reload();
  await checkCalendar(page);
  await click(page, "Bookings");
  const row = page.getByRole("button", { name: /Archive guest 01/ });
  await expect(row).toHaveCount(0);
  await click(page, "Earlier bookings");
  await expect(page.getByText("Page 1 · 20 results")).toBeVisible();
  await click(page, "Next page");
  await expect(row).toBeVisible();
  await expect(page.getByRole("button", { name: "Next page" })).toBeDisabled();
  await click(page, "Previous page");
  await expect(page.getByText("Page 1 · 20 results")).toBeVisible();
  await click(page, "Current and recent");
  const search = page.getByRole("searchbox", { name: "Search bookings" });
  await search.fill("Archive guest 02");
  await search.fill("Archive guest 01");
  await expect(row).toBeVisible();
  await expect(page.getByRole("button", { name: /Archive guest 02/ })).toHaveCount(0);
  await page.getByLabel("Booking status").selectOption("cancelled");
  await expect(row).toContainText("2044");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  await row.click();
  await click(page, "Customer trip");
  await click(page, "Create private link");
  await expect(page.getByText(/Access expires/)).toBeVisible();
  page.once("dialog", (d) => d.accept());
  await click(page, "Revoke customer access");
  await expect(page.getByRole("button", { name: "Create private link" })).toBeVisible();
  await click(page, "Close");
  await click(page, "Deposits");
  await page.getByLabel("Deposit view").selectOption("all");
  await page.getByLabel("Filter by currency").selectOption("GBP");
  await page.getByLabel("Search deposits").fill("Archive guest 01");
  await row.click();
  await expect(page.getByRole("dialog")).toContainText("Archive guest 01");
  await click(page, "Close");
  await click(page, "Search bookings");
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("searchbox").fill("555-001");
  await expect(dialog.getByRole("button", { name: /Archive guest 01/ })).toBeVisible();
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBeTruthy();
});

test("account controls end other sessions, rotate the password and recover once on a phone", async ({
  browser,
  page,
}) => {
  const email = randomUUID() + "@example.test";
  const password = randomUUID();
  await openDemo(page);
  await signOut(page);
  await click(page, "Create an agency");
  await page.getByLabel("Agency name").fill("Demo account");
  await page.getByLabel("Your name").fill("Owner");
  await loginFields(page, email, password);
  await click(page, "Create agency");
  await checkCalendar(page);
  const second = await browser.newPage();
  await observe(second);
  await openDemo(second);
  await signOut(second);
  async function loginSecond(password: string) {
    await loginFields(second, email, password);
    await click(second, "Sign in");
    await checkCalendar(second);
  }
  await loginSecond(password);
  const settings = async (action: string, value: string) => {
    await page.getByRole("button", { name: /Account and agency/ }).click();
    await click(page, "Password and recovery");
    await click(page, action);
    await page.getByLabel("Current password").fill(value);
  };
  const path = "http://127.0.0.1:3310/api/v1/workspace";
  await settings("Sign out other devices", password);
  await click(page, "Sign out other devices");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect((await second.request.get(path)).status()).toBe(401);
  const anotherLogin = await second.request.post("/api/v1/login", {
    data: { email, password },
    headers: { Origin: "http://127.0.0.1:3310" },
  });
  expect(anotherLogin.ok()).toBe(true);
  expect((await second.request.get(path)).status()).toBe(200);
  await settings("Change password", password);
  const changed = randomUUID();
  await page.getByLabel("New password", { exact: true }).fill(changed);
  await page.getByLabel("Confirm new password").fill("different-password");
  await click(page, "Change password");
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("do not match");
  await page.getByLabel("Confirm new password").fill(changed);
  await click(page, "Change password");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect((await second.request.get(path)).status()).toBe(401);
  await page.setViewportSize({ width: 320, height: 700 });
  await settings("Create recovery code", changed);
  await click(page, "Create recovery code");
  const saved = page.locator(".recovery-code");
  await expect(saved).toHaveText(/^[A-F0-9]{5}(-[A-F0-9]{5}){7}$/);
  const code = (await saved.textContent())!;
  expect(
    await page.getByRole("dialog").evaluate((el) => el.scrollWidth <= el.clientWidth),
  ).toBeTruthy();
  await click(page, "I saved the code");
  await signOut(page);
  await click(page, "Use a recovery code");
  const recovered = randomUUID();
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Recovery code", { exact: true }).fill(code);
  await page.getByLabel("New password", { exact: true }).fill(recovered);
  await page.getByLabel("Confirm new password").fill(recovered);
  await click(page, "Reset password");
  await checkCalendar(page);
  const response = await page.request.post("/api/v1/recover", {
    data: { email, code, password: randomUUID() },
    headers: { Origin: "http://127.0.0.1:3310" },
  });
  expect(response.status()).toBe(401);
  await signOut(page);
  await loginFields(page, email, recovered);
  await click(page, "Sign in");
  await checkCalendar(page);
  await second.close();
});

test("a shared phone locks a trip, clears private state on a second link and respects code limits", async ({
  page,
  browser,
}) => {
  await openDemo(page);
  await click(page, "Bookings");
  async function share(name: RegExp) {
    await page.getByRole("button", { name }).click();
    await click(page, "Customer trip");
    await click(page, "Create private link");
    const url = await page.getByLabel("Trip link").inputValue();
    const code = await page.locator(".access-code").innerText();
    await click(page, "Close");
    return { url, code };
  }
  const a = await share(/Youssef Amrani/);
  const b = await share(/Sofia Rossi/);
  const phone = await browser.newPage({ viewport: { width: 320, height: 760 } });
  await observe(phone);
  const response = await phone.goto(a.url);
  expect(response?.headers()["referrer-policy"]).toBe("no-referrer");
  async function unlock(code: string) {
    await phone.getByLabel("Access code").fill(code);
    await click(phone, "View trip");
    await expect(phone.getByRole("heading", { name: "Your trip", exact: true })).toBeVisible();
  }
  await unlock(a.code);
  await expect(phone.getByText("Volkswagen Golf")).toBeVisible();
  expect(await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  const message = phone.getByLabel("Ask about a change or charge");
  await message.fill("This draft belongs to the first trip");
  await phone.goto(b.url);
  await expect(phone.getByLabel("Access code")).toHaveValue("");
  await expect(phone.getByText("Volkswagen Golf")).toHaveCount(0);
  await unlock(b.code);
  await expect(message).toHaveValue("");
  await click(phone, "Lock trip");
  await expect(phone.getByLabel("Access code")).toHaveValue("");
  await expect(phone.getByRole("heading", { name: "Your trip", exact: true })).toHaveCount(0);
  for (let i = 0; i < 10; i++) {
    const res = await phone.request.post(i % 2 ? "/api/v1/trip" : "/api/v1/trip-photo", {
      headers: { Origin: "http://127.0.0.1:3310" },
      data: { token: b.url.split("#")[1], code: "incorrect", id: randomUUID() },
    });
    expect(res.status()).toBe(i === 9 ? 429 : 403);
  }
  await phone.getByLabel("Access code").fill(b.code);
  await click(phone, "View trip");
  await expect(phone.getByText(/Too many incorrect codes/)).toBeVisible();
  await phone.goto(a.url);
  await unlock(a.code);
  await page.reload();
  await expect(page.locator(".top nav [aria-current]")).toHaveText("Bookings");
  await page.getByRole("button", { name: /Sofia Rossi/ }).click();
  await click(page, "Customer trip");
  await expect(page.getByText(/Access paused/)).toBeVisible();
  page.once("dialog", (d) => d.accept());
  await click(page, "Replace link");
  const url = await page.getByLabel("Trip link").inputValue();
  const code = await page.locator(".access-code").innerText();
  await phone.goto(url);
  await unlock(code);
  await phone.close();
});

test("keyboard lookup and booking form return focus to the opening control", async ({ page }) => {
  await openDemo(page);
  const search = page.getByRole("button", { name: "Search bookings", exact: true });
  const dialog = page.getByRole("dialog");
  await search.focus();
  await page.keyboard.press("Enter");
  await expect(dialog.getByRole("button", { name: "Close" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(dialog.getByRole("searchbox")).toBeFocused();
  await page.keyboard.type("Youssef");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(dialog.getByRole("button", { name: /Youssef Amrani/ })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(dialog.getByRole("heading", { name: /Booking #/ })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(search).toBeFocused();
  const create = page.getByRole("button", { name: "New booking", exact: true });
  await create.focus();
  await page.keyboard.press("Space");
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(create).toBeFocused();
});

test("a dispatcher drills from Overview into the manifest, available fleet and daily register", async ({
  page,
}) => {
  page.setDefaultTimeout(8000);
  await openDemo(page);
  await page.goto("/#overview");
  await expect(page.getByRole("heading", { name: "Overview", exact: true })).toBeVisible();
  await page.getByLabel("Forecast range").selectOption("14");
  await click(page, "Show fleet load");
  await expect(page.getByRole("button", { name: /vehicles, open schedule/ })).toHaveCount(14);
  await page.locator(".planner summary").click();
  await expect(page.locator(".planner tbody tr")).toHaveCount(14);
  await page.locator(".planner .column").first().press("Enter");
  await expect(page.getByRole("heading", { name: /Assignments \(/ })).toBeVisible();
  await click(page, "Close");
  await expect(page.locator(".planner .column").first()).toBeFocused();
  const count = Number(await page.locator(".ring-legend button strong").first().innerText());
  await page.getByRole("button", { name: /Available now/ }).click();
  await expect(page.locator(".fleet-list button.fleet-grid")).toHaveCount(count);
  await expect(page.locator(".quick-choices [aria-pressed=true]")).toContainText("Available");
  await click(page, "Overview");
  await page.getByLabel("Register activity").selectOption("deposits");
  await page.getByLabel("Register range").selectOption("30");
  const download = page.waitForEvent("download");
  await click(page, "CSV");
  const { readFile } = await import("node:fs/promises");
  const csv = await readFile(await (await download).path(), "utf8");
  const rows = csv.split("\r\n");
  expect(rows).toHaveLength(31);
  expect(rows[0]).toContain("Deposits received");
  expect(rows.at(-1)).toMatch(/,MAD,0.00,0.00,6000.00,0.00,0.00$/);
  expect(csv).not.toContain("Youssef");
  await page.getByRole("button", { name: /Deposits held/ }).click();
  await expect(page.getByLabel("Filter by currency")).toHaveValue("MAD");
  await page.getByLabel("Sort deposits").selectOption("value");
  await expect(page.locator(".funds")).toContainText("Open rentals");
});

test("finder carries times and car through booking and a repeat guest starts fresh", async ({
  page,
}) => {
  page.setDefaultTimeout(9000);
  await openDemo(page);
  await click(page, "Find a car");
  await page.getByLabel("Available from").fill("2046-05-15T09:30");
  await expect(page.locator(".matches button")).toHaveCount(0);
  await click(page, "3 days");
  await page
    .locator(".matches")
    .getByRole("button", { name: /Volkswagen Golf/ })
    .click();
  const modal = page.getByRole("dialog");
  await expect(modal.getByLabel("Pickup", { exact: true })).toHaveValue("2046-05-15T09:30");
  await expect(modal.getByLabel("Return", { exact: true })).toHaveValue("2046-05-18T09:30");
  await expect(modal.locator("select option:checked").last()).toContainText("Volkswagen Golf");
  await modal.getByLabel("Customer name").fill("Repeat tester");
  await modal.getByLabel("Phone").fill("555-1234");
  await modal.getByLabel("Add pricing and deposit").check();
  await modal.getByLabel("Rental total").fill("100");
  await modal.getByLabel("Advance due").fill("10");
  await modal.getByLabel("Refundable deposit").fill("200");
  await click(page, "Confirm booking");
  await expect(modal).toHaveCount(0);
  await expect(page.locator(".matches").getByRole("button", { name: /Volkswagen Golf/ })).toHaveCount(
    0,
  );
  await click(page, "Bookings");
  const guest = page.getByRole("button", { name: /Repeat tester/ });
  await guest.click();
  await click(page, "Cancel booking");
  await click(page, "Confirm cancellation");
  await guest.click();
  await click(page, "Book again");
  await expect(modal.getByLabel("Customer name")).toHaveValue("Repeat tester");
  await expect(modal.getByLabel("Phone")).toHaveValue("555-1234");
  await expect(modal.getByLabel("Pickup", { exact: true })).not.toHaveValue("2046-05-15T09:30");
  await expect(modal.getByLabel("Add pricing and deposit")).not.toBeChecked();
});

test("the team can open unassigned work and find its booking in the queue", async ({ page }) => {
  page.setDefaultTimeout(7500);
  await openDemo(page);
  await click(page, "Team");
  await page.getByLabel("Workload period").selectOption("all");
  await page.locator(".load-row").filter({ hasText: "Unassigned" }).click();
  await page.getByRole("button", { name: /Youssef Amrani/ }).click();
  await expect(page.getByRole("dialog")).toContainText("Volkswagen Golf");
  await click(page, "Close");
  await click(page, "Bookings");
  await page.getByRole("button", { name: /Unassigned/ }).click();
  await page.getByRole("searchbox", { name: "Search bookings" }).fill("12458");
  await expect(page.getByRole("button", { name: /Youssef Amrani/ })).toBeVisible();
});
