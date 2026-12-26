import type { Andamento, Cancelamento, Pedido, Resposta, Servico, Servicos } from './mensagens.ts'

interface Espera {
  ok: (resultado: never) => void
  falhou: (e: unknown) => void
  aoAndar?: ((a: Andamento) => void) | undefined
}

interface Opcoes {
  sinal?: AbortSignal
  aoAndar?: (a: Andamento) => void
  transferir?: Transferable[]
}

/** Um Web Worker da busca, com promessas no lugar das mensagens. */
export class Ajudante {
  readonly #worker = new Worker(new URL('./trabalhador.ts', import.meta.url), { type: 'module' })
  readonly #esperas = new Map<number, Espera>()
  #proximo = 1
  /** Por que ele não responde mais. Sem isto, um pedido feito depois esperaria para sempre. */
  #fim: Error | undefined

  /** `aoQuebrar` é chamado se o Web Worker não abrir ou parar com um erro que ninguém tratou. */
  constructor(aoQuebrar: () => void) {
    this.#worker.onmessage = ({ data: r }: MessageEvent<Resposta>) => {
      const espera = this.#esperas.get(r.id)
      if (!espera) return
      if (r.tipo === 'andamento') return espera.aoAndar?.(r.andamento)
      this.#esperas.delete(r.id)
      if (r.tipo === 'pronto') espera.ok(r.resultado as never)
      else espera.falhou(new Error(r.mensagem))
    }
    this.#worker.onerror = (e) => {
      this.fechar(new Error(e.message || 'A busca não abriu.'))
      aoQuebrar()
    }
  }

  /** Cancelado, rejeita na hora com o motivo do sinal, como o `fetch`. */
  pedir<S extends Servico>(
    servico: S,
    pede: Servicos[S]['pede'],
    { sinal, aoAndar, transferir }: Opcoes = {},
  ): Promise<Servicos[S]['responde']> {
    return new Promise((ok, falhou) => {
      if (this.#fim) return falhou(this.#fim)
      if (sinal?.aborted) return falhou(sinal.reason)
      const id = this.#proximo++
      const cancelar = () => {
        this.#esperas.delete(id)
        this.#enviar({ servico: 'cancelar', id })
        falhou(sinal!.reason)
      }
      const soltar = () => sinal?.removeEventListener('abort', cancelar)
      this.#esperas.set(id, {
        ok: (r) => (soltar(), ok(r)),
        falhou: (e) => (soltar(), falhou(e)),
        aoAndar,
      })
      sinal?.addEventListener('abort', cancelar, { once: true })
      this.#enviar({ servico, id, ...pede } as unknown as Pedido, transferir)
    })
  }

  fechar(motivo: Error) {
    this.#fim ??= motivo
    this.#worker.terminate()
    for (const espera of this.#esperas.values()) espera.falhou(this.#fim)
    this.#esperas.clear()
  }

  #enviar(p: Pedido | Cancelamento, transferir: Transferable[] = []) {
    this.#worker.postMessage(p, transferir)
  }
}
