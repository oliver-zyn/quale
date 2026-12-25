import { useEffect, useRef } from 'react'
import type { Trecho } from '../busca/contrato.ts'
import type { Midia } from '../midia/midia.ts'
import type { Pedaco } from '../midia/onda.ts'
import { donos } from '../midia/onda.ts'
import type { Tom } from '../tons/tons.ts'
import { cor, medida } from '../util/medida.ts'

export interface SomNaOnda extends Pedaco {
  tom: Tom | undefined
}

interface Props {
  picos: Midia['picos']
  /** Que parte do vídeo aparece. */
  janela: Trecho
  /** Em ordem de começo. */
  sons: SomNaOnda[]
}

/** O volume do vídeo da esquerda para a direita. Cada som pinta a onda, com a cor do tom dele. */
export function Onda({ picos, janela, sons }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const { ini, fim } = janela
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
      const passo = medida('--passo-da-onda')
      const grossura = medida('--barra-da-onda')
      const n = Math.floor(l / passo)
      const neutra = cor('--cor-onda')
      const cores = sons.map((s) => cor(`--cor-tom-${s.tom ?? 'neutro'}`))
      const dono = donos(sons, { ini, fim }, n)
      picos(n, { ini, fim }).forEach((p, i) => {
        const altura = Math.max(grossura, p * a)
        c.fillStyle = cores[dono[i]!] ?? neutra
        c.beginPath()
        c.roundRect(i * passo, (a - altura) / 2, grossura, altura, grossura / 2)
        c.fill()
      })
    }
    pintar()
    const tamanho = new ResizeObserver(pintar)
    tamanho.observe(canvas)
    return () => tamanho.disconnect()
  }, [picos, ini, fim, sons])
  return <canvas ref={ref} className="onda" aria-hidden="true" />
}
