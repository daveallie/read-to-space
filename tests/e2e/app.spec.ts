import { expect, test, type Page } from '@playwright/test';
import { todayLocal } from '../../src/lib/domain/dates';
import { sampleLibrary } from '../../src/lib/demo/sampleLibrary';
import type { Library } from '../../src/lib/domain/types';

// The proxy only checks the cookie exists; /api/library is route-mocked wherever it matters.
const signIn = (page: Page) =>
  page.context().addCookies([{ name: 'rts_session', value: 'e2e', url: test.info().project.use.baseURL! }]);

/** Pairs of visible scene labels whose boxes intersect. */
const labelOverlaps = (page: Page) =>
  page.evaluate(() => {
    const boxes = [...document.querySelectorAll<HTMLElement>('[data-label]')]
      .filter((el) => getComputedStyle(el).visibility === 'visible')
      .map((el) => ({ text: el.textContent, r: (el.firstElementChild as HTMLElement).getBoundingClientRect() }));
    const out: string[] = [];
    boxes.forEach((a, i) =>
      boxes.slice(i + 1).forEach((b) => {
        if (a.r.left < b.r.right && b.r.left < a.r.right && a.r.top < b.r.bottom && b.r.top < a.r.bottom) out.push(`${a.text} / ${b.text}`);
      }),
    );
    return out;
  });

const ready = (page: Page) => page.waitForFunction(() => window.__rts?.ready === true, undefined, { timeout: 30_000 });

async function seedCache(page: Page, library: Library) {
  await page.goto('/demo');
  await page.evaluate(
    (lib) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('keyval-store');
        open.onupgradeneeded = () => open.result.createObjectStore('keyval');
        open.onsuccess = () => {
          const tx = open.result.transaction('keyval', 'readwrite');
          tx.objectStore('keyval').put(lib, `rts:library:v2:${lib.userId}`);
          tx.objectStore('keyval').put(lib.userId, 'rts:library:last-user');
          tx.oncomplete = () => {
            open.result.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
        open.onerror = () => reject(open.error);
      }),
    library,
  );
}

test('logged out, / shows the landing page with a Hardcover login link', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Read to Space' })).toBeVisible();
  await expect(page.getByText('See how high your books would stack — and how far you are from space.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Log in with Hardcover' })).toHaveAttribute('href', '/api/auth/login');
  await expect(page.locator('footer')).toContainText('Data from Hardcover');
  await expect(page.locator('footer')).toContainText("We don't store your reading data");
  await ready(page);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'test-results/landing.png' });
});

test('/?login=denied shows a friendly notice', async ({ page }) => {
  await page.goto('/?login=denied');
  await expect(page.getByText("Login cancelled — no worries, the demo's still here.")).toBeVisible();
});

test('/demo footer and header', async ({ page }) => {
  await page.goto('/demo');
  await expect(page.locator('footer')).toContainText("We don't store your reading data");
  await expect(page.locator('footer')).toContainText('Data from Hardcover');
  await expect(page.locator('header')).toContainText('Demo');
  await expect(page.locator('header').getByRole('link', { name: 'Log in with Hardcover' })).toHaveAttribute('href', '/api/auth/login');
  await ready(page);
  await page.waitForTimeout(2000);
  expect(await labelOverlaps(page)).toEqual([]);
  await page.screenshot({ path: 'test-results/demo-desktop.png' });
});

