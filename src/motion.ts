// Movimiento de la aplicación. Todo pasa por aquí para que «reducir movimiento» lo apague de una vez.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { idle } from './api'

export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const ease = (t: number) => 1 - (1 - t) ** 4

/** Cambia de vista fundiendo la anterior con la nueva. `dir` indica si se avanza (1), se vuelve (-1) o ninguna. */
export function morph(update: () => void, dir = 0) {
  if (!document.startViewTransition || calm() || document.visibilityState === 'hidden') return update()
  document.documentElement.dataset.dir = String(dir)
  // La vista nueva se captura con sus datos ya puestos, no con el aviso de carga.
  const t = document.startViewTransition(async () => { flushSync(update); await idle() })
  // Una transición interrumpida por otra no es un error.
  t.ready.catch(() => {}); t.finished.catch(() => {})
}

/** Despide un elemento al desaparecer: deja una copia inerte que se desvanece en su sitio. */
export function useLeave<T extends HTMLElement>(frames: Keyframe[], ms = 200) {
  const ref = useRef<T>(null)
  useLayoutEffect(() => {
    const n = ref.current, home = n?.parentElement
    return () => {
      if (!n || calm()) return
      // En un tablero ampliado o reducido el elemento se ve a otra escala: la copia la conserva.
      const r = n.getBoundingClientRect(), k = r.width / n.offsetWidth, g = document.createElement('div')
      if (!r.width) return
      g.className = `${n.className} ghost ghost-${n.tagName.toLowerCase()}`; g.inert = true; g.ariaHidden = 'true'
      g.append(...[...n.cloneNode(true).childNodes])
      // La copia no debe confundirse con el original: sin nombres, etiquetas ni transiciones propias.
      for (const x of g.querySelectorAll<HTMLElement>('*')) for (const a of ['id', 'for', 'aria-label', 'role', 'name']) x.removeAttribute(a)
      Object.assign(g.style, { position: 'fixed', left: `${r.left}px`, top: `${r.top}px`, width: `${n.offsetWidth}px`, height: `${n.offsetHeight}px`, scale: String(k), transformOrigin: '0 0', margin: '0', overflow: 'hidden', pointerEvents: 'none', zIndex: '30' })
      queueMicrotask(() => {
        // Si desapareció la pantalla entera, de la salida se encarga el fundido entre vistas.
        if (n.isConnected || !home?.isConnected) return
        document.body.append(g)
        g.animate(frames, { duration: ms, easing: 'cubic-bezier(.4, 0, 1, 1)', fill: 'forwards' }).finished.finally(() => g.remove())
      })
    }
  }, [])
  return ref
}

/** Lleva unos números hasta su nuevo valor con suavidad. */
export function useTween(to: number[], ms = 520) {
  const [now, setNow] = useState(() => to.map(() => 0))
  const cur = useRef(now)
  const key = to.join()
  useEffect(() => tween(cur.current, to, ms, (v) => { cur.current = v; setNow(v) }), [key])
  return now.length === to.length ? now : to
}
export function tween(from: number[], to: number[], ms: number, step: (v: number[]) => void, done?: () => void) {
  if (calm()) { step(to); done?.(); return () => {} }
  let id = 0
  const t0 = performance.now()
  const f = (t: number) => {
    const k = Math.min(1, Math.max(0, (t - t0) / ms))
    step(to.map((x, i) => (from[i] ?? 0) + (x - (from[i] ?? 0)) * ease(k)))
    if (k < 1) id = requestAnimationFrame(f); else done?.()
  }
  id = requestAnimationFrame(f)
  return () => cancelAnimationFrame(id)
}
