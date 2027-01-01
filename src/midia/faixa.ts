import {
  AudioSampleSink,
  EncodedPacketSink,
  type InputAudioTrack,
  MATROSKA,
  MP4,
  QTFF,
  WEBM,
} from 'mediabunny'
import { comInstante } from './instantes.ts'
import { type Medidas, medir } from './medidas.ts'

/** Matroska é o MKV, que às vezes vem com nome de MP4. */
export const FORMATOS = [MP4, QTFF, WEBM, MATROSKA]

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

/** Lê a faixa aos poucos e devolve só as medidas dela. `aoLer` recebe a parte lida, de 0 a 1. */
export async function medirFaixa(
  faixa: InputAudioTrack,
  duracao: number,
  aoLer: (parte: number) => void,
): Promise<Medidas> {
  const medidas = medir(duracao)
  const pacotes = new EncodedPacketSink(faixa).packets(undefined, undefined, { metadataOnly: true })
  const proximo = async () => (await pacotes.next()).value?.timestamp
  let avisou = performance.now()
  for await (const { bloco, instante } of comInstante(decodificar(faixa), proximo)) {
    medidas.por(bloco.amostras, bloco.sampleRate, instante)
    if (performance.now() - avisou < AVISO) continue
    avisou = performance.now()
    aoLer(Math.min(1, Math.max(0, instante / duracao)))
  }
  return medidas.fim()
}
