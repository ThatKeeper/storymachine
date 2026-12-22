import { next } from '@vercel/functions'

// Toda la web, incluidos los documentos de Arkenadia que lleva dentro, queda tras esta contraseña.
// Se configura en Vercel con la variable CLAVE_ACCESO. Sin ella, la web no se abre.
export const config = { matcher: '/(.*)' }

const hash = async (s: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))
const plain = { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' }

export default async function middleware(request: Request) {
  const key = process.env.CLAVE_ACCESO
  if (!key || key.length < 12) return new Response('Falta configurar CLAVE_ACCESO en Vercel, con 12 caracteres o más. Después hay que volver a desplegar.', { status: 503, headers: plain })
  let given = ''
  try {
    const raw = atob((request.headers.get('authorization') ?? '').replace(/^Basic /i, ''))
    given = new TextDecoder().decode(Uint8Array.from(raw, (c) => c.charCodeAt(0))).split(':').slice(1).join(':')
  } catch { /* cabecera mal formada: se vuelve a pedir */ }
  const [a, b] = await Promise.all([hash(given), hash(key)])
  if (a.reduce((d, x, i) => d | (x ^ b[i]), 0) === 0) return next()
  return new Response('Escribe la contraseña para entrar.', { status: 401, headers: { ...plain, 'www-authenticate': 'Basic realm="STORYMACHINE", charset="UTF-8"' } })
}
