import type { Audio } from '../busca/contrato.ts'

/** Quantas medidas de volume por segundo a onda guarda. */
const MEDIDAS = 100

/** O volume (RMS) do áudio a cada 10 ms. */
export function volumes({ amostras, taxa }: Audio): Float32Array {
  const janela = taxa / MEDIDAS
  const n = Math.ceil(amostras.length / janela)
  const saida = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const de = Math.floor(i * janela)
    const ate = Math.min(amostras.length, Math.floor((i + 1) * janela))
    let soma = 0
    for (let k = de; k < ate; k++) soma += amostras[k]! * amostras[k]!
    saida[i] = Math.sqrt(soma / Math.max(1, ate - de))
  }
  return saida
}

/** Reduz os volumes a `n` barras de 0 a 1, cada uma com o momento mais alto do seu pedaço. */
export function barras(volumes: Float32Array, duracao: number, n: number): Float32Array {
  const saida = new Float32Array(n)
  const porBarra = (duracao * MEDIDAS) / n
  let maior = 0
  for (let i = 0; i < n; i++) {
    const de = Math.floor(i * porBarra)
    const ate = Math.max(de + 1, Math.floor((i + 1) * porBarra))
    let pico = 0
    for (let k = de; k < ate && k < volumes.length; k++) pico = Math.max(pico, volumes[k]!)
    saida[i] = pico
    maior = Math.max(maior, pico)
  }
  // Abaixo disto é silêncio: esticar só mostraria ruído como se fosse som.
  if (maior < 0.0005) return saida.fill(0)
  return saida.map((v) => v / maior)
}
