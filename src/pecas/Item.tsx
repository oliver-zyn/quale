import type { ComponentProps, KeyboardEvent } from 'react'
import { prende } from '../util/numeros.ts'

interface Props extends ComponentProps<'button'> {
  /** É o som que está no painel. */
  atual: boolean
}

/** Um som numa lista. */
export const Item = ({ atual, ...botao }: Props) => (
  <li className={atual ? 'item atual' : 'item'}>
    <button type="button" aria-current={atual || undefined} {...botao} />
  </li>
)

/** As setas pulam de som em som. O Tab continua passando por todos. */
export function setasNaLista(e: KeyboardEvent<HTMLElement>) {
  const passo = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]
  const botao = (e.target as Element).closest('button')
  if (!passo || !botao) return
  e.preventDefault()
  const botoes = [...e.currentTarget.querySelectorAll('button')]
  botoes[prende(botoes.indexOf(botao) + passo, 0, botoes.length - 1)]!.focus()
}
