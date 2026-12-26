export interface Conversor {
  /** O que já dá para converter com o que chegou. O resultado vale até a próxima chamada. */
  por(amostras: Float32Array): Float32Array
  /** O resto. Não aceita mais nada depois disto. */
  fim(): Float32Array
}

/** Metade das amostras que cada resultado olha, na menor das duas taxas. */
const MEIO = 16
/**
 * Onde o filtro corta pela metade, em parte da maior frequência que cabe nas duas taxas. De 48.000 para
 * 44.100 Hz, nada muda até 15 kHz, e a busca olha até 11.
 */
const CORTE = 0.9

const mdc = (a: number, b: number): number => (b ? mdc(b, a % b) : a)

/** Seno cardinal numa janela de Blackman, para `x` amostras de distância. */
function filtro(x: number, corte: number, meio: number) {
  if (Math.abs(x) >= meio) return 0
  const janela =
    0.42 + 0.5 * Math.cos((Math.PI * x) / meio) + 0.08 * Math.cos((2 * Math.PI * x) / meio)
  return janela * (x === 0 ? corte : Math.sin(Math.PI * corte * x) / (Math.PI * x))
}

/**
 * Muda a taxa de um áudio que chega aos pedaços. O resultado é o mesmo com qualquer tamanho de
 * pedaço, e cada som fica no instante em que estava.
 */
export function criarConversor(de: number, para: number): Conversor {
  if (de === para) return { por: (x) => x, fim: () => new Float32Array() }
  const g = mdc(de, para)
  /** Cada resultado anda `passo / fases` amostras na entrada. */
  const passo = de / g
  const fases = para / g
  // Par, para a conta poder ir de quatro em quatro.
  const meio = 2 * Math.ceil((MEIO / 2) * Math.max(1, de / para))
  const largura = 2 * meio
  const corte = CORTE * Math.min(1, para / de)
  const pesos = new Float32Array(fases * largura)
  for (let f = 0; f < fases; f++) {
    const linha = pesos.subarray(f * largura, (f + 1) * largura)
    for (let k = 0; k < largura; k++) linha[k] = filtro(k + 1 - meio - f / fases, corte, meio)
    const soma = linha.reduce((a, b) => a + b, 0)
    for (let k = 0; k < largura; k++) linha[k]! /= soma
  }

  let entrada = new Float32Array(4 * largura)
  let saida = new Float32Array(0)
  // Antes do começo, silêncio: o primeiro resultado fica em cima da primeira amostra.
  let cheio = meio - 1
  let fase = 0
  let recebidas = 0
  let entregues = 0

  const converter = (maximo: number) => {
    const cabem = Math.ceil(((cheio + 1) * fases) / passo) + 1
    if (saida.length < cabem) saida = new Float32Array(cabem)
    // Copiar para constantes locais e somar em quatro partes, que não esperam uma pela outra, tira um
    // quarto do tempo.
    const x = entrada
    const y = saida
    let n = 0
    let i = 0
    for (; i + largura <= cheio && n < maximo; n++) {
      let a = 0
      let b = 0
      let c = 0
      let d = 0
      for (let k = i, p = fase * largura; k < i + largura; k += 4, p += 4) {
        a += x[k]! * pesos[p]!
        b += x[k + 1]! * pesos[p + 1]!
        c += x[k + 2]! * pesos[p + 2]!
        d += x[k + 3]! * pesos[p + 3]!
      }
      y[n] = a + b + c + d
      fase += passo
      i += Math.floor(fase / fases)
      fase %= fases
    }
    entrada.copyWithin(0, i, cheio)
    cheio -= i
    entregues += n
    return saida.subarray(0, n)
  }

  const receber = (amostras: Float32Array) => {
    if (cheio + amostras.length > entrada.length) {
      const maior = new Float32Array(2 * (cheio + amostras.length))
      maior.set(entrada.subarray(0, cheio))
      entrada = maior
    }
    entrada.set(amostras, cheio)
    cheio += amostras.length
  }

  return {
    por(amostras) {
      recebidas += amostras.length
      receber(amostras)
      return converter(Infinity)
    },
    fim() {
      receber(new Float32Array(largura))
      return converter(Math.round((recebidas * fases) / passo) - entregues)
    },
  }
}
