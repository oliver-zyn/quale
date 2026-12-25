import { type Casador, VOTO } from './casador.ts'
import type { Impressao, Molde } from './catalogo.ts'
import { PARAMETROS as P } from './parametros.ts'

/**
 * O que um som costuma dar neste vídeo. Com isto guardado, avaliar um trecho não exige refazer o
 * vídeo todo.
 */
export interface Costumes {
  a: Costume
  b: Costume
  /** O nono decil dos votos somados dos dois moldes. Infinito se a regra do sustentado não vale. */
  decil: number
}
interface Costume {
  /** A mediana dos votos: o que vale um vizinho fora do vídeo. */
  votos: number
  /** A mediana do destaque e quanto vale um voto acima dela, em desvios. */
  destaque: number
  escala: number
}

const NENHUM: Costume = { votos: 0, destaque: 0, escala: 0 }
const MUDO: Costumes = { a: NENHUM, b: NENHUM, decil: Infinity }

/** Os votos e o destaque são inteiros, então contar substitui ordenar. */
const MEIO = 8192
const conta = new Uint32Array(2 * MEIO)

/**
 * Os quantis `qs`, em ordem crescente, com a mesma interpolação do NumPy. Só dos quadros em que
 * `ouve` não é zero, que são `quantos`.
 */
function quantis(x: Int16Array, ouve: Uint8Array, quantos: number, qs: number[]): number[] {
  conta.fill(0)
  let v = MEIO
  for (let i = 0; i < x.length; i++) {
    if (!ouve[i]) continue
    const c = x[i]! + MEIO
    conta[c]!++
    if (c < v) v = c
  }
  let soma = conta[v]!
  const posicao = (k: number) => {
    while (soma <= k) soma += conta[++v]!
    return v - MEIO
  }
  return qs.map((q) => {
    const k = q * (quantos - 1)
    const a = posicao(Math.floor(k))
    return a + (posicao(Math.ceil(k)) - a) * (k - Math.floor(k))
  })
}

/** O valor que ficaria na posição `k` se `x` estivesse em ordem. Mexe na ordem de `x`. */
function selecionar(x: Float32Array, k: number): number {
  let de = 0
  let ate = x.length - 1
  while (de < ate) {
    const pivo = x[(de + ate) >> 1]!
    let i = de
    let j = ate
    while (i <= j) {
      while (x[i]! < pivo) i++
      while (x[j]! > pivo) j--
      if (i > j) break
      const troca = x[i]!
      x[i++] = x[j]!
      x[j--] = troca
    }
    if (k <= j) ate = j
    else if (k >= i) de = i
    else break
  }
  return x[k]!
}

function quantilSolto(x: Float32Array, q: number): number {
  const k = q * (x.length - 1)
  const a = selecionar(x, Math.floor(k))
  return a + (selecionar(x, Math.ceil(k)) - a) * (k - Math.floor(k))
}

/** Uma curva a partir do quadro `de`, com o que converte cada valor em nota: `x * escala + soma`. */
interface Curva {
  de: number
  x: Int16Array
  escala: number
  soma: number
}

/** Os votos e o destaque de um molde num trecho que está dentro do vídeo. */
interface DoMolde {
  votos: Curva
  destaque: Curva
  costume: Costume
}

/** Sem `costume`, o trecho tem de ser o vídeo inteiro, e ele é medido aqui. */
function percorrer(c: Casador, m: Molde, de: number, ate: number, sabido?: Costume): DoMolde {
  const porPonto = 1 / (m.db.length * VOTO)
  const ini = Math.max(0, de - P.alcance)
  const fim = Math.min(c.quadros, ate + P.alcance)
  const votos = c.casar(m, ini, fim).slice(de - ini, ate - ini)
  const { ouve, quantos } = c.silencio()
  const [quartil, mediana] = sabido
    ? [0, sabido.votos]
    : (quantis(votos, ouve, quantos, [0.25, 0.5]) as [number, number])
  const x = c.destacar(de - ini, ate - de, fim - ini, mediana).slice()
  const costume = sabido ?? medirCostume(c, x, quartil, mediana, porPonto)
  const escala = costume.escala / P.divisorPar
  return {
    votos: { de, x: votos, escala: porPonto / 2, soma: 0 },
    destaque: { de, x, escala, soma: -costume.destaque * escala },
    costume,
  }
}

