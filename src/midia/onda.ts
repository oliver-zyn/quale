import type { Trecho } from '../busca/contrato.ts'

/** Quantas medidas de volume por segundo a onda guarda. */
const MEDIDAS = 100

/** O volume (RMS) a cada 10 ms, de um áudio que chega aos pedaços. */
export function criarVolumes(taxa: number) {
  const janela = taxa / MEDIDAS
  const prontos: number[] = []
  /** Da janela aberta. */
  let soma = 0
  let quantas = 0
  let faltam = Math.floor(janela)
  const fechar = () => {
    prontos.push(Math.sqrt(soma / quantas))
    soma = 0
    quantas = 0
    const n = prontos.length
    faltam = Math.floor((n + 1) * janela) - Math.floor(n * janela)
  }
  return {
    por(amostras: Float32Array) {
      for (let i = 0; i < amostras.length;) {
        const ate = Math.min(amostras.length, i + faltam)
        let s = 0
        for (let k = i; k < ate; k++) s += amostras[k]! * amostras[k]!
        soma += s
        quantas += ate - i
        faltam -= ate - i
        i = ate
        if (!faltam) fechar()
      }
    },
    fim() {
      if (quantas) fechar()
      return Float32Array.from(prontos)
    },
  }
}

/**
 * Reduz os volumes a `n` barras de 0 a 1, cada uma com o momento mais alto do seu pedaço. Vista de
 * perto, a partir do segundo `ini`, a onda guarda a altura que tem no vídeo inteiro.
 */
export function barras(
  volumes: Float32Array,
  duracao: number,
  n: number,
  ini = 0,
): Float32Array {
  const saida = new Float32Array(n)
  const porBarra = (duracao * MEDIDAS) / n
  const maior = volumes.reduce((a, b) => Math.max(a, b), 0)
  for (let i = 0; i < n; i++) {
    const de = Math.floor(ini * MEDIDAS + i * porBarra)
    const ate = Math.max(de + 1, Math.floor(ini * MEDIDAS + (i + 1) * porBarra))
    let pico = 0
    for (let k = de; k < ate && k < volumes.length; k++) pico = Math.max(pico, volumes[k]!)
    saida[i] = pico
  }
  // Abaixo disto é silêncio: esticar só mostraria ruído como se fosse som.
  if (maior < 0.0005) return saida.fill(0)
  return saida.map((v) => v / maior)
}

export interface Pedaco {
  instante: number
  /** Segundos. */
  dura: number
}

/**
 * De qual som é cada uma das `n` barras da janela, ou -1. Vale o último que começou, e todo som tem
 * ao menos uma barra: num vídeo longo, o som inteiro cabe em menos do que isso.
 */
export function donos(sons: Pedaco[], { ini, fim }: Trecho, n: number): Int16Array {
  const saida = new Int16Array(n).fill(-1)
  const noPasso = (t: number) => ((t - ini) / (fim - ini)) * n
  sons.forEach(({ instante, dura }, i) => {
    const de = Math.floor(noPasso(instante))
    const ate = Math.max(de + 1, Math.ceil(noPasso(instante + dura)))
    if (ate > 0) saida.fill(i, Math.max(0, de), ate)
  })
  return saida
}
