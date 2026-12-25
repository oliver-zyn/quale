import type { SomDoCatalogo } from '../busca/contrato.ts'

/** Um som guardado. A página identifica o som: a lista nunca tem duas vezes a mesma. */
export interface SomSalvo extends SomDoCatalogo {
  /** Nome do arquivo de vídeo de onde veio. */
  video: string
  /** Quadro de 80 × 112 px, em `data:image/jpeg`. */
  miniatura: string | null
}

export const VERSAO = 1
const FORMATO = 'lista-de-sons'
/** Maior do que qualquer lista que o navegador consegue guardar: o que se baixa sempre abre. */
export const TAMANHO_MAXIMO = 16 * 1024 * 1024
export const MAXIMO_DE_SONS = 5000
const MAXIMO_DO_TEXTO = 300
const MAXIMO_DO_LINK = 2000
const MAXIMO_DA_MINIATURA = 60_000
const MINIATURA = /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/

export type Leitura =
  { ok: true; sons: SomSalvo[] } | { ok: false; motivo: 'estragado' | 'versao' | 'grande' }

/** O endereço normalizado, ou null se não for um link https comum. */
export function linkSeguro(valor: unknown): string | null {
  if (typeof valor !== 'string') return null
  try {
    const url = new URL(valor)
    if (url.protocol !== 'https:' || url.username || url.password) return null
    // Normalizado, o link cresce: o limite vale para o que será guardado e lido de volta.
    return url.href.length <= MAXIMO_DO_LINK ? url.href : null
  } catch {
    return null
  }
}

const texto = (v: unknown) =>
  typeof v === 'string' && v.trim() && v.length <= MAXIMO_DO_TEXTO ? v : null

/** Só o nome e o link de um som, ou null se um dos dois não servir. Vale para arquivo e para busca. */
export function somSeguro(valor: { nome?: unknown; pagina?: unknown }): SomDoCatalogo | null {
  const nome = texto(valor.nome)
  const pagina = linkSeguro(valor.pagina)
  return nome && pagina ? { nome, pagina } : null
}

function lerSom(valor: unknown): SomSalvo | null {
  if (typeof valor !== 'object' || valor === null) return null
  const v = valor as Record<string, unknown>
  const som = somSeguro(v)
  const video = texto(v.video)
  const miniatura = v.miniatura ?? null
  if (!som || !video) return null
  if (miniatura === null) return { ...som, video, miniatura }
  if (typeof miniatura !== 'string' || miniatura.length > MAXIMO_DA_MINIATURA) return null
  return MINIATURA.test(miniatura) ? { ...som, video, miniatura } : null
}

/**
 * Lê uma lista vinda de um arquivo ou do navegador, tratada como não confiável: só passam os campos
 * conhecidos, e um item inválido recusa a lista inteira, para nunca abrir pela metade.
 */
export function lerLista(json: string): Leitura {
  if (json.length > TAMANHO_MAXIMO) return { ok: false, motivo: 'grande' }
  let dados: unknown
  try {
    dados = JSON.parse(json)
  } catch {
    return { ok: false, motivo: 'estragado' }
  }
  if (typeof dados !== 'object' || dados === null) return { ok: false, motivo: 'estragado' }
  const { formato, versao, sons } = dados as Record<string, unknown>
  if (formato !== FORMATO || typeof versao !== 'number') return { ok: false, motivo: 'estragado' }
  if (versao !== VERSAO) return { ok: false, motivo: 'versao' }
  if (!Array.isArray(sons)) return { ok: false, motivo: 'estragado' }
  if (sons.length > MAXIMO_DE_SONS) return { ok: false, motivo: 'grande' }
  const lidos = sons.map(lerSom)
  if (lidos.includes(null)) return { ok: false, motivo: 'estragado' }
  return { ok: true, sons: juntar([], lidos as SomSalvo[]) }
}

export const escreverLista = (sons: SomSalvo[]) =>
  JSON.stringify({ formato: FORMATO, versao: VERSAO, sons })

/** Acrescenta no fim os que faltam. Quem já estava na lista fica como estava. */
export function juntar(atual: SomSalvo[], novos: SomSalvo[]): SomSalvo[] {
  const paginas = new Set(atual.map((s) => s.pagina))
  const saida = [...atual]
  for (const som of novos) {
    if (paginas.has(som.pagina)) continue
    paginas.add(som.pagina)
    saida.push(som)
  }
  return saida
}
