import { useCallback, useEffect, useSyncExternalStore } from 'react'
import type { Tom } from './tons.ts'
import { lerTons, resumo } from './tons.ts'
import urlDosTons from './tons.bin?url'

let tons: Map<number, Tom> | null = null
let pedido: Promise<void> | null = null
const ouvintes = new Set<() => void>()

async function baixar() {
  try {
    const r = await fetch(urlDosTons)
    if (!r.ok) throw new Error(`${urlDosTons} respondeu ${r.status}.`)
    tons = lerTons(await r.arrayBuffer())
    for (const ouvinte of ouvintes) ouvinte()
  } catch {
    // Sem os tons, os botões ficam na cor neutra, e a próxima tela tenta outra vez.
    pedido = null
  }
}

const assinar = (ouvinte: () => void) => {
  ouvintes.add(ouvinte)
  return () => void ouvintes.delete(ouvinte)
}

export type TomDe = (pagina: string) => Tom | undefined

/**
 * O tom de cada som, pela página dele. O arquivo é pequeno e separado do catálogo, para "Meus sons"
 * ter cor sem baixar a busca. Só é pedido com `precisa`.
 */
export function useTons(precisa = true): TomDe {
  const lidos = useSyncExternalStore(assinar, () => tons)
  useEffect(() => {
    if (precisa) pedido ??= baixar()
  }, [precisa])
  return useCallback((pagina) => lidos?.get(resumo(pagina)), [lidos])
}
