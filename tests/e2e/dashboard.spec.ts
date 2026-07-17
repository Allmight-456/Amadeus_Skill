import { expect, test } from "@playwright/test";

test("judge can replay and inspect the golden path", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { name: "What did the agent actually learn?" })).toBeVisible();
  await expect(page.getByText("GPT-5.6 Sol via Codex CLI")).toBeVisible();
  await expect(page.getByText("No API key · local only")).toBeVisible();

  await page.getByRole("button", { name: "Replay golden path" }).click();
  await expect(
    page.getByText("Replay completed without network or Codex credit usage.", {
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Evidence, not terminal surveillance" }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Skill Registry" }).click();
  await expect(
    page.getByRole("heading", { name: "Only proven procedures stay active" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Run positive query" }).click();
  await expect(
    page.getByText("Selected fix-sqlalchemy-detached-instance"),
  ).toBeVisible();
});
