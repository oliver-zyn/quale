import type { SomAchado, Trecho } from '../busca/contrato.ts'
import { MESMO_COMECO } from '../busca/contrato.ts'
import { somSeguro } from '../lista/sons.ts'

/** Um som na lista do vídeo. "Sem nome" é sempre uma marca feita pela pessoa. */
export type SomNaTela =
  | {
      id: string
      instante: number
      estado: 'certo' | 'talvez'
      nome: string
      pagina: string
      /** A pessoa escolheu ou confirmou este nome: a busca não mexe mais nele. */
      decidido?: true
    }
  | { id: string; instante: number; estado: 'semnome'; trecho: Trecho }

export type SomComNome = Extract<SomNaTela, { nome: string }>

let ultimo = 0
export const novoId = () => `s${++ultimo}`

/** Um som vindo da busca. Sem nome ou sem link https, ele não entra na tela. */
export function doAchado({ id, instante, certeza, ...resto }: SomAchado): SomComNome | null {
  const som = somSeguro(resto)
  return som && { id, instante, estado: certeza, ...som }
}

export const porInstante = (sons: SomNaTela[]) => sons.toSorted((a, b) => a.instante - b.instante)

/** Põe na tela a lista nova da busca, sem desfazer o que a pessoa decidiu enquanto ela corria. */
export function atualizar(sons: SomNaTela[], achados: SomAchado[]): SomNaTela[] {
  const dela = sons.filter((s) => s.estado === 'semnome' || s.decidido)
  const novos = achados.map(doAchado).filter((s) => s !== null)
  const repete = (n: SomComNome) =>
    dela.some(
      (s) =>
        s.id === n.id ||
        (s.estado !== 'semnome' && Math.abs(s.instante - n.instante) < MESMO_COMECO),
    )
  return porInstante([...dela, ...novos.filter((n) => !repete(n))])
}

const MINIMO_DO_TRECHO = 0.3

/** Põe as pontas em ordem, dentro do vídeo e a pelo menos 0,3 s uma da outra. */
export function ajustarTrecho(a: number, b: number, duracao: number): Trecho {
  const fim = Math.min(duracao, Math.max(a, b, Math.min(a, b) + MINIMO_DO_TRECHO))
  return { ini: Math.max(0, Math.min(a, b, fim - MINIMO_DO_TRECHO)), fim }
}
