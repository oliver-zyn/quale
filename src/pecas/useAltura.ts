import type { RefObject } from 'react'
import { useLayoutEffect } from 'react'

/** Escreve a altura do elemento num token, enquanto ele está na tela, para o resto abrir lugar. */
export function useAltura(ref: RefObject<HTMLElement | null>, token: `--${string}`) {
  useLayoutEffect(() => {
    const { style } = document.documentElement
    const medir = () => style.setProperty(token, `${ref.current!.offsetHeight}px`)
    medir()
    const tamanho = new ResizeObserver(medir)
    tamanho.observe(ref.current!)
    return () => {
      tamanho.disconnect()
      style.removeProperty(token)
    }
  }, [ref, token])
}
