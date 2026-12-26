import type { PedidoDeLeitura, RespostaDaLeitura } from './leitor.ts'
import type { Medidas } from './medidas.ts'
import { TAXA } from './medidas.ts'
import { ErroDeVideo } from './recusa.ts'

/**
 * Sem ler aos poucos, o arquivo e o áudio inteiros passam pela memória. Cinco minutos usam uns
 * 400 MB por um instante, mais o tamanho do arquivo.
 */
export const LIMITE_INTEIRO_MB = 500
export const LIMITE_INTEIRO_MINUTOS = 5

type Fim = Exclude<RespostaDaLeitura, { tipo: 'andamento' }>

/** O Web Worker que terminou o último pedido, pronto para outro mesmo sem internet. */
let livre: Worker | null = null

/** Cancelar encerra o Web Worker: a leitura para na hora e a memória dela é solta. */
function pedir(
  pedido: PedidoDeLeitura,
  sinal: AbortSignal,
  aoLer: (parte: number) => void,
  transferir: Transferable[] = [],
) {
  return new Promise<Fim>((ok, falhou) => {
    if (sinal.aborted) return falhou(sinal.reason)
    const worker =
      livre ?? new Worker(new URL('./leitor.ts', import.meta.url), { type: 'module' })
    livre = null
    const desistir = (motivo: unknown) => {
      sinal.removeEventListener('abort', cancelar)
      worker.terminate()
      falhou(motivo)
    }
    const cancelar = () => desistir(sinal.reason)
    sinal.addEventListener('abort', cancelar)
    worker.onerror = () => desistir(new ErroDeVideo('leitura'))
    worker.onmessage = ({ data: r }: MessageEvent<RespostaDaLeitura>) => {
      if (r.tipo === 'andamento') return aoLer(r.parte)
      sinal.removeEventListener('abort', cancelar)
      livre?.terminate()
      livre = worker
      ok(r)
    }
    worker.postMessage(pedido, transferir)
  })
}

// Cancelar não para uma decodificação inteira que já começou: uma de cada vez, para a memória não
// somar.
let decodificacao: Promise<unknown> = Promise.resolve()

/** O áudio inteiro de uma vez, em um canal, a `TAXA`. */
function decodificarInteiro(arquivo: File, sinal: AbortSignal) {
  const decodificar = async () => {
    sinal.throwIfAborted()
    let dados: ArrayBuffer
    try {
      dados = await arquivo.arrayBuffer()
    } catch {
      throw new ErroDeVideo('ilegivel')
    }
    sinal.throwIfAborted()
    let lido: AudioBuffer
    try {
      lido = await new OfflineAudioContext(1, 1, TAXA).decodeAudioData(dados)
    } catch {
      throw new ErroDeVideo('audio-ilegivel')
    }
    sinal.throwIfAborted()
    const canais = Array.from({ length: lido.numberOfChannels }, (_, i) => lido.getChannelData(i))
    const amostras = new Float32Array(lido.length)
    for (const canal of canais)
      for (let i = 0; i < canal.length; i++) amostras[i]! += canal[i]! / canais.length
    return amostras
  }
  const esta = decodificacao.then(decodificar)
  decodificacao = esta.catch(() => {})
  return esta
}

/** Lê o áudio do vídeo e devolve só o que o site usa dele. `aoLer` recebe a parte lida, de 0 a 1. */
export async function lerAudio(
  arquivo: File,
  duracao: number,
  sinal: AbortSignal,
  aoLer: (parte: number) => void,
): Promise<Medidas> {
  let r = await pedir({ arquivo, duracao }, sinal, aoLer)
  if (r.tipo === 'nao-leu') {
    const curto =
      arquivo.size <= LIMITE_INTEIRO_MB * 1024 * 1024 && duracao <= LIMITE_INTEIRO_MINUTOS * 60
    if (!curto) throw new ErroDeVideo(r.sabe ? 'audio-ilegivel' : 'so-curto')
    const { comeco } = r
    const amostras = await decodificarInteiro(arquivo, sinal)
    r = await pedir({ amostras, comeco, duracao }, sinal, aoLer, [amostras.buffer])
  }
  if (r.tipo === 'pronto') return r
  throw new ErroDeVideo(r.tipo === 'sem-audio' ? 'sem-audio' : 'leitura')
}
