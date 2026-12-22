import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// En desarrollo web, /nucleo apunta al servidor local de pruebas. La app instalada no lo usa.
export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
  server: { port: 1420, strictPort: true, host: '127.0.0.1', proxy: { '/nucleo': { target: `http://127.0.0.1:${process.env.NUCLEO ?? 4317}`, rewrite: () => '/' } }, watch: { ignored: ['**/target/**', '**/.datos-dev/**'] } },
})
