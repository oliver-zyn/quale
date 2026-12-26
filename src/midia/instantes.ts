/** Quantos blocos conferir antes de confiar que cada um saiu de um pacote. */
const AMOSTRA = 8
/** Segundos. Os instantes dos blocos vêm arredondados para a taxa. */
const ARREDONDADO = 0.0001

/** Em segundos. `timestamp` é o instante que o decodificador deu ao bloco. */
interface Bloco {
  timestamp: number
  duration: number
}
interface Par<T> {
  bloco: T
  pacote: number | undefined
}

/**
 * Cada bloco de áudio decodificado com o seu instante. O Chrome conta o tempo somando as amostras:
 * depois de um buraco no meio do áudio, tudo sairia adiantado. Quem sabe a hora certa é o pacote de
 * onde o bloco saiu, e `proximo` devolve o instante de cada pacote, em ordem. Os primeiros blocos
 * esperam a conferência: um instante errado logo no começo apagaria áudio.
 */
export async function* comInstante<T extends Bloco>(
  blocos: AsyncIterable<T>,
  proximo: () => Promise<number | undefined>,
): AsyncGenerator<{ bloco: T; instante: number }> {
  let pacote: number | undefined
  let seguinte: number | undefined
  const andar = async () => {
    pacote = seguinte
    seguinte = await proximo()
  }
  /** O que o decodificador corta do primeiro pacote. */
  let corte = 0
  let comecou = false
  let valem: boolean | undefined
  const esperando: Par<T>[] = []

  const dizer = ({ bloco, pacote }: Par<T>) => ({
    bloco,
    instante: valem && pacote !== undefined ? pacote + corte : bloco.timestamp,
  })

  for await (const bloco of blocos) {
    if (!comecou) {
      comecou = true
      await andar()
      await andar()
      // O primeiro pacote do Vorbis não gera bloco nenhum.
      while (seguinte !== undefined && seguinte <= bloco.timestamp + ARREDONDADO) await andar()
      corte = pacote === undefined ? 0 : bloco.timestamp - pacote
    } else if (valem !== false) await andar()
    if (valem !== undefined) {
      yield dizer({ bloco, pacote })
      continue
    }
    esperando.push({ bloco, pacote })
    if (esperando.length < AMOSTRA) continue
    valem = combinam(esperando)
    yield* esperando.splice(0).map(dizer)
  }
  valem ??= combinam(esperando)
  yield* esperando.map(dizer)
}

/** Um bloco por pacote: o vão mais comum entre os pacotes é a duração de um bloco. */
function combinam(pares: Par<Bloco>[]) {
  const instantes = pares.flatMap(({ pacote }) => pacote ?? [])
  const vaos = instantes.slice(1).map((t, i) => t - instantes[i]!)
  if (!vaos.length) return false
  const comum = vaos.toSorted((a, b) => a - b)[vaos.length >> 1]!
  // O último de um áudio curto pode vir cortado.
  const inteiros = pares.slice(0, -1)
  const bloco = inteiros.reduce((soma, p) => soma + p.bloco.duration, 0) / inteiros.length
  return comum > bloco * 0.6 && comum < bloco * 1.6
}
