import type { PointerEvent } from 'react'

/** Segue o ponteiro até ele soltar, ou até o navegador ficar com o toque para rolar a página. */
export function seguir(
  e: PointerEvent,
  mover: (e: globalThis.PointerEvent) => void,
  soltar: (desistiu: boolean) => void,
  andou: () => boolean = () => true,
) {
  const el = e.currentTarget as HTMLElement
  const ouvintes = new AbortController()
  const { signal } = ouvintes
  const fim = ({ type }: Event) => {
    ouvintes.abort()
    soltar(type === 'pointercancel')
  }
  el.setPointerCapture(e.pointerId)
  el.addEventListener('pointermove', mover, { signal })
  el.addEventListener('pointerup', fim, { signal })
  el.addEventListener('pointercancel', fim, { signal })
  // Sem isto, o Chrome toma o arrasto por um empurrão na página e ignora o próximo toque.
  const segurar = (t: TouchEvent) => andou() && t.cancelable && t.preventDefault()
  el.addEventListener('touchmove', segurar, { signal, passive: false })
}
