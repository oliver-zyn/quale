const ENDERECOS = import.meta.glob<string>('./sons/*.mp3', {
  eager: true,
  query: '?url',
  import: 'default',
})

/** Depois disto, em milissegundos, conta como falha. */
const ESPERA = 20_000
/** Segundos para o som sumir quando outro toma o lugar: cortado de uma vez, ele estala. */
const SUMIR = 0.03

/** Rejeita assim que `sinal` cancelar, mesmo que a promessa não saiba parar. */
const ateCancelar = <T>(promessa: Promise<T>, sinal: AbortSignal) =>
  Promise.race([
    promessa,
    new Promise<never>((_, falhou) => {
      sinal.addEventListener('abort', () => falhou(sinal.reason), { once: true })
    }),
  ])

/** Toca as gravações da abertura. Cada uma só é baixada quando pedem para tocá-la. */
export class Toque {
  #ctx: AudioContext | null = null
  readonly #lidas = new Map<string, AudioBuffer>()

  /**
   * Termina junto com o som. `sinal` para o que estiver em curso. Precisa ser chamado dentro do clique:
   * depois de uma espera, o navegador já não deixa o áudio começar.
   */
  async tocar(arquivo: string, sinal: AbortSignal, aoComecar: () => void): Promise<void> {
    const ctx = (this.#ctx ??= new AudioContext())
    const limite = AbortSignal.any([sinal, AbortSignal.timeout(ESPERA)])
    const [gravacao] = await ateCancelar(
      Promise.all([this.#lidas.get(arquivo) ?? this.#baixar(ctx, arquivo, limite), ctx.resume()]),
      limite,
    )
    sinal.throwIfAborted()
    const fonte = ctx.createBufferSource()
    const volume = ctx.createGain()
    fonte.buffer = gravacao
    fonte.connect(volume).connect(ctx.destination)
    await new Promise<void>((acabou) => {
      const parar = () => {
        volume.gain.setTargetAtTime(0, ctx.currentTime, SUMIR / 5)
        fonte.stop(ctx.currentTime + SUMIR)
      }
      sinal.addEventListener('abort', parar, { once: true })
      fonte.onended = () => {
        sinal.removeEventListener('abort', parar)
        acabou()
      }
      fonte.start()
      aoComecar()
    })
  }

  async #baixar(ctx: AudioContext, arquivo: string, sinal: AbortSignal) {
    const r = await fetch(ENDERECOS[`./sons/${arquivo}.mp3`]!, { signal: sinal })
    if (!r.ok) throw new Error(`${r.url} respondeu ${r.status}.`)
    const gravacao = await ctx.decodeAudioData(await r.arrayBuffer())
    this.#lidas.set(arquivo, gravacao)
    return gravacao
  }

  fechar() {
    const ctx = this.#ctx
    this.#ctx = null
    this.#lidas.clear()
    // Dá tempo de o som que tocava sumir.
    if (ctx) setTimeout(() => void ctx.close(), SUMIR * 1000 * 2)
  }
}
