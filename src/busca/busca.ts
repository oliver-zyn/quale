import type { Bipe } from './bipe.ts'
import type { Casador } from './casador.ts'
import type { Catalogo, Impressao, Molde } from './catalogo.ts'
import type { SomAchado, SomDoCatalogo, Trecho } from './contrato.ts'
import { MAXIMO_DE_CANDIDATOS, MESMO_COMECO } from './contrato.ts'
import { type Costumes, notasDoTrecho, notasDoVideo, acordoEm } from './nota.ts'
import { PARAMETROS as P, quadros, segundos } from './parametros.ts'

export interface Achado extends SomDoCatalogo {
  id: string
  /** Onde a busca reconheceu o som: o ponto mais forte dele, até 3,6 s depois do começo. */
  quadro: number
  /** Segundos. */
  comeco: number
  /** Segundos. */
  dura: number
  /** Quanto o som se destaca do acaso neste vídeo. */
  nota: number
  /** Quanto do som concorda com o vídeo ali, de 0 a 1. */
  acordo: number
  /** Só no bipe, que tem regra própria. Segundos. */
  fim?: number
}

function indiceDoMaior(x: Float32Array): number {
  let m = 0
  for (let i = 1; i < x.length; i++) if (x[i]! > x[m]!) m = i
  return m
}

/** As vezes em que o som passa do limite, da mais forte à mais fraca. Altera `notas`. */
export function picos(notas: Float32Array, limite: number): { quadro: number; nota: number }[] {
  const r = []
  for (;;) {
    const quadro = indiceDoMaior(notas)
    const nota = notas[quadro]!
    if (!(nota > limite)) return r
    r.push({ quadro, nota })
    notas.fill(-Infinity, Math.max(0, quadro - P.quadrosRepeticao), quadro + P.quadrosRepeticao)
  }
}

/**
 * Dois sons no mesmo instante são quase sempre versões do mesmo: fica o de nota maior. O bipe só tira
 * o que cabe inteiro dentro dele, porque um tom puro também casa com os bipes do catálogo.
 */
export function distintos(achados: Achado[]): Achado[] {
  const r: Achado[] = []
  for (const a of achados.toSorted((x, y) => y.nota - x.nota)) {
    const onde = segundos(a.quadro)
    const repete = (b: Achado) =>
      b.fim
        ? Math.min(a.comeco, onde) > b.comeco - P.folgaDoBipe && onde < b.fim + P.folgaDoBipe
        : Math.abs(onde - segundos(b.quadro)) < P.separacao ||
          Math.abs(a.comeco - b.comeco) < MESMO_COMECO
    if (a.fim || !r.some(repete)) r.push(a)
  }
  return r
}

const ultimoQuadro = ({ quadro }: Molde) => quadro.reduce((a, b) => Math.max(a, b), 0)

/** Do começo do som até o último ponto que o catálogo tem dele, em quadros. */
export const duracaoConhecida = ({ a, b, distancia, inicio }: Impressao) =>
  inicio + 1 + Math.max(ultimoQuadro(a), distancia + ultimoQuadro(b))

export const naTela = ({ id, nome, pagina, comeco, dura, nota, acordo }: Achado): SomAchado => ({
  id,
  nome,
  pagina,
  instante: comeco,
  dura,
  certeza: nota > P.notaCerteza && acordo > P.acordoCerteza ? 'certo' : 'talvez',
})

/** Os bipes com o nome que o catálogo dá a eles. */
export function nomearBipes(bipes: Bipe[], { sons, bipe }: Catalogo): Achado[] {
  if (bipe === null) return []
  const { nome, pagina } = sons[bipe]!
  return bipes.map(({ de, ate }) => ({
    id: `bipe-${de}`,
    nome,
    pagina,
    quadro: de,
    comeco: segundos(de),
    dura: segundos(ate - de),
    fim: segundos(ate),
    nota: Infinity,
    acordo: 1,
  }))
}

/** Um som em cada `partes`, a começar por `parte`: todo Web Worker recebe sons de todo tipo. */
export const repartir = (sons: Impressao[], parte: number, partes: number) =>
  sons.flatMap((som, i) => (i % partes === parte ? [{ som, indice: i }] : []))

