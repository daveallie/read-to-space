import { defineConfig } from '@playwright/test';

const port = Number(process.env.E2E_PORT ?? 3000);

export default defineConfig({
  testDir: 'tests/e2e',
  // Parallel software-GL pages starve each other; 30 s is too tight for the heavier scenes.
  timeout: 60_000,
  webServer: {
    command: `npx next dev -p ${port}`,
    port,
    reuseExistingServer: true,
    // An empty value beats .env.local, so the proxy treats e2e visitors as logged out (no dev-token redirect from `/`);
    // tests that need /stack set an rts_session cookie instead.
    env: { HARDCOVER_DEV_TOKEN: '' },
  },
  use: {
    baseURL: `http://localhost:${port}`,
    // Headless chromium has no GPU; SwiftShader gives the WebGL scene a software context.
    launchOptions: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
  },
});
