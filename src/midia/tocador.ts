import type { Trecho } from '../busca/contrato.ts'
import { prende } from '../util/numeros.ts'

/** Toca, pausa, anda e toca só um pedaço. Quem herda sabe como o tempo passa de verdade. */
export abstract class Tocador {
  readonly duracao: number
  tempo = 0
  tocando = false
  mudo = false
  readonly #ouvintes = new Set<() => void>()
  #quadro = 0
  #ate: number | null = null

  constructor(duracao: number) {
    this.duracao = duracao
  }

  protected abstract comecar(): void
  protected abstract parar(): void
  protected abstract posicionar(t: number): void
  protected abstract tempoAgora(): number
  protected abstract aplicarMudo(): void

  readonly assinar = (ouvinte: () => void) => {
    this.#ouvintes.add(ouvinte)
    return () => void this.#ouvintes.delete(ouvinte)
  }

  tocar() {
    this.#ate = null
    if (this.tempo >= this.duracao - 0.05) this.ir(0)
    this.#andar()
  }

  pausar() {
    cancelAnimationFrame(this.#quadro)
    this.#ate = null
    if (!this.tocando) return
    this.tocando = false
    this.parar()
    this.#avisar()
  }

  alternar() {
    if (this.tocando) this.pausar()
    else this.tocar()
  }

  /** Leva para outro instante. Se um trecho estava tocando, deixa de valer o fim dele. */
  ir(t: number) {
    this.#ate = null
    this.tempo = prende(t, 0, this.duracao)
    this.posicionar(this.tempo)
    this.#avisar()
  }

  tocarDe(t: number) {
    this.ir(t)
    this.tocar()
  }

  tocarTrecho({ ini, fim }: Trecho) {
    this.pausar()
    this.ir(ini)
    this.#ate = fim
    this.#andar()
  }

  porMudo(mudo: boolean) {
    this.mudo = mudo
    this.aplicarMudo()
    this.#avisar()
  }

  #andar() {
    cancelAnimationFrame(this.#quadro)
    this.tocando = true
    this.comecar()
    this.#avisar()
    const passo = () => {
      if (!this.tocando) return
      const fim = this.#ate ?? this.duracao
      this.tempo = Math.min(fim, this.tempoAgora())
      if (this.tempo >= fim) {
        this.pausar()
        this.ir(fim)
        return
      }
      this.#avisar()
      this.#quadro = requestAnimationFrame(passo)
    }
    this.#quadro = requestAnimationFrame(passo)
  }

  #avisar() {
    for (const ouvinte of this.#ouvintes) ouvinte()
  }
}
