import { expect, type Page } from '@playwright/test';

// Which book sits at a 5x5 grid of screen points: any camera movement changes it.
const sample = (page: Page) =>
  page.evaluate(() => {
    const r = document.querySelector('canvas')!.getBoundingClientRect();
    const hits: (string | null)[] = [];
    for (let i = 1; i <= 5; i++) {
      for (let j = 1; j <= 5; j++) hits.push(window.__rts?.screenToBook?.(r.left + (r.width * i) / 6, r.top + (r.height * j) / 6) ?? null);
    }
    return { alt: window.__rts?.cameraAltitude ?? NaN, hits: hits.join('|'), centre: hits[12], frames: window.__rts?.frames?.() ?? 0 };
  });

// Under load the page can go hundreds of ms without a frame, so samples are spaced by rendered frames, not time.
const GAP_FRAMES = 3;

const afterFrames = async (page: Page, from: number) => {
  await page.waitForFunction((n) => (window.__rts?.frames?.() ?? 0) >= n, from + GAP_FRAMES, { timeout: 20_000 });
  return sample(page);
};

/** Waits until a book sits at the canvas centre and the camera has stopped moving across rendered frames. */
export async function cameraSettled(page: Page): Promise<void> {
  await expect
    .poll(
      async () => {
        const a = await sample(page);
        const b = await afterFrames(page, a.frames);
        const c = await afterFrames(page, b.frames);
        return a.centre !== null && a.hits === b.hits && b.hits === c.hits && Math.abs(a.alt - c.alt) < 1e-4;
      },
      { timeout: 30_000 },
    )
    .toBe(true);
}
