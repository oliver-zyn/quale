import type { ComponentProps, KeyboardEvent } from 'react'
import type { Tom } from '../tons/tons.ts'
import { TONS } from '../tons/tons.ts'
import { prende } from '../util/numeros.ts'

export const classeDoTom = (tom: Tom | undefined) => `tom-${tom ?? 'neutro'}`

interface Props extends ComponentProps<'button'> {
  tom: Tom | undefined
  /** `certo`, `talvez` ou `semnome`. */
  estado?: string
  /** É a vez dele: foi escolhido ou está tocando. */
  atual: boolean
}

/** Um som na mesa: um botão da cor do tom. */
export const Bloco = ({ tom, estado = 'certo', atual, ...botao }: Props) => (
  <li className={`bloco ${estado} ${classeDoTom(tom)}${atual ? ' atual' : ''}`}>
    <button type="button" aria-current={atual || undefined} {...botao} />
  </li>
)

/** As setas pulam de botão em botão. O Tab continua passando por todos. */
export function setasNaMesa(e: KeyboardEvent<HTMLElement>) {
  const passo = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]
  const botao = (e.target as Element).closest('button')
  if (!passo || !botao) return
  e.preventDefault()
  const botoes = [...e.currentTarget.querySelectorAll('button')]
  botoes[prende(botoes.indexOf(botao) + passo, 0, botoes.length - 1)]!.focus()
}

export const Escala = () => (
  <p className="escala">
    Grave
    <span aria-hidden="true">
      {TONS.map((tom) => (
        <i key={tom} className={classeDoTom(tom)} />
      ))}
    </span>
    Agudo
  </p>
)
