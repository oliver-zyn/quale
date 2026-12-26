import type { Espectro, Trecho } from '../busca/contrato.ts'
import type { Tocador } from './tocador.ts'

/** Um vídeo aberto. */
export interface Midia {
  arquivo: string
  /** Largura dividida pela altura. */
  proporcao: number
  espectro: Espectro
  tocador: Tocador
  /** A onda dessa parte do vídeo em `n` barras de 0 a 1. */
  picos(n: number, janela: Trecho): Float32Array
  /** Põe a imagem dentro de `lugar`. Devolve como tirar. */
  montar(lugar: HTMLElement): () => void
  miniatura(t: number): Promise<string | null>
  /** Solta a memória. A mídia não serve mais depois disso. */
  fechar(): void
}
