import { useEffect, useRef } from 'react'

/** Uma barra a cada 4 px. */
export const PASSO_DA_ONDA = 4
const GROSSURA = 1.5

/** Onde fica o meio da barra `i`, em px. */
export const meioDaBarra = (i: number) => i * PASSO_DA_ONDA + GROSSURA / 2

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
      picos(Math.floor(a / PASSO_DA_ONDA)).forEach((p, i) =>
        c.fillRect(0, i * PASSO_DA_ONDA, Math.max(2, p * l), GROSSURA),
      )
    }
    pintar()
    const tamanho = new ResizeObserver(pintar)
    tamanho.observe(canvas)
    return () => tamanho.disconnect()
  }, [picos])
  return <canvas ref={ref} className="onda" aria-hidden="true" />
}