function medirCostume(
  c: Casador,
  x: Int16Array,
  quartil: number,
  votos: number,
  porPonto: number,
): Costume {
  const { ouve, quantos } = c.silencio()
  const [destaque, alto] = quantis(x, ouve, quantos, [0.5, 0.84]) as [number, number]
  // A dispersão é medida só para cima, porque o destaque deixa uma sombra funda dos dois lados de
  // cada achado. Os votos não têm sombra: com o som repetido a cada segundo, são eles que seguram.
  const regua = Math.min(
    (alto - destaque) * porPonto + P.folgaDispersao,
    P.tetoDaRegua * (((votos - quartil) * porPonto) / P.quartil + P.folgaDispersao),
  )
  return { votos, destaque, escala: porPonto / regua }
}

/**
 * Soma a cada quadro de `a` o maior de `b` a `distancia` dele, com `folgaPar` quadros de tolerância.
 * O que cai fora do vídeo vale 0, que quer dizer "não sei".
 */
function somarPar(a: Curva, b: Curva, distancia: number, quadros: number): Float32Array {
  const r = new Float32Array(a.x.length)
  for (let i = 0; i < r.length; i++) {
    const de = a.de + i + distancia - P.folgaPar
    const ate = de + 2 * P.folgaPar
    const fora = de < 0 || ate >= quadros
    let maior = -Infinity
    for (let q = Math.max(0, de); q <= ate && q < quadros; q++)
      if (b.x[q - b.de]! > maior) maior = b.x[q - b.de]!
    let par = maior * b.escala + b.soma
    if (fora && par < 0) par = 0
    r[i] = a.x[i]! * a.escala + a.soma + par
  }
  return r
}

function avaliar(c: Casador, som: Impressao, de: number, ate: number, sabidos?: Costumes) {
  const { quadros } = c
  const { ouve, quantos } = c.silencio()
  if (!quantos) return { notas: new Float32Array(ate - de), costumes: sabidos ?? MUDO }
  const dentro = (q: number) => Math.min(quadros, Math.max(0, q))
  const inicioB = sabidos ? dentro(de + som.distancia - P.folgaPar) : 0
  const fimB = sabidos ? dentro(ate + som.distancia + P.folgaPar) : quadros
  const a = percorrer(c, som.a, de, ate, sabidos?.a)
  const b = percorrer(c, som.b, inicioB, fimB, sabidos?.b)
  const notas = somarPar(a.destaque, b.destaque, som.distancia, quadros)
  let decil = sabidos?.decil ?? Infinity
  if (som.sustentado) {
    // Vogal comprida e nota longa casam também nos vizinhos, e o destaque as derruba. Quando os
    // votos passam muito do que o vídeo costuma dar, isso já basta.
    const votos = somarPar(a.votos, b.votos, som.distancia, quadros)
    if (!sabidos) decil = quantilSolto(votos.filter((_, i) => ouve[i]), 0.9)
    const porVoto = P.notaDoSustentado / P.sobraDoSustentado
    for (let i = 0; i < notas.length; i++)
      notas[i] = Math.max(notas[i]!, (votos[i]! - decil) * porVoto)
  }
  for (let i = 0; i < notas.length; i++) if (!ouve[de + i]) notas[i] = 0
  return { notas, costumes: sabidos ?? { a: a.costume, b: b.costume, decil } }
}

/** Quanto dos pontos do som concorda no quadro, de 0 a 1, na média dos dois moldes. */
export function acordoEm(c: Casador, som: Impressao, quadro: number): number {
  const parte = (m: Molde, de: number, ate: number) => {
    let maior = 0
    for (const v of c.casar(m, de, ate)) if (v > maior) maior = v
    return maior / (m.db.length * VOTO)
  }
  const a = parte(som.a, quadro, quadro + 1)
  const de = Math.max(0, quadro + som.distancia - P.folgaPar)
  const ate = Math.min(c.quadros, quadro + som.distancia + P.folgaPar + 1)
  return de < ate ? (a + parte(som.b, de, ate)) / 2 : a
}

/** A nota do som em cada quadro do vídeo, em desvios do que os moldes dele costumam dar aqui. */
export const notasDoVideo = (c: Casador, som: Impressao) => avaliar(c, som, 0, c.quadros)

/** O mesmo que `notasDoVideo(...).notas.subarray(de, ate)`, só com a conta do trecho. */
export const notasDoTrecho = (
  c: Casador,
  som: Impressao,
  costumes: Costumes,
  de: number,
  ate: number,
) => avaliar(c, som, de, ate, costumes).notas
