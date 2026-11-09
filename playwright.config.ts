import { defineConfig } from '@playwright/test';

const port = Number(process.env.E2E_PORT ?? 3000);

export default defineConfig({
  testDir: 'tests/e2e',
  webServer: {
    command: `npx next dev -p ${port}`,
    port,
    reuseExistingServer: true,
  },
  use: {
    baseURL: `http://localhost:${port}`,
    // Headless chromium has no GPU; SwiftShader gives the WebGL scene a software context.
    launchOptions: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
  },
});
