import { BlobSource, Input } from 'mediabunny'
import { FORMATOS, medirFaixa } from './faixa.ts'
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

function entregar(medidas: Medidas) {
  const { espectro, volumes } = medidas
  escopo.postMessage({ tipo: 'pronto', ...medidas }, [espectro.db.buffer, volumes.buffer])
}

async function lerArquivo(arquivo: File, duracao: number) {
  const entrada = new Input({ source: new BlobSource(arquivo), formats: FORMATOS })
  let comeco = 0
  let sabe = false
  try {
    const faixa = await entrada.getPrimaryAudioTrack()
    if (!faixa) return escopo.postMessage({ tipo: 'sem-audio' })
    comeco = Math.max(0, await faixa.getFirstTimestamp())
    sabe = await faixa.canDecode()
    if (sabe) {
      const medidas = await medirFaixa(faixa, duracao, (parte) =>
        escopo.postMessage({ tipo: 'andamento', parte }),
      )
      return entregar(medidas)
    }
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
