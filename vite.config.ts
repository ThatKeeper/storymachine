import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// La vista previa usa las mismas cabeceras que Vercel, para que las pruebas las ejerciten.
const headers = Object.fromEntries((JSON.parse(readFileSync('vercel.json', 'utf8')) as { headers: { headers: { key: string; value: string }[] }[] }).headers[0].headers.map((h) => [h.key, h.value]))
export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  build: { target: 'es2022', chunkSizeWarningLimit: 900, assetsInlineLimit: 0 },
  worker: { format: 'es' },
  preview: { port: 4173, strictPort: true, host: '127.0.0.1', headers },
  server: { port: 1420, strictPort: true, host: '127.0.0.1', watch: { ignored: ['**/target/**'] } },
})
