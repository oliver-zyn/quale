import type { Corte } from './adobe.ts'
import { ErroDoPainel } from './adobe.ts'

/** Segundos: pouco mais do que um quadro. Os cortes caem em quadros, e a busca erra menos do que isto. */
const FOLGA = 0.05

/**
 * Do segundo do arquivo ao segundo da linha do tempo, ou `null` se o clipe não usa aquele ponto.
 *
 * O Premiere dá o pedaço usado já no tempo da linha: num clipe a 200%, a entrada que cai aos 124 s do
 * arquivo vem como 62. Medido na 26.0.0, e não está na documentação. Um pedaço que não tenha a duração
 * do clipe contradiz isso, e aí o clipe é recusado: melhor nenhum marcador do que um no lugar errado.
 */
export function naLinhaDoTempo({ inicio, fim, entrada, saida, velocidade, invertido }: Corte) {
  if (invertido || velocidade < 0) throw new ErroDoPainel('invertido')
  const dura = fim - inicio
  if (!(velocidade > 0) || !(Math.abs(saida - entrada - dura) <= 2 * FOLGA))
    throw new ErroDoPainel('velocidade')

  return (segundo: number): number | null => {
    const t = segundo / velocidade - entrada
    if (t < -FOLGA || t >= dura) return null
    return inicio + Math.max(0, t)
  }
}
