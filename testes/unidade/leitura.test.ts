import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { PedidoDeLeitura, RespostaDaLeitura } from '../../src/midia/leitor.ts'

const MB = 1024 * 1024
const MEDIDAS = { espectro: { quadros: 0, db: new Int16Array() }, volumes: new Float32Array() }

/** O que o Web Worker responde quando recebe um arquivo. */
let resposta: RespostaDaLeitura
class WorkerFalso {
  onmessage: ((e: { data: RespostaDaLeitura }) => void) | null = null
  postMessage(p: PedidoDeLeitura) {
    const data = 'arquivo' in p ? resposta : ({ tipo: 'pronto', ...MEDIDAS } as const)
    setTimeout(() => this.onmessage?.({ data }))
  }
  terminate() {}
}
const decodeAudioData = vi.fn(async () => ({
  numberOfChannels: 1,
  length: 1,
  getChannelData: () => new Float32Array(1),
}))

beforeEach(() => {
  vi.resetModules()
  decodeAudioData.mockClear()
  vi.stubGlobal('Worker', WorkerFalso)
  vi.stubGlobal(
    'OfflineAudioContext',
    class {
      decodeAudioData = decodeAudioData
    },
  )
})
afterEach(() => vi.unstubAllGlobals())

const ler = async (mb: number, minutos: number, sabe: boolean) => {
  resposta = { tipo: 'nao-leu', sabe, comeco: 0 }
  const { lerAudio } = await import('../../src/midia/leitura.ts')
  const arquivo = { size: mb * MB, arrayBuffer: async () => new ArrayBuffer(1) } as File
  return lerAudio(arquivo, minutos * 60, new AbortController().signal, () => {}).then(
    () => 'leu',
    (e: { motivo: string }) => e.motivo,
  )
}

test.each([
  ['até 500 MB e 5 minutos, lê de uma vez', 500, 5, false, 'leu'],
  ['curto, mas acima de 500 MB', 501, 1, false, 'so-curto'],
  ['leve, mas acima de 5 minutos', 10, 5.1, false, 'so-curto'],
  [
    'o navegador sabe ler, mas o áudio do arquivo longo está estragado',
    10,
    6,
    true,
    'audio-ilegivel',
  ],
  ['o navegador sabe ler, mas parou no meio de um arquivo curto', 10, 1, true, 'leu'],
])('sem ler aos poucos: %s', async (_, mb, minutos, sabe, saiu) => {
  expect(await ler(mb, minutos, sabe)).toBe(saiu)
  expect(decodeAudioData).toHaveBeenCalledTimes(saiu === 'leu' ? 1 : 0)
})
