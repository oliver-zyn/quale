import { CustomSource, Input } from 'mediabunny'
import { FORMATOS, medirFaixa } from '../../src/midia/faixa.ts'
import type { Medidas } from '../../src/midia/medidas.ts'
import { textoDoErro } from './texto.ts'

export type ParaOLeitor =
  | { tamanho: number }
  | { id: number; bytes: Uint8Array<ArrayBuffer> }
  | { id: number; erro: string }

export type DoLeitor =
  | { tipo: 'ler'; id: number; de: number; ate: number }
  | { tipo: 'faixa'; codec: string; canais: number; taxa: number; duracao: number; sabe: boolean }
  | { tipo: 'andamento'; parte: number }
  | { tipo: 'pronto'; medidas: Medidas }
  | { tipo: 'erro'; mensagem: string }

const escopo = self as unknown as {
  postMessage(r: DoLeitor, transferir?: Transferable[]): void
  onmessage: ((e: MessageEvent<ParaOLeitor>) => void) | null
}

const esperas = new Map<number, { ok(b: Uint8Array): void; falhou(e: Error): void }>()
let proximo = 1

const pedirBytes = (de: number, ate: number) =>
  new Promise<Uint8Array>((ok, falhou) => {
    const id = proximo++
    esperas.set(id, { ok, falhou })
    escopo.postMessage({ tipo: 'ler', id, de, ate })
  })

/** Lê só os pedaços do arquivo em que está o áudio, pedindo cada um a quem consegue abri-lo. */
async function ler(tamanho: number) {
  const source = new CustomSource({
    getSize: () => tamanho,
    read: pedirBytes,
    prefetchProfile: 'fileSystem',
  })
  const entrada = new Input({ source, formats: FORMATOS })
  try {
    const faixa = await entrada.getPrimaryAudioTrack()
    if (!faixa) throw new Error('O arquivo não tem faixa de som.')
    const duracao = await entrada.computeDuration()
    const sabe = await faixa.canDecode()
    const { numberOfChannels: canais, sampleRate: taxa } = faixa
    const codec = (await faixa.getCodecParameterString()) ?? String(faixa.codec)
    escopo.postMessage({ tipo: 'faixa', codec, canais, taxa, duracao, sabe })
    if (!sabe) throw new Error(`Não há decodificador para ${codec}.`)
    const medidas = await medirFaixa(faixa, duracao, (parte) =>
      escopo.postMessage({ tipo: 'andamento', parte }),
    )
    const { espectro, volumes } = medidas
    escopo.postMessage({ tipo: 'pronto', medidas }, [espectro.db.buffer, volumes.buffer])
  } finally {
    entrada.dispose()
  }
}

escopo.onmessage = ({ data: m }) => {
  if ('tamanho' in m) {
    ler(m.tamanho).catch((e: unknown) =>
      escopo.postMessage({ tipo: 'erro', mensagem: textoDoErro(e) }),
    )
    return
  }
  const espera = esperas.get(m.id)
  esperas.delete(m.id)
  if ('erro' in m) espera?.falhou(new Error(m.erro))
  else espera?.ok(m.bytes)
}
