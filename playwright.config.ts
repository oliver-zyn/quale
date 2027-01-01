import { defineConfig } from '@playwright/test'

const SITE = 'http://localhost:3297'
/** Servidor de desenvolvimento: entrega cada módulo sozinho, e o teste pode trocar um deles. */
const MODULOS = 'http://localhost:4297'

export default defineConfig({
  testDir: 'testes/tela',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  timeout: 20_000,
  expect: { timeout: 5_000 },
  reporter: process.env.CI ? [['list'], ['github']] : 'line',
  use: {
    // O Chromium do Playwright não abre MP4.
    channel: 'chrome',
    headless: true,
    viewport: { width: 1280, height: 800 },
    permissions: ['clipboard-read', 'clipboard-write'],
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'site', testMatch: /site\/.*\.spec\.ts/, use: { baseURL: SITE } },
    { name: 'modulos', testMatch: /modulos\/.*\.spec\.ts/, use: { baseURL: MODULOS } },
    // Abre o painel pronto do disco, sem servidor: rode `npm run premiere` antes.
    { name: 'premiere', testMatch: /tela[\\/]premiere[\\/].*\.spec\.ts/ },
  ],
  webServer: [
    { command: 'npx vite preview --port 3297 --strictPort', url: SITE },
    { command: 'npx vite --port 4297 --strictPort', url: MODULOS },
  ],
})
