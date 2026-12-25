import type { Audio } from '../busca/contrato.ts'
import type { Midia } from './midia.ts'
import { ALTURA, fazerMiniatura, LARGURA } from './miniatura.ts'
import { barras, volumes } from './onda.ts'
import { Tocador } from './tocador.ts'

/**
 * O áudio inteiro passa pela memória para virar onda. Dez minutos usam uns 400 MB por um instante,
 * mais o tamanho do arquivo; uma hora passa de 4 GB, e o Chrome não lê arquivo de 2 GB ou mais.
 */
export const LIMITE_MB = 500
export const LIMITE_MINUTOS = 10
/** A taxa que a busca usa. */
const TAXA = 22_050
const EXTENSOES = /\.(mp4|m4v|mov|webm)$/i
export const ACEITOS = 'video/mp4,video/quicktime,video/webm,.mp4,.m4v,.mov,.webm'

export type MotivoDaRecusa =
  'formato' | 'ilegivel' | 'sem-audio' | 'audio-ilegivel' | 'tamanho' | 'duracao'

export class ErroDeVideo extends Error {
  readonly motivo: MotivoDaRecusa
  constructor(motivo: MotivoDaRecusa) {
    super(motivo)
    this.motivo = motivo
  }
}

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

/**
 * Se o MP4 ou MOV declara uma faixa de som que o navegador não soube ler. O índice do arquivo fica no
 * começo ou no fim, e cada faixa traz "hdlr", 8 bytes e o tipo: "soun" é som. O WebM não precisa:
 * só guarda áudio que os navegadores leem.
 */
async function declaraSom(arquivo: File) {
  const pedaco = 8 * 1024 * 1024
  const pontas = [arquivo.slice(0, pedaco), arquivo.slice(-pedaco)]
  for (const ponta of pontas) {
    const texto = new TextDecoder('latin1').decode(await ponta.arrayBuffer())
    if (/hdlr[^]{8}soun/.test(texto)) return true
  }
  return false
}

async function lerAudio(arquivo: File): Promise<Audio> {
  let dados: ArrayBuffer
  try {
    dados = await arquivo.arrayBuffer()
  } catch {
    throw new ErroDeVideo('ilegivel')
  }
  let lido: AudioBuffer
  try {
    lido = await new OfflineAudioContext(1, 1, TAXA).decodeAudioData(dados)
  } catch {
    throw new ErroDeVideo((await declaraSom(arquivo)) ? 'audio-ilegivel' : 'sem-audio')
  }
  const canais = Array.from({ length: lido.numberOfChannels }, (_, i) => lido.getChannelData(i))
  const amostras = new Float32Array(lido.length)
  for (const canal of canais)
    for (let i = 0; i < amostras.length; i++) amostras[i]! += canal[i]! / canais.length
  return { amostras, taxa: TAXA }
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
  protected aplicarMudo() {
    this.#video.muted = this.mudo
  }
}

export async function abrirVideo(arquivo: File, sinal: AbortSignal): Promise<Midia> {
  if (!EXTENSOES.test(arquivo.name)) throw new ErroDeVideo('formato')
  if (arquivo.size > LIMITE_MB * 1024 * 1024) throw new ErroDeVideo('tamanho')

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
    const audio = await lerAudio(arquivo)
    sinal.throwIfAborted()
    return midiaDoVideo(arquivo.name, url, video, duracao, audio, fechar)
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
  audio: Audio,
  fechar: () => void,
): Midia {
  const tocador = new TocadorDeVideo(video, duracao)
  const volume = volumes(audio)
  let fila: Promise<unknown> = Promise.resolve()
  return {
    arquivo,
    proporcao: video.videoWidth / video.videoHeight,
    audio,
    tocador,
    picos: (n) => barras(volume, duracao, n),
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
