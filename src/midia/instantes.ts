/** Quantos blocos conferir antes de confiar que cada um saiu de um pacote. */
const AMOSTRA = 8
/** Segundos. Os instantes dos blocos vêm arredondados para a taxa. */
const ARREDONDADO = 0.0001

/**
 * O instante de cada bloco de áudio decodificado. O Chrome conta o tempo somando as amostras: depois
 * de um buraco no meio do áudio, tudo sairia adiantado. Quem sabe a hora certa é o pacote de onde o
 * bloco saiu, e `proximo` devolve o instante de cada pacote, em ordem.
 */
export function criarPares(proximo: () => Promise<number | undefined>) {
  let pacote: number | undefined
  let seguinte: number | undefined
  /** O que o decodificador corta do primeiro pacote. */
  let corte = 0
  let vistos = 0
  /** Segundos somados de blocos e de pacotes. Se não andam juntos, os pares não valem. */
  let nosBlocos = 0
  const primeiros: number[] = []
  let valem = true

  const andar = async () => {
    pacote = seguinte
    seguinte = await proximo()
  }

  return {
    /** `contado` é o instante que o decodificador deu ao bloco. */
    async instante(contado: number, duracao: number): Promise<number> {
      if (!valem) return contado
      if (!vistos) {
        await andar()
        await andar()
        // O primeiro pacote do Vorbis não gera bloco nenhum.
        while (seguinte !== undefined && seguinte <= contado + ARREDONDADO) await andar()
        corte = pacote === undefined ? 0 : contado - pacote
      } else await andar()
      vistos++
      if (pacote === undefined) return contado
      if (vistos <= AMOSTRA) {
        primeiros.push(pacote)
        if (vistos < AMOSTRA) nosBlocos += duracao
        else valem = combinam(primeiros, nosBlocos / (AMOSTRA - 1))
      }
      return valem ? pacote + corte : contado
    },
  }
}

/** Um bloco por pacote: o vão mais comum entre os pacotes é a duração de um bloco. */
function combinam(instantes: number[], bloco: number) {
  const vaos = instantes.slice(1).map((t, i) => t - instantes[i]!)
  const comum = vaos.toSorted((a, b) => a - b)[vaos.length >> 1]!
  return comum > bloco * 0.6 && comum < bloco * 1.6
}
