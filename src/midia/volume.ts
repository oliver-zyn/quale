import { prende } from '../util/numeros.ts'

export const CHAVE = 'volume'
/** A régua anda de 5 em 5. */
export const PASSO = 5

export interface Volume {
  /** De 5 a 100. Mudo, guarda para onde "Ligar o som" volta. */
  nivel: number
  mudo: boolean
  /** O navegador não obedece ao nível: só dá para silenciar. É assim no iPhone. */
  fixo: boolean
}

/** O que estava guardado, ou o volume cheio se aquilo não servir. */
export function lerVolume(cru: string | null): Pick<Volume, 'nivel' | 'mudo'> {
  try {
    const { nivel, mudo } = JSON.parse(cru ?? '') as Record<string, unknown>
    if (typeof nivel === 'number' && nivel >= PASSO && nivel <= 100)
      return { nivel, mudo: mudo === true }
  } catch {}
  return { nivel: 100, mudo: false }
}

/** Chegar ao zero silencia, e `volta` é o nível que fica guardado. */
export function noNivel(valor: number, volta: number): Pick<Volume, 'nivel' | 'mudo'> {
  const nivel = prende(Math.round(valor / PASSO) * PASSO, 0, 100)
  return { nivel: nivel || volta, mudo: nivel === 0 }
}

/** De 0 a 1. */
export const ganho = ({ nivel, mudo, fixo }: Volume) => (mudo ? 0 : fixo ? 1 : nivel / 100)

const guardado = () => {
  try {
    return localStorage.getItem(CHAVE)
  } catch {
    return null
  }
}

let volume: Volume = { ...lerVolume(guardado()), fixo: false }
const ouvintes = new Set<() => void>()

export const assinarVolume = (ouvinte: () => void) => {
  ouvintes.add(ouvinte)
  return () => void ouvintes.delete(ouvinte)
}
export const volumeAtual = () => volume

function mudar(mudanca: Partial<Volume>) {
  volume = { ...volume, ...mudanca }
  for (const ouvinte of ouvintes) ouvinte()
}

function guardar(novo: Pick<Volume, 'nivel' | 'mudo'>) {
  mudar(novo)
  try {
    localStorage.setItem(CHAVE, JSON.stringify(novo))
  } catch {
    // Sem poder guardar, vale até fechar a página.
  }
}

export const porVolume = (valor: number, volta = volume.nivel) => guardar(noNivel(valor, volta))
export const silenciar = () => guardar({ nivel: volume.nivel, mudo: !volume.mudo })

/** Vê se o navegador obedece ao volume. O iOS às vezes aceita o valor e o desfaz logo depois. */
export function conferirVolume() {
  const prova = document.createElement('video')
  prova.volume = 0.4
  setTimeout(() => {
    if (Math.abs(prova.volume - 0.4) > 0.01) mudar({ fixo: true })
  })
}

/** Põe o volume do site neste vídeo, agora e a cada mudança. Devolve como soltar. */
export function seguirVolume(video: HTMLVideoElement) {
  const por = () => {
    video.volume = volume.fixo ? 1 : volume.nivel / 100
    video.muted = volume.mudo
  }
  por()
  return assinarVolume(por)
}
