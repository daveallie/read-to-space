import { expect, test, type Page } from '@playwright/test';
import { cameraSettled } from './camera';

const atlasDone = (page: Page) =>
  expect
    .poll(
      () =>
        page.evaluate(() => {
          const s = window.__rts!.atlasStatus!();
          return s.pending === 0 && s.painted === s.total;
        }),
      { timeout: 150_000 },
    )
    .toBe(true);

// SwiftShader renders slowly, and these tests walk several views.
test.describe.configure({ timeout: 300_000 });

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

test('every book gets painted spine and cover atlas cells, zoomed out in Years and All time', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/demo');
  await page.waitForFunction(() => window.__rts?.ready === true, undefined, { timeout: 30_000 });

  await atlasDone(page);
  const status = await page.evaluate(() => window.__rts!.atlasStatus!());
  expect(status.total).toBeGreaterThan(140);
  expect(status.pages).toBeGreaterThanOrEqual(2);
  await page.screenshot({ path: 'test-results/atlas-years.png' });

  await page.getByRole('button', { name: 'All time' }).first().click();
  await cameraSettled(page);
  await atlasDone(page);
  await page.screenshot({ path: 'test-results/atlas-alltime.png' });

  await page.getByRole('button', { name: 'Years' }).first().click();
  await page.evaluate(() => window.__rts?.flyToStack?.(-2));
  await cameraSettled(page);
  const box = (await page.locator('canvas').first().boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  for (let i = 0; i < 10; i++) await page.mouse.wheel(0, 300);
  await page.mouse.move(box.x + 20, box.y + 20);
  await cameraSettled(page);
  await page.screenshot({ path: 'test-results/atlas-mid.png' });

  // A colour-mode change repaints every spine cell.
  await page.getByRole('button', { name: 'Series' }).first().click();
  await atlasDone(page);

  expect(errors).toEqual([]);
});

test('the atlas repaints after the WebGL context is lost and restored', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/demo');
  await page.waitForFunction(() => window.__rts?.ready === true, undefined, { timeout: 30_000 });
  await atlasDone(page);

  await page.evaluate(() => {
    const ext = document.querySelector('canvas')!.getContext('webgl2')!.getExtension('WEBGL_lose_context')!;
    ext.loseContext();
    setTimeout(() => ext.restoreContext(), 300);
  });
  await expect.poll(() => page.evaluate(() => window.__rts!.atlasStatus!().contextResets), { timeout: 10_000 }).toBe(1);
  await atlasDone(page);
  await page.screenshot({ path: 'test-results/atlas-restored.png' });
  expect(errors.filter((e) => !/context lost/i.test(e))).toEqual([]);
});

test('a very thick book keeps its spine text at the face aspect', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/demo?thick');
  await page.waitForFunction(() => window.__rts?.ready === true, undefined, { timeout: 30_000 });
  await atlasDone(page);

  await page.evaluate(() => window.__rts?.flyToStack?.(-1));
  await cameraSettled(page);
  const box = (await page.locator('canvas').first().boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  for (let i = 0; i < 3; i++) await page.mouse.wheel(0, 300);
  await page.mouse.move(box.x + 20, box.y + 20);
  await cameraSettled(page);
  await page.screenshot({ path: 'test-results/atlas-thick.png' });

  const hits = await page.evaluate(() => {
    const r = document.querySelector('canvas')!.getBoundingClientRect();
    const ids = new Set<string>();
    for (let y = r.top; y < r.bottom; y += 10) ids.add(window.__rts?.screenToBook?.(r.left + r.width / 2, y) ?? '');
    return [...ids];
  });
  expect(hits).toContain('thick:1');
  expect(errors).toEqual([]);
});
