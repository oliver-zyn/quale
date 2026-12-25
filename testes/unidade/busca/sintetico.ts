import { PARAMETROS as P } from '../../../src/busca/parametros.ts'

const SR = P.taxa
const { sin, exp, PI } = Math
/** Amostras: metades de quadros inteiros, senão o segundo molde cai entre dois quadros. */
const SOM_A = 130 * P.salto

export function ruido(n: number, s: number) {
  return Float64Array.from({ length: n }, () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 2 ** 32 - 0.5
  })
}

const som = (segundos: number, f: (t: number, i: number) => number) =>
  Float64Array.from({ length: Math.floor(segundos * SR) }, (_, i) => f(i / SR, i))

/** Onde cada som foi posto: segundo, som (A a D) e volume. O último A é cortado pelo fim do vídeo. */
export const LUGARES = [
  [3, 0, 0.9],
  [7.5, 1, 0.4],
  [13, 2, 0.5],
  [16.2, 0, 0.8],
  [22, 3, 0.5],
] as const
const SEGUNDOS = 40
const BIPE = { de: 28, dura: 0.5, volume: 0.3 }

/**
 * O áudio de `referencia.json`: ruído e um tom, com quatro sons dentro e um bipe de 1.000 Hz. Quem
 * mudar algo aqui refaz a referência em Python com as mesmas contas.
 */
export function videoSintetico(): Float32Array {
  const estalo = ruido(Math.floor(0.4 * SR), 7)
  const chiado = ruido(SOM_A, 9)
  const acorde = [620, 930, 1550, 2480, 3720, 5270]
  const sons = [
    som(SOM_A / SR, (t, i) => {
      const subida = sin(2 * PI * (500 * t + 1000 * t * t)) * exp(-2 * t)
      return subida + chiado[i]! * sin(2 * PI * 3 * t) ** 2
    }),
    som(3, (t) => sin(2 * PI * (400 * t + 500 * t * t)) * exp(-3 * (t % 1.3))),
    som(0.4, (t, i) => estalo[i]! * exp(-12 * t) + 0.4 * sin(2 * PI * 1800 * t) * exp(-6 * t)),
    som(0.8, (t) => 0.3 * acorde.reduce((soma, f) => soma + sin(2 * PI * f * t), 0)),
  ]
  const n = SEGUNDOS * SR
  const x = ruido(n, 1).map((v, i) => {
    const t = i / SR
    const tom = 0.03 * sin(2 * PI * (220 + 40 * sin(2 * PI * 0.5 * t)) * t)
    return v * 0.08 * (1 + 0.8 * sin(2 * PI * 0.37 * t)) + tom
  })
  const somar = (de: number, k: number, volume: number) => {
    const s = sons[k]!
    for (let i = 0; i < s.length && de + i < n; i++) x[de + i]! += volume * s[i]!
  }
  const noQuadro = (amostra: number) => Math.floor(amostra / P.salto) * P.salto
  somar(noQuadro(n - SOM_A / 2), 0, 0.9)
  for (const [seg, k, volume] of LUGARES) somar(noQuadro(seg * SR), k, volume)
  for (let i = 0; i < Math.floor(BIPE.dura * SR); i++)
    x[BIPE.de * SR + i]! += BIPE.volume * sin((2 * PI * 1000 * i) / SR)
  return Float32Array.from(x)
}
