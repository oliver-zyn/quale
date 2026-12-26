import type { RefObject } from 'react'
import { useLayoutEffect, useRef } from 'react'
import { calmo } from '../util/movimento.ts'
import { medida } from '../util/medida.ts'
import { prende } from '../util/numeros.ts'

/** Em milissegundos, quanto o aro leva para deslizar até outro pedaço. */
const DESLIZE = 260

interface Props {
  /** A onda de onde a lupa sai. */
  onda: RefObject<HTMLElement | null>
  painel: RefObject<HTMLElement | null>
  /** As pontas do pedaço contornado, em px a partir da esquerda da onda. */
  pontas: (onda: HTMLElement) => readonly [number, number]
  /** Muda junto com o pedaço. */
  pedaco: string
}

/**
 * O aro da lupa: um traço só, que contorna o pedaço da onda, desce e fecha em volta do painel. Fica
 * atrás dos dois, dentro de um pai com posição relativa, e depois deles no código: o React entrega os
 * `ref` na ordem dos irmãos.
 */
export function Contorno({ onda, painel, pontas, pedaco }: Props) {
  const svg = useRef<SVGSVGElement>(null)
  const traco = useRef<SVGPathElement>(null)
  const estado = useRef({ agora: null as readonly [number, number] | null, quadro: 0 })
  const ler = useRef(pontas)
  useLayoutEffect(() => {
    ler.current = pontas
  })

  const desenhar = useRef(() => {
    const { agora } = estado.current
    if (!agora || !onda.current || !painel.current || !svg.current) return
    const o = svg.current.getBoundingClientRect()
    const f = onda.current.getBoundingClientRect()
    const p = painel.current.getBoundingClientRect()
    const meio = medida('--larg-do-aro') / 2
    const raio = parseFloat(getComputedStyle(painel.current).borderBottomLeftRadius) + meio
    const [esq, dir] = [p.left - o.left - meio, p.right - o.left + meio]
    // Rolada para fora, a onda passa das bordas do painel: o pescoço fecha nelas, sem se cruzar.
    const a = prende(f.left - o.left + agora[0] - meio, esq, dir)
    const b = prende(f.left - o.left + agora[1] + meio, a, dir)
    const [topo, desce] = [f.top - o.top - meio, f.bottom - o.top]
    const [ombro, base] = [p.top - o.top, p.bottom - o.top + meio]
    const q = Math.min(medida('--raio-do-aro'), Math.max(0, (b - a) / 2))
    traco.current!.setAttribute(
      'd',
      `M${a} ${topo + q}Q${a} ${topo} ${a + q} ${topo}H${b - q}Q${b} ${topo} ${b} ${topo + q}` +
        `V${desce}L${dir} ${ombro}V${base - raio}A${raio} ${raio} 0 0 1 ${dir - raio} ${base}` +
        `H${esq + raio}A${raio} ${raio} 0 0 1 ${esq} ${base - raio}V${ombro}L${a} ${desce}Z`,
    )
  }).current

  useLayoutEffect(() => {
    const e = estado.current
    const para = ler.current(onda.current!)
    const de = e.agora
    if (!de || calmo()) {
      e.agora = para
      desenhar()
      return
    }
    const comeco = performance.now()
    const passo = () => {
      const parte = 1 - (1 - prende((performance.now() - comeco) / DESLIZE)) ** 3
      e.agora = [de[0] + (para[0] - de[0]) * parte, de[1] + (para[1] - de[1]) * parte]
      // No fim, vale a medida de agora: a janela pode ter mudado de tamanho no caminho.
      if (parte === 1) e.agora = ler.current(onda.current!)
      desenhar()
      e.quadro = parte < 1 ? requestAnimationFrame(passo) : 0
    }
    passo()
    return () => {
      cancelAnimationFrame(e.quadro)
      e.quadro = 0
    }
  }, [pedaco, onda, desenhar])

  // A folha muda de tamanho com a janela e com o conteúdo: aí o aro acompanha sem deslizar.
  useLayoutEffect(() => {
    const acompanhar = () => {
      if (!estado.current.quadro) estado.current.agora = ler.current(onda.current!)
      desenhar()
    }
    const lugar = onda.current!
    const tamanho = new ResizeObserver(acompanhar)
    for (const el of [svg.current!, lugar, painel.current!]) tamanho.observe(el)
    lugar.addEventListener('scroll', acompanhar, { passive: true })
    return () => {
      tamanho.disconnect()
      lugar.removeEventListener('scroll', acompanhar)
    }
  }, [onda, painel, desenhar])

  return (
    <svg ref={svg} className="contorno" aria-hidden="true">
      <path ref={traco} />
    </svg>
  )
}
