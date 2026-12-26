import { useSyncExternalStore } from 'react'

const ROTAS = ['inicio', 'video', 'meus-sons', 'creditos'] as const
export type Rota = (typeof ROTAS)[number]

const ouvintes = new Set<() => void>()
const avisar = () => {
  for (const ouvinte of ouvintes) ouvinte()
}
const assinar = (ouvinte: () => void) => {
  ouvintes.add(ouvinte)
  window.addEventListener('popstate', ouvinte)
  return () => {
    ouvintes.delete(ouvinte)
    window.removeEventListener('popstate', ouvinte)
  }
}
const rotaAgora = (): Rota => {
  const nome = location.hash.slice(1)
  return ROTAS.find((r) => r === nome) ?? 'inicio'
}

/** `trocar` não deixa a tela de agora no histórico. */
export function irPara(rota: Rota, trocar = false) {
  if (rota === rotaAgora()) return
  history[trocar ? 'replaceState' : 'pushState'](null, '', `#${rota}`)
  avisar()
}

export const useRota = () => useSyncExternalStore(assinar, rotaAgora)
