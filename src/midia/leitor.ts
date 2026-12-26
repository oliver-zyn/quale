import {
  AudioSampleSink,
  BlobSource,
  EncodedPacketSink,
  Input,
  type InputAudioTrack,
  MATROSKA,
  MP4,
  QTFF,
  WEBM,
} from 'mediabunny'
import { comInstante } from './instantes.ts'
import { type Medidas, medir, TAXA } from './medidas.ts'

/** O que se pede a este Web Worker, um pedido de cada vez. Cancelar é encerrar o Web Worker. */
export type PedidoDeLeitura =
  | { duracao: number; arquivo: File }
  /** O áudio já decodificado, a `TAXA`, que começa no segundo `comeco` do vídeo. */
  | { duracao: number; amostras: Float32Array; comeco: number }

export type RespostaDaLeitura =
  /** De 0 a 1. */
  | { tipo: 'andamento'; parte: number }
  | ({ tipo: 'pronto' } & Medidas)
  | { tipo: 'sem-audio' }
  /**
   * Não deu para ler aos poucos: o navegador não sabe (`sabe` é falso) ou parou no meio. `comeco` é o
   * segundo do vídeo em que o som começa.
   */
  | { tipo: 'nao-leu'; sabe: boolean; comeco: number }

const escopo = self as unknown as {
  postMessage(r: RespostaDaLeitura, transferir?: Transferable[]): void
  onmessage: ((e: MessageEvent<PedidoDeLeitura>) => void) | null
}

/** Milissegundos entre um aviso de andamento e outro. */
const AVISO = 100

/** A média dos canais. */
function juntarCanais(canais: number, ler: (canal: number) => Float32Array) {
  const juntos = ler(0)
  if (canais === 1) return juntos
  for (let c = 1; c < canais; c++) {
    const canal = ler(c)
    for (let i = 0; i < juntos.length; i++) juntos[i]! += canal[i]!
  }
  for (let i = 0; i < juntos.length; i++) juntos[i]! /= canais
  return juntos
}

/** O áudio em um canal, bloco a bloco. */
async function* decodificar(faixa: InputAudioTrack) {
  for await (const bloco of new AudioSampleSink(faixa).samples()) {
    const { numberOfFrames, numberOfChannels, sampleRate, timestamp, duration } = bloco
    const amostras = juntarCanais(numberOfChannels, (planeIndex) => {
      const canal = new Float32Array(numberOfFrames)
      bloco.copyTo(canal, { planeIndex, format: 'f32-planar' })
      return canal
    })
    bloco.close()
    yield { amostras, sampleRate, timestamp, duration }
  }
}

async function medirFaixa(faixa: InputAudioTrack, duracao: number): Promise<Medidas> {
  const medidas = medir(duracao)
  const pacotes = new EncodedPacketSink(faixa).packets(undefined, undefined, { metadataOnly: true })
  const proximo = async () => (await pacotes.next()).value?.timestamp
  let avisou = performance.now()
  for await (const { bloco, instante } of comInstante(decodificar(faixa), proximo)) {
    medidas.por(bloco.amostras, bloco.sampleRate, instante)
    if (performance.now() - avisou < AVISO) continue
    avisou = performance.now()
    const parte = Math.min(1, Math.max(0, instante / duracao))
    escopo.postMessage({ tipo: 'andamento', parte })
  }
  return medidas.fim()
}

function entregar(medidas: Medidas) {
  const { espectro, volumes } = medidas
  escopo.postMessage({ tipo: 'pronto', ...medidas }, [espectro.db.buffer, volumes.buffer])
}

async function lerArquivo(arquivo: File, duracao: number) {
  // Matroska é o MKV, que às vezes vem com nome de MP4.
  const formats = [MP4, QTFF, WEBM, MATROSKA]
  const entrada = new Input({ source: new BlobSource(arquivo), formats })
  let comeco = 0
  let sabe = false
  try {
    const faixa = await entrada.getPrimaryAudioTrack()
    if (!faixa) return escopo.postMessage({ tipo: 'sem-audio' })
    comeco = Math.max(0, await faixa.getFirstTimestamp())
    sabe = await faixa.canDecode()
    if (sabe) return entregar(await medirFaixa(faixa, duracao))
  } catch {
    // Um índice que a biblioteca não entende não condena o vídeo: o navegador ainda pode lê-lo.
  } finally {
    entrada.dispose()
  }
  escopo.postMessage({ tipo: 'nao-leu', sabe, comeco })
}

escopo.onmessage = ({ data: p }) => {
  if ('arquivo' in p) return void lerArquivo(p.arquivo, p.duracao)
  const medidas = medir(p.duracao)
  medidas.por(p.amostras, TAXA, p.comeco)
  entregar(medidas.fim())
}
