import type { Espectro } from './contrato.ts'
import { PARAMETROS as P, POR_DB } from './parametros.ts'

const melDeHz = (f: number) =>
  f < 1000 ? f / (200 / 3) : 15 + (Math.log(f / 1000) * 27) / Math.log(6.4)
const hzDeMel = (m: number) =>
  m < 15 ? (m * 200) / 3 : 1000 * Math.exp(((m - 15) * Math.log(6.4)) / 27)

interface Faixa {
  de: number
  pesos: Float64Array
}

/** Filtros triangulares de área igual na escala mel de Slaney: os mesmos do `librosa`. */
function filtrosMel(): Faixa[] {
  const [a, b] = [melDeHz(P.freqMin), melDeHz(P.freqMax)]
  const hz = Array.from({ length: P.faixas + 2 }, (_, i) =>
    hzDeMel(a + ((b - a) * i) / (P.faixas + 1)),
  )
  const passo = P.taxa / P.janela
  return Array.from({ length: P.faixas }, (_, i) => {
    const [ini, meio, fim] = [hz[i]!, hz[i + 1]!, hz[i + 2]!]
    const de = Math.ceil(ini / passo)
    const ate = Math.min(Math.floor(fim / passo), P.janela / 2)
    const pesos = new Float64Array(Math.max(0, ate - de + 1))
    for (let k = de; k <= ate; k++) {
      const f = k * passo
      const altura = Math.max(0, Math.min((f - ini) / (meio - ini), (fim - f) / (fim - meio)))
      pesos[k - de] = (altura * 2) / (fim - ini)
    }
    return { de, pesos }
  })
}

function criarFft(n: number) {
  const bits = Math.log2(n)
  const inverso = new Uint16Array(n)
  for (let i = 0; i < n; i++) inverso[i] = (inverso[i >> 1]! >> 1) | ((i & 1) << (bits - 1))
  const cos = new Float64Array(n / 2)
  const sen = new Float64Array(n / 2)
  for (let i = 0; i < n / 2; i++) {
    cos[i] = Math.cos((2 * Math.PI * i) / n)
    sen[i] = -Math.sin((2 * Math.PI * i) / n)
  }
  /** `re` e `im` já entram na ordem de bits invertidos. */
  const transformar = (re: Float64Array, im: Float64Array) => {
    for (let meio = 1; meio < n; meio *= 2) {
      const salto = n / (2 * meio)
      for (let i = 0; i < n; i += 2 * meio) {
        for (let j = 0, k = 0; j < meio; j++, k += salto) {
          const p = i + j
          const q = p + meio
          const c = cos[k]!
          const s = sen[k]!
          const xr = re[q]! * c - im[q]! * s
          const xi = re[q]! * s + im[q]! * c
          re[q] = re[p]! - xr
          im[q] = im[p]! - xi
          re[p] = re[p]! + xr
          im[p] = im[p]! + xi
        }
      }
    }
  }
  return { inverso, transformar }
}

/** Quadros guardados em cada bloco. Par, porque a FFT leva dois quadros reais por vez. */
const LOTE = 1024

/**
 * O volume em dB por faixa e quadro, de um áudio que chega aos pedaços: só a última janela fica na
 * memória. O áudio pode vir a 22.050, 44.100 ou 88.200 Hz: a janela cresce junto, e o espectro até
 * 11 kHz é o mesmo, sem converter.
 */
export function criarEspectro(taxa: number) {
  const multiplo = taxa / P.taxa
  if (![1, 2, 4].includes(multiplo)) throw new Error(`A busca não lê áudio a ${taxa} Hz.`)
  const n = P.janela * multiplo
  const salto = P.salto * multiplo
  /** Só até aqui os filtros olham; o resto do espectro não precisa ser calculado. */
  const uteis = P.janela / 2
  const filtros = filtrosMel()
  const { inverso, transformar } = criarFft(n)
  const hann = Float64Array.from(
    { length: n },
    (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n),
  )
  const re = new Float64Array(n)
  const im = new Float64Array(n)
  const energiaA = new Float64Array(uteis + 1)
  const energiaB = new Float64Array(uteis + 1)
  /** O 4 desfaz a soma de dois quadros numa FFT só; o múltiplo, as amostras a mais por janela. */
  const escala = 1 / (4 * multiplo * multiplo)

  /** Dois quadros seguidos. */
  const largura = n + salto
  const pendentes = new Float32Array(32 * largura)
  // O primeiro quadro é centrado no começo do áudio: antes dele, silêncio.
  let cheio = n / 2
  let recebidas = 0
  let feitos = 0
  /** Em cada bloco, um quadro inteiro depois do outro. */
  const blocos: Int16Array[] = []

  const guardar = (energia: Float64Array) => {
    if (feitos % LOTE === 0) blocos.push(new Int16Array(LOTE * P.faixas))
    const bloco = blocos.at(-1)!
    const lugar = (feitos++ % LOTE) * P.faixas
    for (let f = 0; f < P.faixas; f++) {
      const { de, pesos } = filtros[f]!
      let soma = 0
      for (let k = 0; k < pesos.length; k++) soma += pesos[k]! * energia[de + k]!
      bloco[lugar + f] = Math.round(10 * POR_DB * Math.log10(soma + P.energiaMinima))
    }
  }

  const doisQuadros = (de: number) => {
    for (let i = 0; i < n; i++) {
      const j = inverso[i]!
      const h = hann[i]!
      re[j] = pendentes[de + i]! * h
      im[j] = pendentes[de + i + salto]! * h
    }
    transformar(re, im)
    for (let k = 0; k <= uteis; k++) {
      const m = (n - k) & (n - 1)
      const sr = re[k]! + re[m]!
      const si = im[k]! - im[m]!
      const dr = re[k]! - re[m]!
      const di = im[k]! + im[m]!
      energiaA[k] = (sr * sr + si * si) * escala
      energiaB[k] = (dr * dr + di * di) * escala
    }
    guardar(energiaA)
    guardar(energiaB)
  }

  const calcular = () => {
    let de = 0
    for (; cheio - de >= largura; de += 2 * salto) doisQuadros(de)
    pendentes.copyWithin(0, de, cheio)
    cheio -= de
  }

  return {
    por(amostras: Float32Array) {
      recebidas += amostras.length
      for (let i = 0; i < amostras.length;) {
        const pedaco = amostras.subarray(i, i + pendentes.length - cheio)
        pendentes.set(pedaco, cheio)
        cheio += pedaco.length
        i += pedaco.length
        calcular()
      }
    },
    /** O áudio acabou. Não aceita mais nada depois disto. */
    fim(): Espectro {
      const quadros = 1 + Math.floor(recebidas / salto)
      while (feitos < quadros) {
        pendentes.fill(0, cheio, largura)
        cheio = largura
        calcular()
      }
      const db = new Int16Array(P.faixas * quadros)
      for (let q = 0; q < quadros; q++) {
        const bloco = blocos[Math.floor(q / LOTE)]!
        const lugar = (q % LOTE) * P.faixas
        for (let f = 0; f < P.faixas; f++) db[f * quadros + q] = bloco[lugar + f]!
      }
      return { quadros, db }
    },
  }
}
