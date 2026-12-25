// Os sons do exemplo, gerados na hora. Nenhum vem do catálogo.
export type TipoDeSom =
  | 'cano'
  | 'boom'
  | 'grilo'
  | 'vento'
  | 'bonk'
  | 'boing'
  | 'grito'
  | 'plim'
  | 'rufo'
  | 'tss'
  | 'palmas'

const VOLUME = 0.3

export class SomGerado {
  #ctx: AudioContext | null = null
  #volume: GainNode | null = null
  #mudo = false

  /** Só depois de um clique: antes disso o navegador não deixa o áudio começar. */
  ligar() {
    this.#ctx ??= new AudioContext()
    this.calar()
    this.#volume = this.#ctx.createGain()
    this.#volume.connect(this.#ctx.destination)
    void this.#ctx.resume()
    this.porMudo(this.#mudo)
  }

  porMudo(mudo: boolean) {
    this.#mudo = mudo
    if (this.#volume) this.#volume.gain.value = mudo ? 0 : VOLUME
  }

  /** Corta também o que já estava marcado para tocar. */
  calar() {
    this.#volume?.disconnect()
    this.#volume = null
  }

  fechar() {
    void this.#ctx?.close()
    this.#ctx = null
    this.#volume = null
  }

  tom(f1: number, f2: number, dur: number, tipo: OscillatorType = 'sine', g = 0.7, em = 0) {
    const c = this.#ctx,
      saida = this.#volume
    if (!c || !saida) return
    const t = c.currentTime + em,
      o = c.createOscillator(),
      v = c.createGain()
    o.type = tipo
    o.frequency.setValueAtTime(f1, t)
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur)
    v.gain.setValueAtTime(0, t)
    v.gain.linearRampToValueAtTime(g, t + 0.008)
    v.gain.exponentialRampToValueAtTime(0.001, t + dur)
    o.connect(v).connect(saida)
    o.start(t)
    o.stop(t + dur)
  }

  chiado(
    dur: number,
    f1: number,
    f2: number,
    q = 1,
    g = 0.8,
    em = 0,
    tipo: BiquadFilterType = 'bandpass',
  ) {
    const c = this.#ctx,
      saida = this.#volume
    if (!c || !saida) return
    const t = c.currentTime + em,
      b = c.createBuffer(1, c.sampleRate * dur, c.sampleRate),
      d = b.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    const s = c.createBufferSource(),
      f = c.createBiquadFilter(),
      v = c.createGain()
    s.buffer = b
    f.type = tipo
    f.Q.value = q
    f.frequency.setValueAtTime(f1, t)
    f.frequency.exponentialRampToValueAtTime(f2, t + dur)
    v.gain.setValueAtTime(0, t)
    v.gain.linearRampToValueAtTime(g, t + 0.01)
    v.gain.exponentialRampToValueAtTime(0.001, t + dur)
    s.connect(f).connect(v).connect(saida)
    s.start(t)
  }

  tocar(tipo: TipoDeSom) {
    this.#receitas[tipo]()
  }

  readonly #receitas: Record<TipoDeSom, () => void> = {
    plim: () => {
      this.tom(2093, 2093, 0.35, 'sine', 0.6)
      this.tom(2794, 2794, 0.5, 'sine', 0.5, 0.12)
    },
    cano: () => {
      for (const f of [784, 1361, 2093, 3140, 4520]) this.tom(f, f * 0.995, 1.3, 'triangle', 0.3)
      this.chiado(0.1, 3000, 1500, 0.6, 0.8)
      for (const f of [810, 2180]) this.tom(f, f, 0.5, 'triangle', 0.3, 0.42)
    },
    boom: () => {
      this.tom(120, 38, 1.4, 'sine', 1.4)
      this.chiado(0.25, 400, 80, 0.5, 1, 0, 'lowpass')
    },
    grilo: () => {
      for (let k = 0; k < 4; k++)
        for (let i = 0; i < 4; i++) this.tom(4300, 4350, 0.035, 'square', 0.1, k * 0.48 + i * 0.05)
    },
    vento: () => this.chiado(0.5, 260, 900, 2.5, 1.2),
    bonk: () => {
      this.tom(520, 190, 0.16, 'triangle', 1.2)
      this.chiado(0.05, 1800, 700, 1, 0.8)
    },
    boing: () => {
      for (let i = 0; i < 6; i++)
        this.tom(780 + i * 110, 1600 - i * 70, 0.12, 'triangle', 0.7 - i * 0.09, i * 0.11)
    },
    grito: () => {
      this.tom(430, 620, 0.5, 'sawtooth', 0.35)
      this.tom(620, 470, 0.9, 'sawtooth', 0.35, 0.45)
      this.tom(870, 1180, 1.2, 'sawtooth', 0.14)
    },
    rufo: () => {
      for (let i = 0; i < 48; i++) this.chiado(0.07, 520, 320, 1.6, 0.3 + i * 0.014, i * 0.06)
    },
    tss: () => {
      this.tom(320, 160, 0.15, 'triangle', 0.8)
      this.tom(240, 120, 0.18, 'triangle', 0.8, 0.16)
      this.chiado(0.7, 5200, 4200, 0.7, 0.33, 0.36)
    },
    palmas: () => {
      for (let i = 0; i < 60; i++)
        this.chiado(0.05, 900 + Math.random() * 900, 750, 1.6, 0.5, Math.random() * 2)
    },
  }
}
