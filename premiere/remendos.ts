/**
 * O que a busca usa e o navegador do CEP 12 (Chromium 99) ainda não tem. Vem antes de tudo no painel
 * e em cada Web Worker; `montar.ts` cuida dos Web Workers.
 */
const faltando = (dono: object, nome: string, value: unknown) => {
  if (!(nome in dono))
    Object.defineProperty(dono, nome, { value, writable: true, configurable: true })
}

function ordenada(this: ArrayLike<unknown>, comparar?: (a: unknown, b: unknown) => number) {
  return Array.from(this).sort(comparar)
}
faltando(Array.prototype, 'toSorted', ordenada)

if (typeof AbortSignal !== 'undefined') {
  faltando(AbortSignal.prototype, 'throwIfAborted', function (this: AbortSignal) {
    if (this.aborted) throw this.reason
  })
  faltando(AbortSignal, 'any', (sinais: AbortSignal[]) => {
    const juntos = new AbortController()
    const ouvintes = new AbortController()
    for (const s of sinais) {
      const cancelar = () => {
        ouvintes.abort()
        juntos.abort(s.reason)
      }
      if (s.aborted) {
        cancelar()
        break
      }
      s.addEventListener('abort', cancelar, { signal: ouvintes.signal })
    }
    return juntos.signal
  })
}

/** Milissegundos entre uma olhada e outra na fila do decodificador. */
const OLHADA = 4

// O AudioDecoder do Chromium 99 não avisa quando a fila anda, e a Mediabunny espera por esse aviso
// para mandar mais. Cada bloco que sai é um sinal; a olhada cobre o pacote que não gera bloco nenhum.
if (typeof AudioDecoder !== 'undefined' && !('addEventListener' in AudioDecoder.prototype)) {
  const Original: typeof AudioDecoder = AudioDecoder
  class ComAviso extends Original {
    readonly #avisos: EventTarget
    #olhando = false

    constructor({ output, error }: AudioDecoderInit) {
      const avisos = new EventTarget()
      super({
        error,
        output: (bloco) => {
          output(bloco)
          avisos.dispatchEvent(new Event('dequeue'))
        },
      })
      this.#avisos = avisos
    }
    override addEventListener(...args: unknown[]) {
      this.#avisos.addEventListener(...(args as Parameters<EventTarget['addEventListener']>))
    }
    override removeEventListener(...args: unknown[]) {
      this.#avisos.removeEventListener(...(args as Parameters<EventTarget['removeEventListener']>))
    }
    override decode(pacote: EncodedAudioChunk) {
      super.decode(pacote)
      if (this.#olhando) return
      this.#olhando = true
      this.#olhar(this.decodeQueueSize)
    }
    #olhar(antes: number) {
      setTimeout(() => {
        const agora = this.state === 'configured' ? this.decodeQueueSize : 0
        if (agora < antes || !agora) this.#avisos.dispatchEvent(new Event('dequeue'))
        if (agora) this.#olhar(agora)
        else this.#olhando = false
      }, OLHADA)
    }
  }
  Object.assign(globalThis, { AudioDecoder: ComAviso })
}
