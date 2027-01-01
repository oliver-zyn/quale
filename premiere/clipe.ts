import type { Corte, Item, Selecao } from './adobe.ts'
import { ErroDoPainel } from './adobe.ts'

export interface Clipe {
  sequencia: string
  /** Os itens dele na linha do tempo, para achá-lo de novo. */
  ids: string[]
  caminho: string
  corte: Corte
}

/** Segundos. A imagem e o som do mesmo clipe podem diferir em menos de um quadro. */
const IGUAL = 0.05
const perto = (a: number, b: number) => Math.abs(a - b) < IGUAL

/** O mesmo arquivo, encaixado no mesmo lugar: a imagem e o som, mesmo com um mais curto. */
const juntos = (a: Item, b: Item) =>
  a.caminho === b.caminho &&
  a.velocidade === b.velocidade &&
  a.invertido === b.invertido &&
  perto(a.inicio - a.entrada, b.inicio - b.entrada)
const mesmoPedaco = (a: Item, b: Item) => perto(a.inicio, b.inicio) && perto(a.fim, b.fim)

/** O único clipe da seleção. Onde há som, vale o corte do som: é nele que os efeitos se ouvem. */
export function umClipe({ sequencia, itens }: Selecao): Clipe {
  const [primeiro] = itens
  if (!primeiro) throw new ErroDoPainel('sem-clipe')
  const comSom = itens.filter((i) => i.som)
  const semSom = itens.filter((i) => !i.som)
  const item = comSom[0] ?? primeiro
  const umPedaco = [comSom, semSom].every((lado) => lado.every((i) => mesmoPedaco(i, lado[0]!)))
  if (!umPedaco || !itens.every((i) => juntos(i, primeiro))) throw new ErroDoPainel('varios-clipes')
  if (primeiro.origem !== 'arquivo') throw new ErroDoPainel(primeiro.origem)
  const { caminho, inicio, fim, entrada, saida, velocidade, invertido } = item
  const corte = { inicio, fim, entrada, saida, velocidade, invertido }
  return { sequencia, ids: itens.map((i) => i.id), caminho, corte }
}
