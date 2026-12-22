import { readFileSync } from 'node:fs'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
// @ts-ignore: módulo del servidor en JavaScript
import { memory, service } from './servidor/fotos.js'

// La vista previa usa las mismas cabeceras que Vercel, para que las pruebas las ejerciten.
const headers = Object.fromEntries((JSON.parse(readFileSync('vercel.json', 'utf8')) as { headers: { headers: { key: string; value: string }[] }[] }).headers[0].headers.map((h) => [h.key, h.value]))
// El servicio de fotos con un almacén en memoria, para desarrollar y probar sin tocar el de verdad.
function photos(): Plugin {
  const store = memory(), api = service(store, 'clave-de-prueba')
  const use = (s: { middlewares: { use: (f: (req: any, res: any, next: () => void) => void) => void } }) => { s.middlewares.use(async (req, res, next) => {
    const path = (req.url as string).split('?')[0], file = path.startsWith('/fotos/') && store.files.get(path.slice(7))
    if (file) { res.setHeader('Content-Type', file.type); return res.end(file.bytes) }
    if (path !== '/api/fotos') return next()
    const parts: Uint8Array[] = []
    for await (const c of req) parts.push(c)
    const r: Response = req.method === 'POST' ? await api.POST(new Request('http://local/api/fotos', { method: 'POST', headers: req.headers, body: Buffer.concat(parts) })) : await api.GET()
    res.statusCode = r.status; r.headers.forEach((v, k) => res.setHeader(k, v)); res.end(Buffer.from(await r.arrayBuffer()))
  }) }
  return { name: 'fotos', configureServer: use, configurePreviewServer: use }
}
export default defineConfig({
  plugins: [react(), photos()],
  clearScreen: false,
  // «@/» solo lo usa el mapa, que conserva los nombres de su repositorio.
  resolve: { alias: [{ find: /^@\//, replacement: `${import.meta.dirname}/src/mapa/` }] },
  build: { target: 'es2022', chunkSizeWarningLimit: 900, assetsInlineLimit: 0 },
  worker: { format: 'es' },
  preview: { port: 4173, strictPort: true, host: '127.0.0.1', headers },
  server: { port: 1420, strictPort: true, host: '127.0.0.1', watch: { ignored: ['**/target/**'] } },
})
