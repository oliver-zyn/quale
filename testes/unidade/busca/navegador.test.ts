import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import type { Achado } from '../../../src/busca/busca.ts'
import type { AoProcurar, Busca, Espectro } from '../../../src/busca/contrato.ts'
import type { Cancelamento, Pedido, Resposta } from '../../../src/busca/mensagens.ts'
import { criarBusca } from '../../../src/busca/navegador.ts'
import { criarEspectro } from '../../../src/busca/espectro.ts'
import { LUGARES, videoSintetico } from './sintetico.ts'

const ler = (nome: string) => new Uint8Array(readFileSync(new URL(nome, import.meta.url))).buffer
/** Espera pelo que tem de acontecer, por mais lenta que a máquina esteja. */
const ate = (conferir: () => void) => vi.waitFor(conferir, { timeout: 15_000, interval: 1 })
const medido = (): Espectro => {
  const e = criarEspectro(22_050)
  e.por(videoSintetico())
  return e.fim()
}

type Recebido = Pedido | Cancelamento

describe('a página', { timeout: 20_000 }, () => {
  /** Responde sozinho até abrir o vídeo; daí em diante, quem manda é o teste. */
  class WorkerFalso {
    static todos: WorkerFalso[] = []
    onmessage: ((e: { data: Resposta }) => void) | null = null
    onerror: ((e: { message: string }) => void) | null = null
    recebidos: Recebido[] = []
    fechado = false
    constructor() {
      WorkerFalso.todos.push(this)
    }
    postMessage(pedido: Recebido, transfer: Transferable[] = []) {
      // Como no navegador: o que é transferido some de quem mandou.
      const p = structuredClone(pedido, { transfer })
      this.recebidos.push(p)
      if (p.servico === 'preparar') void this.pronto(p.id, undefined)
      if (p.servico === 'abrir') {
        const bipes = WorkerFalso.todos.indexOf(this) % EQUIPE ? [] : [BIPE]
        void this.pronto(p.id, { bipes, espectro: p.espectro })
      }
    }
    terminate() {
      this.fechado = true
    }
    pronto(id: number, resultado: unknown) {
      return this.dizer({ tipo: 'pronto', id, resultado })
    }
    /** A promessa se cumpre com a mensagem já entregue. */
    dizer(r: Resposta) {
      return new Promise<void>((ok) =>
        setTimeout(() => {
          this.onmessage?.({ data: r })
          ok()
        }),
      )
    }
    /** O último pedido deste tipo. */
    id(servico: Recebido['servico']) {
      return this.recebidos.findLast((p) => p.servico === servico)?.id
    }
    andou(servico: Recebido['servico'], parte: number, achados: Achado[] = []) {
      return this.dizer({ tipo: 'andamento', id: this.id(servico)!, andamento: { parte, achados } })
    }
  }
  const achado = (nome: string, segundos: number, nota: number): Achado => ({
    id: nome,
    nome,
    pagina: `https://a.b/${nome}`,
    quadro: Math.round((segundos * 22_050) / 256),
    comeco: segundos,
    dura: 1,
    nota,
    acordo: 1,
  })
  const BIPE = { ...achado('Bipe', 30, Infinity), fim: 31 }

  let busca: Busca
  beforeEach(() => {
    WorkerFalso.todos = []
    vi.stubGlobal('Worker', WorkerFalso)
    vi.stubGlobal('navigator', { hardwareConcurrency: 4 })
    vi.stubGlobal('fetch', async () => new Response('x'))
    vi.spyOn(WebAssembly, 'compileStreaming').mockResolvedValue({} as WebAssembly.Module)
    busca = criarBusca()
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  const EQUIPE = 3
  const buscasPedidas = () =>
    WorkerFalso.todos.flatMap((w) => w.recebidos).filter((p) => p.servico === 'procurar').length

  /** Volta com a busca pedida a todos os Web Workers. */
  const comecar = async (som: Espectro = { quadros: 0, db: new Int16Array() }) => {
    const antes = buscasPedidas()
    const controle = new AbortController()
    const avisos = { aoAndar: vi.fn(), aoAchar: vi.fn<AoProcurar['aoAchar']>() }
    const fim = busca.procurar(som, { sinal: controle.signal, ...avisos })
    const resultado = fim.then(
      () => 'terminou',
      (e: Error) => e.message || e.name,
    )
    await ate(() => expect(buscasPedidas()).toBe(antes + EQUIPE))
    return { som, controle, resultado, ...avisos }
  }
  const nomes = (chamada: { nome: string }[] | undefined) => chamada?.map((s) => s.nome)

  test('mostra os bipes antes de tudo e junta o que cada Web Worker acha', async () => {
    const { resultado, aoAchar } = await comecar()
    expect(nomes(aoAchar.mock.lastCall![0])).toEqual(['Bipe'])
    const [a, b, c] = WorkerFalso.todos
    a!.andou('procurar', 1, [achado('Um', 3, 9)])
    b!.andou('procurar', 1, [achado('Outro', 3.1, 10)])
    for (const w of [a, b, c]) w!.pronto(w!.id('procurar')!, undefined)
    expect(await resultado).toBe('terminou')
    expect(nomes(aoAchar.mock.lastCall![0])).toEqual(['Bipe', 'Outro'])
  })

  test('se um responde com erro, os outros param e nenhum aviso chega depois', async () => {
    const { resultado, aoAndar } = await comecar()
    const [a, b, c] = WorkerFalso.todos
    b!.dizer({ tipo: 'erro', id: b!.id('procurar')!, mensagem: 'faltou memória' })
    expect(await resultado).toBe('faltou memória')
    const antes = aoAndar.mock.calls.length
    await a!.andou('procurar', 0.7)
    expect(aoAndar).toHaveBeenCalledTimes(antes)
    for (const w of [a, c]) expect(w!.id('cancelar')).toBe(w!.id('procurar'))
  })

  test('depois de uma falha, um trecho marcado abre o vídeo outra vez', async () => {
    const { som, resultado } = await comecar()
    const b = WorkerFalso.todos[1]!
    b.dizer({ tipo: 'erro', id: b.id('procurar')!, mensagem: 'faltou memória' })
    await resultado
    // Os outros foram cancelados e já soltaram o vídeo.
    const aberto = b.id('abrir')
    void busca.candidatos(som, { ini: 1, fim: 2 }, new AbortController().signal)
    await ate(() => expect(b.id('candidatos')).toBeDefined())
    expect(b.id('abrir')).not.toBe(aberto)
  })

  test('o espectro da página fica inteiro, para procurar de novo', async () => {
    const som = { quadros: 1, db: new Int16Array([7]) }
    await comecar(som)
    expect([...som.db]).toEqual([7])
    for (const w of WorkerFalso.todos) {
      const aberto = w.recebidos.find((p) => p.servico === 'abrir')
      expect(aberto?.servico === 'abrir' && aberto.espectro.quadros).toBe(1)
    }
  })

  test('cancelar avisa todos os Web Workers', async () => {
    const { controle, resultado } = await comecar()
    controle.abort()
    expect(await resultado).toBe('This operation was aborted')
    for (const w of WorkerFalso.todos) expect(w.id('cancelar')).toBe(w.id('procurar'))
  })

  test('se um cai, a busca falha na hora, e a seguinte abre outros', async () => {
    const { som, resultado } = await comecar()
    const antigos = [...WorkerFalso.todos]
    antigos[1]!.onerror!({ message: 'caiu' })
    expect(await resultado).toBe('caiu')
    await ate(() => expect(antigos.every((w) => w.fechado)).toBe(true))
    await comecar(som)
    expect(WorkerFalso.todos).toHaveLength(2 * EQUIPE)
    for (const w of WorkerFalso.todos.slice(EQUIPE)) expect(w.id('procurar')).toBeDefined()
  })

  test('os parecidos chegam em parte durante a busca, sem repetir página', async () => {
    const { som } = await comecar()
    const aoAchar = vi.fn()
    const trecho = { ini: 30, fim: 31 }
    const todos = busca.candidatos(som, trecho, new AbortController().signal, aoAchar)
    const [a, b, c] = WorkerFalso.todos
    await ate(() => {
      for (const w of [a, b, c]) expect(w!.id('candidatos')).toBeDefined()
    })
    await a!.andou('candidatos', 0, [achado('Um', 30, 3)])
    await b!.andou('candidatos', 0, [achado('Bipe', 30, 5)])
    expect(aoAchar).not.toHaveBeenCalled()
    c!.pronto(c!.id('candidatos')!, [achado('Dois', 30, 4)])
    await ate(() => expect(aoAchar).toHaveBeenCalledTimes(1))
    expect(nomes(aoAchar.mock.lastCall![0])).toEqual(['Bipe', 'Dois', 'Um'])
    a!.pronto(a!.id('candidatos')!, [achado('Três', 30, 6), achado('Um', 30, 3)])
    b!.pronto(b!.id('candidatos')!, [achado('Bipe', 30, 5)])
    expect(nomes(await todos)).toEqual(['Bipe', 'Três', 'Dois', 'Um'])
  })
})

describe('o Web Worker', { timeout: 20_000 }, () => {
  const respostas: Resposta[] = []
  // O Node não atende um setTimeout no meio da busca, então é uma resposta que puxa o pedido seguinte.
  let aoResponder: ((r: Resposta) => void) | undefined
  const escopo = {
    onmessage: null as ((e: { data: Recebido }) => void) | null,
    postMessage(r: Resposta) {
      respostas.push(r)
      aoResponder?.(r)
    },
  }
  /** Faz isto uma vez, quando a busca de número `id` chegar a um décimo. */
  const noMeio = (id: number, fazer: () => void) => {
    aoResponder = (r) => {
      if (r.id !== id || r.tipo !== 'andamento' || r.andamento.parte < 0.1) return
      aoResponder = undefined
      fazer()
    }
  }
  const pedir = (p: Recebido) => escopo.onmessage!({ data: p })
  const fim = (id: number) => respostas.find((r) => r.id === id && r.tipo !== 'andamento')
  const esperar = (id: number) => ate(() => expect(fim(id)).toBeDefined())
  const andamentos = (id: number) => respostas.filter((r) => r.id === id && r.tipo === 'andamento')

  beforeEach(async () => {
    respostas.length = 0
    vi.stubGlobal('self', escopo)
    vi.resetModules()
    await import('../../../src/busca/trabalhador.ts')
    const modulo = new WebAssembly.Module(ler('../../../src/busca/wasm/casar.wasm'))
    // O catálogo do site, para a busca durar o bastante para ser interrompida.
    const catalogo = ler('../../../src/busca/catalogo.qcat')
    pedir({ servico: 'preparar', id: 1, catalogo, modulo, parte: 0, partes: 1 })
    pedir({ servico: 'abrir', id: 2, video: 1, espectro: medido() })
    await esperar(2)
  })
  afterEach(() => vi.unstubAllGlobals())

  test('cancelada, a busca para no meio e deixa o lugar para a próxima', async () => {
    noMeio(3, () => {
      pedir({ servico: 'cancelar', id: 3 })
      pedir({ servico: 'abrir', id: 4, video: 2, espectro: medido() })
    })
    pedir({ servico: 'procurar', id: 3, video: 1 })
    await esperar(4)
    expect(fim(3)).toBeUndefined()
    const partes = andamentos(3).map((r) => (r.tipo === 'andamento' ? r.andamento.parte : 0))
    expect(Math.max(...partes)).toBeLessThan(1)
  })

  test('cancelar a busca solta o vídeo', async () => {
    noMeio(3, () => pedir({ servico: 'cancelar', id: 3 }))
    pedir({ servico: 'procurar', id: 3, video: 1 })
    pedir({ servico: 'candidatos', id: 4, video: 1, trecho: { ini: 1, fim: 2 } })
    await esperar(4)
    pedir({ servico: 'candidatos', id: 5, video: 1, trecho: { ini: 1, fim: 2 } })
    await esperar(5)
    expect(fim(5)).toMatchObject({ tipo: 'erro', mensagem: 'Este vídeo não está aberto.' })
  })

  test('no meio da busca, os parecidos já comparados vêm antes do fim dela', async () => {
    const [ini] = LUGARES[0]
    noMeio(3, () =>
      pedir({ servico: 'candidatos', id: 4, video: 1, trecho: { ini, fim: ini + 1 } }),
    )
    pedir({ servico: 'procurar', id: 3, video: 1 })
    await Promise.all([esperar(3), esperar(4)])
    const [primeiros] = andamentos(4)
    expect(primeiros).toMatchObject({ andamento: { achados: { length: 5 } } })
    const buscaSeguiu = respostas.slice(respostas.indexOf(primeiros!)).filter((r) => r.id === 3)
    expect(buscaSeguiu.length).toBeGreaterThan(1)
    expect(fim(4)).toMatchObject({ tipo: 'pronto', resultado: { length: 5 } })
    expect(andamentos(4)).toHaveLength(1)
  })
})
