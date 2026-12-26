import { useLayoutEffect, useRef } from 'react'

export type Pintar = (c: CanvasRenderingContext2D, largura: number, altura: number) => void

/**
 * Um canvas pintado no tamanho que ele tem na tela, e de novo a cada mudança de tamanho ou de
 * `pintar`, que por isso precisa ser estável. Com `correndo`, pinta a cada quadro.
 */
export function useDesenho(pintar: Pintar, correndo = false) {
  const ref = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    const canvas = ref.current!
    let quadro = 0
    const desenhar = () => {
      const { clientWidth: l, clientHeight: a } = canvas
      const c = canvas.getContext('2d')
      if (!l || !a || !c) return
      const densidade = Math.min(2, devicePixelRatio)
      canvas.width = Math.round(l * densidade)
      canvas.height = Math.round(a * densidade)
      c.scale(densidade, densidade)
      pintar(c, l, a)
    }
    const passo = () => {
      desenhar()
      quadro = requestAnimationFrame(passo)
    }
    if (correndo) passo()
    else desenhar()
    const tamanho = new ResizeObserver(desenhar)
    tamanho.observe(canvas)
    return () => {
      cancelAnimationFrame(quadro)
      tamanho.disconnect()
    }
  }, [pintar, correndo])
  return ref
}

/** Uma barra da onda, de pontas redondas, no meio da altura `a`. */
export function barra(
  c: CanvasRenderingContext2D,
  x: number,
  altura: number,
  a: number,
  grossura: number,
  tinta: string,
) {
  c.fillStyle = tinta
  c.beginPath()
  c.roundRect(x, (a - altura) / 2, grossura, altura, grossura / 2)
  c.fill()
}
