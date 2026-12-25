import type { Trecho } from '../busca/contrato.ts'
import type { Midia } from '../midia/midia.ts'
import { ALTURA as A_MINI, fazerMiniatura, LARGURA as L_MINI } from '../midia/miniatura.ts'
import { Tocador } from '../midia/tocador.ts'
import { ALTURA, desenharCena, LARGURA } from './desenho.ts'
import type { Evento, Roteiro } from './roteiro.ts'
import { SomGerado } from './som.ts'

class TocadorDoExemplo extends Tocador {
  readonly #eventos: Evento[]
  readonly #som = new SomGerado()
  #relogio = 0
  #anterior = 0

  constructor(duracao: number, eventos: Evento[]) {
    super(duracao)
    this.#eventos = eventos
  }

  protected comecar() {
    this.#som.ligar()
    this.#relogio = performance.now()
    // Um pouco antes, para tocar também o som que começa exatamente aqui.
    this.#anterior = this.tempo - 0.001
  }
  protected parar() {
    this.#som.calar()
  }
  protected posicionar(t: number) {
    this.#relogio = performance.now()
    this.#anterior = t - 0.001
  }
  protected tempoAgora() {
    const agora = performance.now()
    const t = this.tempo + (agora - this.#relogio) / 1000
    this.#relogio = agora
    for (const e of this.#eventos) if (e.t > this.#anterior && e.t <= t) this.#som.tocar(e.tipo)
    this.#anterior = t
    return t
  }
  protected aplicarMudo() {
    this.#som.porMudo(this.mudo)
  }
  fechar() {
    this.pausar()
    this.#som.fechar()
  }
}

/** Sempre o mesmo "acaso" para o mesmo número. */
const acaso = (i: number) => Math.abs((Math.sin(i * 12.9898) * 43758.5453) % 1)

/** Um chiado baixo, como de fala e música, e um pico em cada som. */
function onda(eventos: Evento[], { ini, fim }: Trecho, n: number) {
  return Float32Array.from({ length: n }, (_, i) => {
    const t = ini + (i / n) * (fim - ini)
    const r = acaso(i)
    let p = 0.1 + 0.16 * r * (0.6 + 0.4 * Math.sin(t * 2.1))
    for (const e of eventos)
      if (t >= e.t - 0.02 && t < e.t + e.dur)
        p = Math.max(p, (0.95 - 0.25 * r) * Math.exp((-2.2 * (t - e.t)) / e.dur))
    return p
  })
}

export function midiaDeExemplo({ arquivo, cenas, eventos }: Roteiro): Midia {
  let duracao = 0
  const comecos = cenas.map((c) => {
    const ini = duracao
    duracao += c.dur
    return { ...c, ini }
  })
  const tocador = new TocadorDoExemplo(duracao, eventos)
  const desenhar = (c: CanvasRenderingContext2D, l: number, a: number, t: number) => {
    const cena = comecos.findLast((x) => t >= x.ini) ?? comecos[0]!
    desenharCena(c, l, a, cena.nome, Math.min(t - cena.ini, cena.dur))
  }
  return {
    arquivo,
    proporcao: LARGURA / ALTURA,
    // A busca de exemplo segue o roteiro: não há áudio gravado para entregar.
    audio: { amostras: new Float32Array(), taxa: 1 },
    tocador,
    picos: (n, janela) => onda(eventos, janela, n),
    montar(lugar) {
      const canvas = document.createElement('canvas')
      lugar.append(canvas)
      const pintar = () => {
        const { clientWidth: l, clientHeight: a } = canvas
        const c = canvas.getContext('2d')
        if (!l || !a || !c) return
        const densidade = Math.min(2, devicePixelRatio)
        const largura = Math.round(l * densidade)
        const altura = Math.round(a * densidade)
        if (canvas.width !== largura || canvas.height !== altura) {
          canvas.width = largura
          canvas.height = altura
        }
        c.setTransform(densidade, 0, 0, densidade, 0, 0)
        desenhar(c, l, a, tocador.tempo)
      }
      const tamanho = new ResizeObserver(pintar)
      tamanho.observe(canvas)
      const parar = tocador.assinar(pintar)
      return () => {
        tocador.pausar()
        parar()
        tamanho.disconnect()
        canvas.remove()
      }
    },
    miniatura: async (t) => fazerMiniatura((c) => desenhar(c, L_MINI, A_MINI, t)),
    acompanhar: (t) => tocador.ir(t),
    fechar: () => tocador.fechar(),
  }
}
