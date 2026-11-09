import { expect, type Page } from '@playwright/test';

// Which book sits at a 5x5 grid of screen points: any camera movement changes it.
const sample = (page: Page) =>
  page.evaluate(() => {
    const r = document.querySelector('canvas')!.getBoundingClientRect();
    const hits: (string | null)[] = [];
    for (let i = 1; i <= 5; i++) {
      for (let j = 1; j <= 5; j++) hits.push(window.__rts?.screenToBook?.(r.left + (r.width * i) / 6, r.top + (r.height * j) / 6) ?? null);
    }
    return { alt: window.__rts?.cameraAltitude ?? NaN, hits: hits.join('|'), centre: hits[12] };
  });

/** Waits until a book sits at the canvas centre and the camera has stopped moving. */
export async function cameraSettled(page: Page): Promise<void> {
  await expect
    .poll(
      async () => {
        const a = await sample(page);
        await page.waitForTimeout(300);
        const b = await sample(page);
        await page.waitForTimeout(300);
        const c = await sample(page);
        return a.centre !== null && a.hits === b.hits && b.hits === c.hits && Math.abs(a.alt - c.alt) < 1e-4;
      },
      { timeout: 20_000 },
    )
    .toBe(true);
}
