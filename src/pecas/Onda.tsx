import { useCallback } from 'react'
import type { Trecho } from '../busca/contrato.ts'
import type { Midia } from '../midia/midia.ts'
import type { Pedaco } from '../midia/onda.ts'
import { donos, pontasNaOnda } from '../midia/onda.ts'
import { cor, medida } from '../util/medida.ts'
import { barra, useDesenho } from './useDesenho.ts'

interface Props {
  picos: Midia['picos']
  /** Que parte do vídeo aparece. */
  janela: Trecho
  /** Os pedaços acesos, em ordem de começo. */
  acesos: Pedaco[]
  /** Na onda do vídeo inteiro, a parte que a lupa mostra. Sem ela, a onda é a da própria lupa. */
  naLupa?: Trecho
}

/** O volume do vídeo da esquerda para a direita, com os sons acesos. */
export function Onda({ picos, janela, acesos, naLupa }: Props) {
  const ref = useDesenho(
    useCallback(
      (c, l, a) => {
        const passo = medida(naLupa ? '--passo-da-onda' : '--passo-da-lente')
        const grossura = medida('--barra-da-onda')
        const n = Math.floor(l / passo)
        const longe = [cor('--cor-onda'), cor('--cor-onda-som')] as const
        const perto = [cor('--cor-lente'), cor('--cor-lente-som')] as const
        const [de, ate] = naLupa
          ? pontasNaOnda(naLupa, janela.fim, l, medida('--larg-minima-do-aro'))
          : [0, l]
        const dono = donos(acesos, janela, n)
        picos(n, janela).forEach((p, i) => {
          const x = i * passo
          const tintas = x + grossura > de && x < ate ? perto : longe
          barra(c, x, Math.max(grossura, p * a), a, grossura, tintas[dono[i]! < 0 ? 0 : 1])
        })
      },
      [picos, janela, acesos, naLupa],
    ),
  )
  return <canvas ref={ref} className="onda" aria-hidden="true" />
}
