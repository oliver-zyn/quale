import type { KeyboardEvent, ReactElement } from 'react'
import { useLayoutEffect, useRef, useState } from 'react'
import type { Midia } from '../midia/midia.ts'
import { meioDaBarra, PASSO_DA_ONDA } from '../pecas/Onda.tsx'
import { prende } from '../util/numeros.ts'
import { MEIO_DA_LETRA, primeiraLinha, telaPequena } from './medidas.ts'
import { espalhar } from './posicoes.ts'

export interface Item {
  id: string
  instante: number
  /** `solto` se alinha pelo meio do trecho, e não pelo pico de um som. */
  tipo: 'som' | 'solto' | 'sem-fio'
  classe: string
  /** Classe do fio. */
  fio: string
  conteudo: ReactElement
}

interface Desenho {
  onda: number
  altura: number
  topos: number[]
  fios: { id: string; fio: string; d: string }[]
}
const VAZIO: Desenho = { onda: 0, altura: 0, topos: [], fios: [] }
const FOLGA_ENTRE_LINHAS = 1.06
/** Espaço entre o fim do fio e o texto. */
const VAO_DO_FIO = 14

/** Sai da raiz da barra, para o pico e o fio serem uma linha só, e termina no nome. */
const curva = (x0: number, x1: number, y1: number, x2: number, y2: number) => {
  const vao = x2 - x1
  return `M${x0} ${y1}H${x1}C${x1 + vao * 0.55} ${y1} ${x1 + vao * 0.45} ${y2} ${x2} ${y2}`
}

const medida = (nome: string) =>
  parseFloat(getComputedStyle(document.documentElement).getPropertyValue(nome))

interface Props {
  midia: Midia
  itens: Item[]
  /** Quantos sons há, mesmo quando o trecho toma o lugar da lista: a onda não muda de altura. */
  quantos: number
  atual: string | null
  margem: ReactElement
}

/** A onda, os nomes e os fios entre eles. As posições dependem do tamanho real de cada linha. */
export function Partitura({ midia, itens, quantos, atual, margem }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const fios = useRef<SVGSVGElement>(null)
  const lista = useRef<HTMLOListElement>(null)
  const [desenho, setDesenho] = useState(VAZIO)
  const { duracao } = midia.tocador

  useLayoutEffect(() => {
    const arrumar = () => {
      const linhas = [...lista.current!.children] as HTMLElement[]
      const topo = ref.current!.getBoundingClientRect().top + window.scrollY
      // No celular a página rola de qualquer jeito: encher a janela só afastaria os picos.
      const livre = telaPequena() ? 0 : window.innerHeight - topo - medida('--pe')
      const nomes = quantos * medida('--alt-linha') * FOLGA_ENTRE_LINHAS
      const onda =
        Math.ceil(Math.max(medida('--alt-onda-minima'), livre, nomes) / PASSO_DA_ONDA) *
        PASSO_DA_ONDA
      const noPixel = (t: number) => (t / duracao) * onda
      const alturas = linhas.map((l) => l.offsetHeight)
      const altura = Math.max(
        onda,
        alturas.reduce((a, b) => a + b, 0),
      )
      const meios = linhas.map((l) => {
        const nome = primeiraLinha(l.querySelector('.nome')!)
        return nome.top - l.getBoundingClientRect().top + nome.height * MEIO_DA_LETRA
      })
      const centros = itens.map((item, i) => {
        const y = noPixel(item.instante)
        return item.tipo === 'som' ? y : y + alturas[i]! / 2 - meios[i]!
      })
      const topos = espalhar(centros, alturas, altura)
      const largura = fios.current!.clientWidth
      const daOnda = fios.current!.previousElementSibling!.clientWidth
      const n = onda / PASSO_DA_ONDA
      const picos = midia.picos(n)
      const novos = itens.flatMap((item, i) => {
        if (item.tipo === 'sem-fio') return []
        const barra = prende(Math.floor(noPixel(item.instante) / PASSO_DA_ONDA), 0, n - 1)
        // O fio nasce na barra mais alta em volta do instante; o do trecho, no meio da marca.
        const alta = (picos[barra + 1] ?? 0) > picos[barra]! ? barra + 1 : barra
        const [x0, x1, b] =
          item.tipo === 'som' ? [0, picos[alta]! * daOnda, alta] : [daOnda, daOnda, barra]
        const d = curva(x0, x1, meioDaBarra(b), largura - VAO_DO_FIO, topos[i]! + meios[i]!)
        return [{ id: item.id, fio: item.fio, d }]
      })
      setDesenho({ onda, altura, topos, fios: novos })
    }
    arrumar()
    // Largura da janela, texto que quebra em mais linhas ou o painel que cresce.
    const tamanho = new ResizeObserver(arrumar)
    for (const linha of lista.current!.children) tamanho.observe(linha)
    window.addEventListener('resize', arrumar)
    return () => {
      tamanho.disconnect()
      window.removeEventListener('resize', arrumar)
    }
  }, [midia, itens, quantos, duracao])

  /** As setas pulam de nome em nome. O Tab continua passando por tudo. */
  const aoTeclar = (e: KeyboardEvent) => {
    const passo = { ArrowDown: 1, ArrowUp: -1 }[e.key]
    const nome = (e.target as Element).closest<HTMLElement>('.vai')
    if (!passo || !nome) return
    e.preventDefault()
    const nomes = [...lista.current!.querySelectorAll<HTMLElement>('.vai')]
    nomes[prende(nomes.indexOf(nome) + passo, 0, nomes.length - 1)]!.focus()
  }

  // O fio aceso por último, para passar por cima dos outros.
  const emOrdem = desenho.fios.toSorted((a, b) => Number(a.id === atual) - Number(b.id === atual))
  return (
    <div
      ref={ref}
      className="partitura"
      style={{ '--alt-onda': `${desenho.onda}px`, '--alt-partitura': `${desenho.altura}px` }}
    >
      {margem}
      <svg ref={fios} className="fios" aria-hidden="true">
        {emOrdem.map(({ id, fio, d }) => (
          <path key={id} className={id === atual ? `${fio} atual` : fio} d={d} />
        ))}
      </svg>
      <ol ref={lista} className="linhas" aria-label="Sons do vídeo" onKeyDown={aoTeclar}>
        {itens.map(({ id, classe, conteudo }, i) => (
          <li
            key={id}
            className={`linha ${classe}${id === atual ? ' atual' : ''}`}
            aria-current={id === atual || undefined}
            style={{ '--y': `${desenho.topos[i] ?? 0}px` }}
          >
            {conteudo}
          </li>
        ))}
      </ol>
    </div>
  )
}
