import { defineConfig } from '@playwright/test'
// Cada ejecución usa un mundo nuevo y desechable; nunca toca datos reales.
const dir = `${process.env.TMPDIR ?? '/tmp'}/storymachine-e2e-${process.ppid}`
export default defineConfig({
  testDir: 'e2e', workers: 1, timeout: 60_000, reporter: 'list',
  use: { baseURL: 'http://127.0.0.1:1420', viewport: { width: 1440, height: 900 }, locale: 'es-ES' },
  webServer: [
    { command: `cargo run -q -p sm-devserver -- "${dir}" 4327`, port: 4327, timeout: 240_000 },
    { command: 'npx vite', port: 1420, env: { NUCLEO: '4327' } },
  ],
})
