import { defineConfig } from '@playwright/test'
// Prueba la web tal como se publica: compilada, con el núcleo en WebAssembly y las cabeceras de vercel.json.
export default defineConfig({
  testDir: 'e2e', fullyParallel: false, workers: 2, timeout: 60_000, expect: { timeout: 10_000 }, reporter: 'list',
  use: { baseURL: 'http://127.0.0.1:4173', viewport: { width: 1440, height: 900 }, locale: 'es-ES', permissions: ['clipboard-read', 'clipboard-write'] },
  webServer: { command: 'npx vite build && npx vite preview', port: 4173, timeout: 60_000 },
})
