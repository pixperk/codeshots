import type { Page } from "playwright";

/**
 * Get past the studio's first-visit screen.
 *
 * Every suite here opens a clean browser context, which is by definition a
 * first visit — so they all now land on the invitation to paste rather than on
 * the editor. Dismissing it by clicking the same button a person would is the
 * honest way through: the suites keep driving the real interface, and if that
 * button ever stops working they find out.
 *
 * Skipping leaves the default snippet in place, which is the state every suite
 * was written against.
 */
export async function skipFirstRun(page: Page): Promise<void> {
  const skip = page.getByRole("button", { name: /^Skip, and let me look around$/ });
  if ((await skip.count()) === 0) return;
  await skip.click();
  await page.waitForTimeout(500);
}
