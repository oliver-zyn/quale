import { lerAudio } from './leitura.ts'
import type { Medidas } from './medidas.ts'
import type { Midia } from './midia.ts'
import { ALTURA, fazerMiniatura, LARGURA } from './miniatura.ts'
import { barras } from './onda.ts'
import { ErroDeVideo } from './recusa.ts'
import { Tocador } from './tocador.ts'
import { seguirVolume } from './volume.ts'

export const LIMITE_GB = 2
export const LIMITE_MINUTOS = 30
const EXTENSOES = /\.(mp4|m4v|mov|webm)$/i
export const ACEITOS = 'video/mp4,video/quicktime,video/webm,.mp4,.m4v,.mov,.webm'

/** Espera um evento do vídeo. Rejeita se o navegador não conseguir ler ou se `sinal` cancelar. */
function esperar(video: HTMLVideoElement, evento: string, sinal: AbortSignal) {
  return new Promise<void>((resolver, rejeitar) => {
    const ouvintes = new AbortController()
    const { signal } = ouvintes
    const fim = (acao: () => void) => () => {
      ouvintes.abort()
      acao()
    }
    if (sinal.aborted) return rejeitar(sinal.reason)
    video.addEventListener(evento, fim(resolver), { signal })
    video.addEventListener(
      'error',
      fim(() => rejeitar(new ErroDeVideo('ilegivel'))),
      { signal },
    )
    sinal.addEventListener(
      'abort',
      fim(() => rejeitar(sinal.reason)),
      { signal },
    )
  })
}

async function carregar(video: HTMLVideoElement, url: string, sinal: AbortSignal) {
  video.preload = 'auto'
  video.playsInline = true
  const pronto = esperar(video, 'loadedmetadata', sinal)
  video.src = url
  await pronto
}

/** WebM gravado no navegador não traz a duração: ela só aparece depois de ir até o fim. */
async function acharDuracao(video: HTMLVideoElement, sinal: AbortSignal) {
  if (video.duration !== Infinity) return video.duration
  let chegou = esperar(video, 'seeked', sinal)
  video.currentTime = Number.MAX_SAFE_INTEGER
  await chegou
  const duracao = video.duration === Infinity ? video.currentTime : video.duration
  chegou = esperar(video, 'seeked', sinal)
  video.currentTime = 0
  await chegou
  return duracao
}

class TocadorDeVideo extends Tocador {
  readonly #video: HTMLVideoElement

  constructor(video: HTMLVideoElement, duracao: number) {
    super(duracao)
    this.#video = video
    // Teclas de mídia e fones também pausam. O aviso chega atrasado: se o vídeo já voltou a tocar,
    // era de uma pausa anterior.
    video.addEventListener('pause', () => {
      if (video.paused && !video.ended) this.pausar()
    })
    video.addEventListener('ended', () => {
      if (!this.tocando) return
      this.pausar()
      this.ir(this.duracao)
    })
  }

  protected comecar() {
    this.#video.play().catch((e: unknown) => {
      // AbortError é só uma pausa que chegou antes de o vídeo começar.
      if (!(e instanceof DOMException && e.name === 'AbortError')) this.pausar()
    })
  }
  protected parar() {
    this.#video.pause()
  }
  protected posicionar(t: number) {
    this.#video.currentTime = t
  }
  protected tempoAgora() {
    return this.#video.currentTime
  }
}

/** `aoLer` recebe quanto do áudio já foi lido, de 0 a 1. */
export async function abrirVideo(
  arquivo: File,
  sinal: AbortSignal,
  aoLer: (parte: number) => void,
): Promise<Midia> {
  if (!EXTENSOES.test(arquivo.name)) throw new ErroDeVideo('formato')
  if (arquivo.size > LIMITE_GB * 1024 ** 3) throw new ErroDeVideo('tamanho')

  const url = URL.createObjectURL(arquivo)
  const video = document.createElement('video')
  const fechar = () => {
    video.removeAttribute('src')
    video.load()
    URL.revokeObjectURL(url)
  }
  try {
    await carregar(video, url, sinal)
    // Sem imagem: ou é só áudio, ou o navegador não conhece o formato da imagem.
    if (!video.videoWidth) throw new ErroDeVideo('ilegivel')
    const duracao = await acharDuracao(video, sinal)
    if (!(duracao > 0)) throw new ErroDeVideo('ilegivel')
    if (duracao > LIMITE_MINUTOS * 60) throw new ErroDeVideo('duracao')
    const medidas = await lerAudio(arquivo, duracao, sinal, aoLer)
    sinal.throwIfAborted()
    return midiaDoVideo(arquivo.name, url, video, duracao, medidas, fechar)
  } catch (e) {
    fechar()
    throw e
  }
}

function midiaDoVideo(
  arquivo: string,
  url: string,
  video: HTMLVideoElement,
  duracao: number,
  { espectro, volumes }: Medidas,
  fechar: () => void,
): Midia {
  const tocador = new TocadorDeVideo(video, duracao)
  const soltarVolume = seguirVolume(video)
  let fila: Promise<unknown> = Promise.resolve()
  return {
    arquivo,
    proporcao: video.videoWidth / video.videoHeight,
    espectro,
    tocador,
    picos: (n, { ini, fim }) => barras(volumes, fim - ini, n, ini),
    montar(lugar) {
      lugar.append(video)
      return () => {
        tocador.pausar()
        video.remove()
      }
    },
    miniatura(t) {
      const foto = fila.then(() => fotografar(url, Math.min(t, duracao)))
      fila = foto
      return foto
    },
    fechar() {
      tocador.pausar()
      soltarVolume()
      // Uma miniatura pedida antes de trocar de vídeo ainda precisa do arquivo.
      void fila.finally(fechar)
    },
  }
}

/** Usa outro elemento de vídeo, para não tirar do lugar o que está na tela. */
async function fotografar(url: string, t: number) {
  const sinal = AbortSignal.timeout(10_000)
  const video = document.createElement('video')
  video.muted = true
  try {
    await carregar(video, url, sinal)
    const chegou = esperar(video, 'seeked', sinal)
    video.currentTime = t
    await chegou
    return fazerMiniatura((c) => {
      const escala = Math.max(LARGURA / video.videoWidth, ALTURA / video.videoHeight)
      const l = video.videoWidth * escala
      const a = video.videoHeight * escala
      c.drawImage(video, (LARGURA - l) / 2, (ALTURA - a) / 2, l, a)
    })
  } catch {
    return null
  } finally {
    video.removeAttribute('src')
    video.load()
  }
}
