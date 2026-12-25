import type { SomSalvo } from './sons.ts'
import { escreverLista, juntar, lerLista, MAXIMO_DE_SONS } from './sons.ts'

export const CHAVE = 'meus-sons'

/**
 * - `guardou`: está no navegador.
 * - `so-na-pagina`: ele recusou; a mudança vale até fechar a página.
 * - `sem-espaco`: ele recusou, e nada mudou.
 * - `cheia`: passaria do máximo de sons, e nada mudou.
 */
export type Resultado = 'guardou' | 'so-na-pagina' | 'sem-espaco' | 'cheia'

type Local = Pick<Storage, 'getItem' | 'setItem'>

/** A lista de sons guardada no navegador. Se ele recusar, a lista segue valendo só nesta página. */
export class Guarda {
  readonly #local: Local | null
  readonly #ouvintes = new Set<() => void>()
  #sons: SomSalvo[] = []
  #soNestaPagina = false

  constructor(local: Local | null) {
    this.#local = local
    const cru = this.#ler()
    const lista = cru === null ? null : lerLista(cru)
    if (lista?.ok) this.#sons = lista.sons
    // Guardado por outra versão ou estragado: vai para o lado antes que a próxima gravação apague.
    else if (cru !== null) this.#gravar(`${CHAVE}-ilegivel`, cru)
  }

  readonly sons = () => this.#sons

  readonly assinar = (ouvinte: () => void) => {
    this.#ouvintes.add(ouvinte)
    return () => void this.#ouvintes.delete(ouvinte)
  }

  /** Outra aba mudou a lista. */
  readonly reler = () => {
    if (this.#soNestaPagina) return
    this.#sons = this.#doNavegador()
    this.#avisar()
  }

  tem = (pagina: string) => this.#sons.some((s) => s.pagina === pagina)

  salvar = (som: SomSalvo) => this.#mudar((sons) => juntar([som], sons))

  tirar = (pagina: string) => this.#mudar((sons) => sons.filter((s) => s.pagina !== pagina))

  /** Põe de volta um som tirado, no lugar onde estava. */
  devolver = (som: SomSalvo, lugar: number) =>
    this.#mudar((sons) =>
      sons.some((s) => s.pagina === som.pagina) ? sons : sons.toSpliced(lugar, 0, som),
    )

  /**
   * Se a imagem não couber, o som continua guardado sem ela. Quando a lista já vale só nesta página,
   * a imagem entra mesmo assim: ela ainda aparece e vai na lista baixada.
   */
  porMiniatura = (pagina: string, miniatura: string) =>
    this.#mudar(
      (sons) => sons.map((s) => (s.pagina === pagina ? { ...s, miniatura } : s)),
      !this.#soNestaPagina,
    )

  /** Junta uma lista aberta. Se o navegador não tiver espaço para ela, nada muda. */
  juntar = (novos: SomSalvo[]) => this.#mudar((sons) => juntar(sons, novos), true)

  #mudar(mudanca: (sons: SomSalvo[]) => SomSalvo[], tudoOuNada = false): Resultado {
    // Parte do que está no navegador, e não da memória: outra aba pode ter salvado algo.
    const antes = this.#soNestaPagina ? this.#sons : this.#doNavegador()
    const novos = mudanca(antes)
    // Acima do máximo, a lista guardada não abriria de novo.
    if (novos.length > MAXIMO_DE_SONS && novos.length > antes.length) return 'cheia'
    const guardou = this.#gravar(CHAVE, escreverLista(novos))
    if (!guardou && tudoOuNada) return 'sem-espaco'
    this.#soNestaPagina = !guardou
    this.#sons = novos
    this.#avisar()
    return guardou ? 'guardou' : 'so-na-pagina'
  }

  #doNavegador() {
    const cru = this.#ler()
    if (cru === null) return this.#local ? [] : this.#sons
    const lista = lerLista(cru)
    return lista.ok ? lista.sons : this.#sons
  }

  #ler() {
    try {
      return this.#local?.getItem(CHAVE) ?? null
    } catch {
      return null
    }
  }

  #gravar(chave: string, valor: string) {
    try {
      if (!this.#local) return false
      this.#local.setItem(chave, valor)
      return true
    } catch {
      return false
    }
  }

  #avisar() {
    for (const ouvinte of this.#ouvintes) ouvinte()
  }
}

export function guardaDoNavegador() {
  let local: Storage | null = null
  try {
    // Com os dados do site bloqueados, só ler `localStorage` já lança erro.
    local = window.localStorage
  } catch {}
  const guarda = new Guarda(local)
  window.addEventListener('storage', (e) => {
    if (e.key === CHAVE || e.key === null) guarda.reler()
  })
  return guarda
}
