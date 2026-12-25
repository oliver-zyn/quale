import { useSyncExternalStore } from 'react'
import type { Tocador } from './tocador.ts'

/** Lê algo do tocador. O componente só é refeito quando o valor lido muda. */
export const useTocador = <T extends string | number | boolean | null>(
  tocador: Tocador,
  ler: (t: Tocador) => T,
) => useSyncExternalStore(tocador.assinar, () => ler(tocador))
