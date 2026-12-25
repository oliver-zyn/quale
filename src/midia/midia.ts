import type { Audio } from '../busca/contrato.ts'
import type { Tocador } from './tocador.ts'

/** Um vídeo aberto: o da pessoa ou o exemplo animado. */
export interface Midia {
  arquivo: string
  /** Largura dividida pela altura. */
  proporcao: number
  audio: Audio
  tocador: Tocador
  /** A onda em `n` barras de 0 a 1. */
  picos(n: number): Float32Array
  /** Põe a imagem dentro de `lugar`. Devolve como tirar. */
  montar(lugar: HTMLElement): () => void
  miniatura(t: number): Promise<string | null>
  /** Mostra até onde a busca chegou, se for barato. */
  acompanhar?(t: number): void
  /** Solta a memória. A mídia não serve mais depois disso. */
  fechar(): void
}
