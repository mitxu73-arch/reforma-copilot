import { defineConfig, devices } from '@playwright/test';

/** RC_CHROMIUM permite usar un Chromium ya instalado, sin descargar el de Playwright. */
const launchOptions = { executablePath: process.env.RC_CHROMIUM || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] };
export default defineConfig({
  testDir: 'e2e', fullyParallel: true, workers: 3, timeout: 45_000, reporter: 'list',
  use: { baseURL: 'http://localhost:4173', locale: 'es-ES', timezoneId: 'Europe/Madrid', launchOptions, screenshot: 'only-on-failure' },
  projects: [
    { name: 'escritorio', use: { viewport: { width: 1360, height: 850 } }, testIgnore: /movil/ },
    { name: 'movil', use: { ...devices['Pixel 7'], launchOptions }, testMatch: /movil|accesibilidad/ },
  ],
  webServer: { command: 'npm run preview -- --port 4173 --strictPort', url: 'http://localhost:4173', reuseExistingServer: true },
});
