import type { Espectro } from './contrato.ts'
import { PARAMETROS as P, POR_DB, quadros } from './parametros.ts'

export interface Bipe {
  /** Primeiro quadro e o seguinte ao último. */
  de: number
  ate: number
}

/** As duas faixas em que cai um tom de 1.000 Hz, e as vizinhas que ele também alcança. */
const [ABAIXO, ACIMA] = [17, 18]
const [VIZINHA_DE, VIZINHA_ATE] = [14, 21]
/** Em dB. A diferença entre as duas faixas vai de 0 a 3 só entre 995 e 1.005 Hz. */
const DIFERENCA = 1.5
const CONTRASTE = 6
const PARADO = 1.5
const MINIMO = 0.15

/**
 * O bipe de censura clássico: um tom puro e parado de 1.000 Hz. Tom puro casa consigo mesmo em
 * qualquer instante, então molde não serve; aqui basta o espectro.
 */
export function acharBipes({ db, quadros: n }: Espectro): Bipe[] {
  const r: Bipe[] = []
  const volume = (faixa: number, q: number) => db[faixa * n + q]! / POR_DB
  const vale = (q: number) => {
    const [a, b] = [volume(ABAIXO, q), volume(ACIMA, q)]
    if (Math.abs(a - b - DIFERENCA) >= DIFERENCA) return false
    if (q && Math.abs(a - volume(ABAIXO, q - 1)) >= PARADO) return false
    for (let f = 0; f < P.faixas; f++)
      if ((f < VIZINHA_DE || f > VIZINHA_ATE) && b - volume(f, q) <= CONTRASTE) return false
    return true
  }
  for (let q = 0, de = 0; q <= n; q++) {
    if (q < n && vale(q)) continue
    if (q - de >= quadros(MINIMO)) r.push({ de, ate: q })
    de = q + 1
  }
  return r
}
