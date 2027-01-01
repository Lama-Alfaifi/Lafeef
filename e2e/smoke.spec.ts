import { expect, test } from "@playwright/test";

/** Public smoke paths that need no account: landing, auth pages, health. */
test.beforeEach(async ({ page }) => {
  // Public stats are mocked so the landing page never calls a real backend.
  await page.route("**/api/public/stats", (route) =>
    route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        students: 120, clubs: 8, events: 30, memberships: 200, improvements: 5,
        featuredClubs: [{ id: "c1", name: "Tech Club", category: "Tech", description: "Build things" }],
        upcomingEvents: [],
      }),
    }),
  );
});

test("landing page renders with mocked public stats", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("Tech Club")).toBeVisible();
});

test("login page renders the sign-in form", async ({ page }) => {
  await page.goto("/login");
  await expect(page.locator("input[type='email']")).toBeVisible();
  await expect(page.locator("input[type='password']")).toBeVisible();
});

test("health endpoint reports ok without secrets", async ({ request }) => {
  const res = await request.get("/api/health");
  expect(res.status()).toBe(200);
  const body = await res.json() as { status: string; checks: { config: Record<string, boolean> } };
  expect(body.status).toBe("ok");
  expect(Object.values(body.checks.config).every((v) => typeof v === "boolean")).toBe(true);
});

test("protected page redirects signed-out visitors to login", async ({ page }) => {
  await page.goto("/home");
  await expect(page).toHaveURL(/\/login/);
});
