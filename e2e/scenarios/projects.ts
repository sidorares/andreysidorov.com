import type { ScenarioContext } from "coverkill";
import { navLink, waitForApp } from "../lib.ts";

export default async function ({ page, baseURL }: ScenarioContext) {
  await page.goto(`${baseURL}/projects`);
  await waitForApp(page);

  await page.getByRole("link", { name: "react-x11" }).click();
  await waitForApp(page);

  const tocLink = page.locator('aside a[href^="#"]').first();
  if (await tocLink.isVisible()) {
    await tocLink.click();
    await page.waitForTimeout(300);
  }

  await page.getByRole("link", { name: "Introducing react-x11, a desktop UI toolkit" }).click();
  await waitForApp(page);

  await navLink(page, "Projects").click();
  await waitForApp(page);
}
