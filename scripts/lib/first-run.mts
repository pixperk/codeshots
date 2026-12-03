import type { Page } from "playwright";

/**
 * Get past the studio's first-visit screen.
 *
 * Every suite here opens a clean browser context, which is by definition a
 * first visit — so they all land on the invitation to paste rather than on the
 * editor. Dismissing it by clicking the same button a person would is the
 * honest way through: the suites keep driving the real interface, and if that
 * button ever stops working they find out.
 *
 * Skipping leaves the default snippet in place, which is the state every suite
 * was written against.
 *
 * ---
 *
 * It has to *wait*, and the first version did not.
 *
 * It asked `count()` once, the instant the page's `load` event fired, and
 * returned quietly when the answer was nought. But at `load` the page has not
 * hydrated: there is no Skip button yet, and there is no editor either. So on
 * any machine slower than the one it was written on, the helper looked, saw
 * nothing, decided there was no first-run screen to dismiss, and handed back a
 * page that was still showing it. Every suite then drove a screen that has no
 * canvas and no code box.
 *
 * It failed in the worst possible way, too. The first-run screen carries four
 * template previews, each a real render — so a check like "the studio draws
 * the snippet" counted their paths and passed, and the suite only fell over
 * several steps later, at the first thing that needs the editor. The error
 * named a missing textarea and pointed nowhere near the cause.
 *
 * So this now waits for the page to settle into one state or the other, and
 * races the two so it never waits the full timeout for the case that was never
 * going to happen.
 */
export async function skipFirstRun(page: Page): Promise<void> {
  const skip = page.getByRole("button", { name: /^Skip, and let me look around$/ });
  // `data-pane` is on the editor's own textarea and nothing else, which makes
  // it the one reliable "the studio is up" signal.
  const editor = page.locator("textarea[data-pane]").first();

  await Promise.race([
    skip.waitFor({ state: "visible", timeout: 20_000 }).catch(() => {}),
    editor.waitFor({ state: "attached", timeout: 20_000 }).catch(() => {}),
  ]);

  if ((await skip.count()) === 0) return;
  await skip.click();
  // Dismissing it is one render; drawing the canvas behind it is another.
  await editor.waitFor({ state: "attached", timeout: 20_000 }).catch(() => {});
  await page.waitForTimeout(400);
}
