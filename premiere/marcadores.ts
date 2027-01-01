import type { SomAchado } from '../src/busca/contrato.ts'
import type { Marcador, MarcadorNovo } from './adobe.ts'

/** Um som no lugar em que ele toca na linha do tempo. */
export interface SomNaLinha extends SomAchado {
  segundo: number
}

/** Segundos. O Premiere pode encaixar o marcador no quadro mais perto. */
const MESMO_LUGAR = 0.1
const ASSINATURA = 'Marcador do Qualé:'

export const comentarioDe = ({ nome, pagina }: Pick<SomAchado, 'nome' | 'pagina'>) =>
  `${pagina}\n${ASSINATURA} ${nome}`

/** O programa pode trocar a quebra de linha. */
const emUmaLinha = (s: string) => s.replace(/\s+/g, ' ').trim()

/** A página do som, se o marcador é nosso e ninguém mexeu nele. O que a pessoa editou é dela. */
export function paginaDoNosso({ nome, comentario }: Marcador): string | null {
  const [pagina = ''] = emUmaLinha(comentario).split(' ')
  const intacto = emUmaLinha(comentarioDe({ nome, pagina })) === emUmaLinha(comentario)
  return intacto && pagina.startsWith('https://') ? pagina : null
}

export const soOsNossos = (todos: Marcador[]) => todos.filter((m) => paginaDoNosso(m) !== null)

const jaMarcado = (som: SomNaLinha, existentes: Marcador[]) =>
  existentes.some(
    (m) => paginaDoNosso(m) === som.pagina && Math.abs(m.segundo - som.segundo) < MESMO_LUGAR,
  )

/** Os marcadores que faltam para os sons escolhidos. */
export const novosMarcadores = (escolhidos: SomNaLinha[], existentes: Marcador[]) =>
  escolhidos
    .filter((som) => !jaMarcado(som, existentes))
    .map((som): MarcadorNovo => ({
      segundo: som.segundo,
      nome: som.nome,
      comentario: comentarioDe(som),
      pagina: som.pagina,
      talvez: som.certeza === 'talvez',
    }))

/**
 * Os nossos que ficaram para trás: estão em cima do clipe, com um som deste arquivo, mas fora do lugar
 * em que ele toca agora. Acontece quando o clipe anda ou é cortado depois de marcado.
 */
export const foraDoLugar = (
  sons: SomNaLinha[],
  paginas: Set<string>,
  { inicio, fim }: { inicio: number; fim: number },
  existentes: Marcador[],
) =>
  existentes.filter((m) => {
    const pagina = paginaDoNosso(m)
    if (!pagina || !paginas.has(pagina) || m.segundo < inicio || m.segundo > fim) return false
    return !sons.some((s) => s.pagina === pagina && Math.abs(s.segundo - m.segundo) < MESMO_LUGAR)
  })