test.describe('phone', () => {
  test.use({ viewport: { width: 375, height: 812 }, hasTouch: true });

  test('/demo panel is a bottom sheet that expands on tap', async ({ page }) => {
    await page.goto('/demo');
    await ready(page);
    const sheet = page.getByTestId('bottom-sheet');
    await expect(sheet).toHaveAttribute('data-expanded', 'false');
    expect((await sheet.boundingBox())!.height).toBeLessThanOrEqual(100);
    await expect(page.getByTestId('altimeter')).toBeVisible();
    expect((await page.getByTestId('altimeter').boundingBox())!.width).toBeLessThanOrEqual(28);
    await page.waitForTimeout(1500);
    expect(await labelOverlaps(page)).toEqual([]);
    await page.screenshot({ path: 'test-results/mobile-collapsed.png' });

    await sheet.getByRole('button', { name: /stats/i }).tap();
    await expect(sheet).toHaveAttribute('data-expanded', 'true');
    expect((await sheet.boundingBox())!.height).toBeGreaterThan(812 * 0.6);
    await page.waitForTimeout(1500);
    expect(await labelOverlaps(page)).toEqual([]);
    await page.screenshot({ path: 'test-results/mobile-expanded.png' });
  });
});

test('/stack with an empty library shows the empty state', async ({ page }) => {
  await page.route('**/api/library', (r) =>
    r.fulfill({ json: { userId: 1, username: 'reader', fetchedAt: new Date().toISOString(), books: [] } }),
  );
  await signIn(page);
  await page.goto('/stack');
  await expect(page.getByText('Your stack starts with your first finished book.')).toBeVisible();
  await expect(page.locator('header')).toContainText('reader');
  await expect(page.locator('header').getByRole('button', { name: 'Log out' })).toBeVisible();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'test-results/stack-empty.png' });
});

test('/stack while fetching shows the loading copy over the scene', async ({ page }) => {
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  await page.route('**/api/library', async (r) => {
    await gate;
    await r.fulfill({ status: 503, json: { error: 'rate_limited' } });
  });
  await signIn(page);
  await page.goto('/stack');
  await expect(page.getByText('Fetching your library from Hardcover…')).toBeVisible();
  await expect(page.locator('canvas')).toBeVisible();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'test-results/stack-loading.png' });
  release();
});

test('/stack on a 503 keeps the cached stack and offers a retry', async ({ page }) => {
  const cached = { ...sampleLibrary(todayLocal()), username: 'cached-reader', fetchedAt: '2020-01-01T00:00:00.000Z' };
  await seedCache(page, cached);
  let calls = 0;
  await page.route('**/api/library', (r) => {
    calls++;
    return r.fulfill({ status: 503, json: { error: 'rate_limited' } });
  });
  await signIn(page);
  await page.goto('/stack');
  await expect(page.getByText("Couldn't reach Hardcover — showing your last saved stack")).toBeVisible();
  await expect(page.locator('header')).toContainText('cached-reader');
  await expect(page.locator('[data-label=stack]').first()).toBeVisible();
  await ready(page);
  await page.screenshot({ path: 'test-results/stack-error.png' });
  await page.getByRole('button', { name: 'Retry' }).click();
  await expect.poll(() => calls).toBeGreaterThanOrEqual(2);
});

