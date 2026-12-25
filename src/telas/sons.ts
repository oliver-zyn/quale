import type { SomAchado, Trecho } from '../busca/contrato.ts'
import { linkSeguro } from '../lista/sons.ts'

/** Um som na lista do vídeo. "Sem nome" é sempre uma marca feita pela pessoa. */
export type SomNaTela =
  | { id: string; instante: number; estado: 'certo' | 'talvez'; nome: string; pagina: string }
  | { id: string; instante: number; estado: 'semnome'; trecho: Trecho }

export type SomComNome = Extract<SomNaTela, { nome: string }>

let ultimo = 0
export const novoId = () => `s${++ultimo}`

/** Confere o link de um som vindo da busca. Sem um link https, ele não entra na tela. */
export function doAchado({ nome, pagina, instante, certeza }: SomAchado): SomComNome | null {
  const link = linkSeguro(pagina)
  return link === null ? null : { id: novoId(), instante, estado: certeza, nome, pagina: link }
}

export const porInstante = (sons: SomNaTela[]) => sons.toSorted((a, b) => a.instante - b.instante)

const MINIMO_DO_TRECHO = 0.3

/** Põe as pontas em ordem, dentro do vídeo e a pelo menos 0,3 s uma da outra. */
export function ajustarTrecho(a: number, b: number, duracao: number): Trecho {
  const fim = Math.min(duracao, Math.max(a, b, Math.min(a, b) + MINIMO_DO_TRECHO))
  return { ini: Math.max(0, Math.min(a, b, fim - MINIMO_DO_TRECHO)), fim }
}
