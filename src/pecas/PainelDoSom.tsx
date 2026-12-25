import type { ReactNode } from 'react'
import { useLayoutEffect, useRef } from 'react'

/** Acima disto, em letras, o nome não cabe numa linha do tamanho grande. */
const COMPRIDO = 18

interface Props {
  rotulo: string
  instante?: string
  talvez?: boolean
  nome: string
  children: ReactNode
}

/** O som escolhido e o que fazer com ele. No celular fica preso embaixo, por cima da página. */
export function PainelDoSom({ rotulo, instante, talvez, nome, children }: Props) {
  const ref = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const { style } = document.documentElement
    const medir = () => style.setProperty('--alt-painel', `${ref.current!.offsetHeight}px`)
    medir()
    const tamanho = new ResizeObserver(medir)
    tamanho.observe(ref.current!)
    return () => {
      tamanho.disconnect()
      style.removeProperty('--alt-painel')
    }
  }, [])
  const letras = nome.length + (talvez ? 7 : 0)
  return (
    <section ref={ref} className="painel-do-som" aria-label={rotulo}>
      <div className="dizeres">
        {instante && <span className="instante">{instante}</span>}
        <p className={letras > COMPRIDO ? 'nome comprido' : 'nome'}>
          {talvez && <i>Talvez </i>}
          {nome}
        </p>
      </div>
      <div className="acoes">{children}</div>
    </section>
  )
}
