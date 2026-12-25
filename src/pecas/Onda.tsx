import { useEffect, useRef } from 'react'
import { medida } from '../util/medida.ts'

/** Distância entre uma barra e a seguinte. */
export const passoDaOnda = () => medida('--passo-da-onda')

/** Onde fica o meio da barra `i`, em px. */
export const meioDaBarra = (i: number) => i * passoDaOnda() + medida('--traco') / 2

/** A onda deitada na margem: o tempo desce, e cada barra vai do silêncio, à esquerda, ao pico. */
export function Onda({ picos }: { picos: (n: number) => Float32Array }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current!
    const pintar = () => {
      const { clientWidth: l, clientHeight: a } = canvas
      const c = canvas.getContext('2d')
      if (!l || !a || !c) return
      const densidade = Math.min(2, devicePixelRatio)
      canvas.width = Math.round(l * densidade)
      canvas.height = Math.round(a * densidade)
      c.scale(densidade, densidade)
      c.fillStyle = getComputedStyle(canvas).color
      const passo = passoDaOnda()
      const grossura = medida('--traco')
      const minimo = medida('--traco-medio')
      picos(Math.floor(a / passo)).forEach((p, i) =>
        c.fillRect(0, i * passo, Math.max(minimo, p * l), grossura),
      )
    }
    pintar()
    const tamanho = new ResizeObserver(pintar)
    tamanho.observe(canvas)
    return () => tamanho.disconnect()
  }, [picos])
  return <canvas ref={ref} className="onda" aria-hidden="true" />
}
