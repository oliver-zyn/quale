import { CustomSource, Input } from 'mediabunny'
import { FORMATOS, medirFaixa } from '../src/midia/faixa.ts'
import type { Medidas } from '../src/midia/medidas.ts'
import type { Motivo } from './adobe.ts'

/** Um arquivo por Web Worker. Cancelar é encerrá-lo. */
export type ParaOLeitor =
  /** Bytes, e o máximo de segundos. */
  | { tamanho: number; limite: number }
  /** O pedaço pedido, ou `null` se não deu para ler. */
  | { id: number; bytes: Uint8Array<ArrayBuffer> | null }

export type DoLeitor =
  | { tipo: 'ler'; id: number; de: number; ate: number }
  /** De 0 a 1. */
  | { tipo: 'andamento'; parte: number }
  | ({ tipo: 'pronto' } & Medidas)
  | { tipo: 'recusa'; motivo: Motivo }

const escopo = self as unknown as {
  postMessage(r: DoLeitor, transferir?: Transferable[]): void
  onmessage: ((e: MessageEvent<ParaOLeitor>) => void) | null
}

const esperas = new Map<number, { ok(b: Uint8Array): void; falhou(e: Error): void }>()
let proximo = 1
let discoFalhou = false

const pedirBytes = (de: number, ate: number) =>
  new Promise<Uint8Array>((ok, falhou) => {
    const id = proximo++
    esperas.set(id, { ok, falhou })
    escopo.postMessage({ tipo: 'ler', id, de, ate })
  })

async function ler(tamanho: number, limite: number): Promise<Medidas | Motivo> {
  const source = new CustomSource({
    getSize: () => tamanho,
    read: pedirBytes,
    prefetchProfile: 'fileSystem',
  })
  const entrada = new Input({ source, formats: FORMATOS })
  try {
    if (!(await entrada.canRead())) return 'formato'
    const faixa = await entrada.getPrimaryAudioTrack()
    if (!faixa) return 'sem-audio'
    const duracao = await entrada.computeDuration()
    if (duracao > limite) return 'duracao'
    if (!(await faixa.canDecode())) return 'audio-ilegivel'
    return await medirFaixa(faixa, duracao, (parte) =>
      escopo.postMessage({ tipo: 'andamento', parte }),
    )
  } catch {
    return 'audio-ilegivel'
  } finally {
    entrada.dispose()
  }
}

escopo.onmessage = async ({ data: m }) => {
  if ('tamanho' in m) {
    const r = await ler(m.tamanho, m.limite)
    if (discoFalhou) escopo.postMessage({ tipo: 'recusa', motivo: 'ilegivel' })
    else if (typeof r === 'string') escopo.postMessage({ tipo: 'recusa', motivo: r })
    else escopo.postMessage({ tipo: 'pronto', ...r }, [r.espectro.db.buffer, r.volumes.buffer])
    return
  }
  const espera = esperas.get(m.id)
  esperas.delete(m.id)
  if (m.bytes) return espera?.ok(m.bytes)
  discoFalhou = true
  espera?.falhou(new Error('O arquivo não pôde ser lido.'))
}