test('/stack on a 401 keeps the cached stack and asks to log in again', async ({ page }) => {
  const cached = { ...sampleLibrary(todayLocal()), username: 'cached-reader', fetchedAt: '2020-01-01T00:00:00.000Z' };
  await seedCache(page, cached);
  await page.route('**/api/library', (r) => r.fulfill({ status: 401, json: { error: 'unauthorized' } }));
  await signIn(page);
  await page.goto('/stack');
  await expect(page.getByText('Your Hardcover login expired')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Log in again' })).toHaveAttribute('href', '/api/auth/login');
  await expect(page.locator('header')).toContainText('cached-reader');
  await expect(page.locator('[data-label=stack]').first()).toBeVisible();
});

test('/stack straight after a login never shows another user\'s cached stack', async ({ page }) => {
  const cached = { ...sampleLibrary(todayLocal()), userId: 41, username: 'previous-reader' };
  await seedCache(page, cached);
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  await page.route('**/api/library', async (r) => {
    await gate;
    await r.fulfill({ json: { userId: 42, username: 'new-reader', fetchedAt: new Date().toISOString(), books: [] } });
  });
  await signIn(page);
  await page.goto('/stack?signedin');
  await expect(page.getByText('Fetching your library from Hardcover…')).toBeVisible();
  await expect(page).toHaveURL(/\/stack$/);
  await expect(page.locator('header')).not.toContainText('previous-reader');
  release();
  await expect(page.locator('header')).toContainText('new-reader');
  await page.reload();
  await expect(page.locator('header')).toContainText('new-reader');
  await expect(page.locator('header')).not.toContainText('previous-reader');
});

test.describe('phone book card', () => {
  test.use({ viewport: { width: 375, height: 812 }, hasTouch: true });

  test('a popped book card sits clear of the altimeter', async ({ page }) => {
    await page.goto('/demo');
    await ready(page);
    await page.waitForTimeout(500);
    const id = await page.evaluate(() => {
      const r = document.querySelector('canvas')!.getBoundingClientRect();
      for (let y = r.top + r.height / 2; y < r.bottom; y += 6) {
        for (let x = r.left; x < r.right; x += 6) {
          const hit = window.__rts?.screenToBook?.(x, y);
          if (hit) return hit;
        }
      }
      return null;
    });
    expect(id).toBeTruthy();
    await page.evaluate((b) => window.__rts?.popBook?.(b), id!);
    const card = page.getByTestId('book-card');
    await expect(card).toBeVisible();
    await page.waitForTimeout(1500);
    const c = (await card.boundingBox())!;
    const a = (await page.getByTestId('altimeter').boundingBox())!;
    expect(c.x).toBeGreaterThanOrEqual(a.x + a.width);
    await page.screenshot({ path: 'test-results/mobile-card.png' });
  });
});

test('the proxy sends cookie holders from / to /stack and everyone else from /stack to /', async ({ page }) => {
  const res = await page.request.get('/stack', { maxRedirects: 0 });
  expect(res.status()).toBe(307);
  expect(new URL(res.headers().location, 'http://x').pathname).toBe('/');
  await page.goto('/stack');
  await expect(page).toHaveURL(/\/$/);

  await page.route('**/api/library', (r) => r.fulfill({ status: 401, json: { error: 'unauthorized' } }));
  await signIn(page);
  const res2 = await page.request.get('/', { maxRedirects: 0 });
  expect(res2.status()).toBe(307);
  expect(new URL(res2.headers().location, 'http://x').pathname).toBe('/stack');
  await page.goto('/');
  await expect(page).toHaveURL(/\/stack$/);
});

test('log out clears the session and lands on the landing page', async ({ page }) => {
  await page.route('**/api/library', (r) =>
    r.fulfill({ json: { userId: 1, username: 'reader', fetchedAt: new Date().toISOString(), books: [] } }),
  );
  let posted = 0;
  await page.route('**/api/auth/logout', async (r) => {
    expect(r.request().method()).toBe('POST');
    posted++;
    await page.context().clearCookies();
    await r.fulfill({ status: 204 });
  });
  await signIn(page);
  await page.goto('/stack');
  await page.locator('header').getByRole('button', { name: 'Log out' }).click();
  await expect(page).toHaveURL(/\/$/);
  expect(posted).toBe(1);
  await expect(page.getByRole('link', { name: 'Log in with Hardcover' })).toBeVisible();
});

test('a failed log out shows an error and stays on /stack', async ({ page }) => {
  await page.route('**/api/library', (r) =>
    r.fulfill({ json: { userId: 1, username: 'reader', fetchedAt: new Date().toISOString(), books: [] } }),
  );
  await page.route('**/api/auth/logout', (r) => r.fulfill({ status: 403, body: 'Forbidden' }));
  await signIn(page);
  await page.goto('/stack');
  await page.locator('header').getByRole('button', { name: 'Log out' }).click();
  await expect(page.locator('header').getByRole('alert')).toContainText("Couldn't log out");
  await expect(page).toHaveURL(/\/stack$/);
  await expect(page.locator('header')).toContainText('reader');
});