/**
 * Uma parte do catálogo contra um vídeo. Os métodos são geradores: entre um som e outro, quem chama
 * pode mostrar o andamento, atender outra coisa ou parar.
 */
export class BuscaNoVideo {
  readonly #casador: Casador
  readonly #sons: ReturnType<typeof repartir>
  /** O que já foi medido de cada som. */
  readonly #medidos: { costumes: Costumes; achados: Achado[] }[] = []

  constructor(casador: Casador, sons: ReturnType<typeof repartir>) {
    this.#casador = casador
    this.#sons = sons
  }

  /** A cada som, a parte pronta de 0 a 1 e o que ele achou. */
  *procurar(): Generator<{ parte: number; achados: Achado[] }, void> {
    for (let i = 0; i < this.#sons.length; i++)
      yield { parte: (i + 1) / this.#sons.length, achados: this.#medir(i).achados }
  }

  /**
   * Os sons que tocam no trecho, pelo quadro em que são reconhecidos ou pelo começo: muito som só é
   * reconhecido segundos depois de começar, e o trecho pode ter só o começo dele.
   * Na hora, depois de `procurar`; antes, leva o tempo de uma busca, e gera uma vez o que sai dos
   * sons já medidos. As duas podem andar juntas: o que uma mede, a outra aproveita.
   */
  *candidatos(trecho: Trecho): Generator<Achado[] | undefined, Achado[]> {
    const total = this.#casador.quadros
    const de = Math.max(0, Math.floor(quadros(trecho.ini - P.folgaTrecho)))
    const ate = Math.min(total, Math.ceil(quadros(trecho.fim + P.folgaTrecho)))
    if (de >= ate) return []
    const r: Achado[] = []
    const sons = this.#sons.map((_, i) => i)
    const medidos = sons.filter((i) => this.#medidos[i])
    const faltam = sons.filter((i) => !this.#medidos[i])
    for (const i of [...medidos, ...faltam]) {
      if (i === faltam[0]) yield maisParecidos(r)
      const { costumes } = this.#medir(i)
      const { som } = this.#sons[i]!
      let melhor = { quadro: 0, nota: 0 }
      for (const atraso of som.inicio ? [0, som.inicio] : [0]) {
        const [a, b] = [de + atraso, Math.min(total, ate + atraso)]
        if (a >= b) continue
        const notas = notasDoTrecho(this.#casador, som, costumes, a, b)
        const q = indiceDoMaior(notas)
        if (notas[q]! > melhor.nota) melhor = { quadro: a + q, nota: notas[q]! }
      }
      if (melhor.nota > 0) r.push(this.#descrever(i, melhor))
      yield undefined
    }
    return maisParecidos(r)
  }

  #medir(i: number) {
    const medido = this.#medidos[i]
    if (medido) return medido
    const { notas, costumes } = notasDoVideo(this.#casador, this.#sons[i]!.som)
    const { quantos } = this.#casador.silencio()
    const calado = quantos < P.poucoSom * this.#casador.quadros
    const minimo = calado ? P.acordoCerteza : P.acordoTalvez
    const achados = picos(notas, P.notaTalvez)
      .map((p) => this.#descrever(i, p))
      .filter((a) => a.acordo > minimo)
    return (this.#medidos[i] = { costumes, achados })
  }

  #descrever(i: number, { quadro, nota }: { quadro: number; nota: number }): Achado {
    const { som, indice } = this.#sons[i]!
    const { nome, pagina, inicio } = som
    const comeco = Math.max(0, segundos(quadro - inicio))
    const acordo = acordoEm(this.#casador, som, quadro)
    const dura = segundos(duracaoConhecida(som))
    return { id: `${indice}-${quadro}`, nome, pagina, quadro, comeco, dura, nota, acordo }
  }
}

/** Um por página: o bipe pode vir pela regra dele e pelo molde. */
export function maisParecidos(achados: Achado[]): Achado[] {
  const r = new Map<string, Achado>()
  for (const a of achados.toSorted((x, y) => y.nota - x.nota))
    if (!r.has(a.pagina)) r.set(a.pagina, a)
  return [...r.values()].slice(0, MAXIMO_DE_CANDIDATOS)
}
