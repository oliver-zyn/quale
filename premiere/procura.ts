import type { Busca, Espectro, SomAchado } from '../src/busca/contrato.ts'
import { LIMITE_GB, LIMITE_MINUTOS } from '../src/midia/limites.ts'
import type { Adobe, Arquivo } from './adobe.ts'
import { ErroDoPainel } from './adobe.ts'
import type { DoLeitor, ParaOLeitor } from './leitor.ts'

export interface Andamento {
  fase: 'lendo' | 'comparando'
  /** De 0 a 1. */
  parte: number
}

/** O som do arquivo, lido aos poucos num Web Worker que pede os pedaços de que precisa. */
function lerSom(arquivo: Arquivo, sinal: AbortSignal, aoLer: (parte: number) => void) {
  const worker = new Worker(new URL('./leitor.ts', import.meta.url), { type: 'module' })
  const mandar = (m: ParaOLeitor, transferir: Transferable[] = []) =>
    worker.postMessage(m, transferir)
  const entregar = async (id: number, de: number, ate: number) => {
    const bytes = await arquivo.ler(de, ate).catch(() => null)
    mandar({ id, bytes }, bytes ? [bytes.buffer] : [])
  }
  return new Promise<Espectro>((ok, falhou) => {
    const cancelar = () => falhou(sinal.reason)
    if (sinal.aborted) return cancelar()
    sinal.addEventListener('abort', cancelar, { once: true })
    worker.onerror = (e) => falhou(new Error(e.message || 'O leitor de som não abriu.'))
    worker.onmessage = ({ data: m }: MessageEvent<DoLeitor>) => {
      if (m.tipo === 'ler') void entregar(m.id, m.de, m.ate)
      else if (m.tipo === 'andamento') aoLer(m.parte)
      else if (m.tipo === 'pronto') ok(m.espectro)
      else falhou(new ErroDoPainel(m.motivo))
    }
    mandar({ tamanho: arquivo.tamanho, limite: LIMITE_MINUTOS * 60 })
  }).finally(() => worker.terminate())
}

/**
 * Os sons do arquivo inteiro, mesmo que o clipe use só um pedaço: a busca mede o quanto cada som se
 * destaca do resto do vídeo, e um pedaço curto teria pouco resto. Ficam guardados, e por isso os outros
 * clipes do mesmo arquivo respondem na hora.
 */
export function criarProcura(adobe: Adobe, busca: Busca) {
  const prontos = new Map<string, SomAchado[]>()

  return async (caminho: string, sinal: AbortSignal, aoAndar: (a: Andamento) => void) => {
    const arquivo = await adobe.abrirArquivo(caminho)
    try {
      sinal.throwIfAborted()
      const { versao, tamanho } = arquivo
      const qual = `${versao} ${caminho}`
      const guardados = prontos.get(qual)
      if (guardados) return guardados
      if (tamanho > LIMITE_GB * 1024 ** 3) throw new ErroDoPainel('tamanho')
      const espectro = await lerSom(arquivo, sinal, (parte) => aoAndar({ fase: 'lendo', parte }))
      let sons: SomAchado[] = []
      await busca.procurar(espectro, {
        sinal,
        aoAndar: (parte) => aoAndar({ fase: 'comparando', parte }),
        aoAchar: (achados) => {
          sons = achados
        },
      })
      prontos.set(qual, sons)
      return sons
    } finally {
      await arquivo.fechar()
    }
  }
}
