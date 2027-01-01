import { closeSync, openSync, readSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createContext, runInContext } from 'node:vm'
import type { Page } from '@playwright/test'

/** Segundos: onde o clipe está na linha do tempo e que parte do arquivo ele usa. */
export interface ClipeFalso {
  arquivo: string
  inicio: number
  fim: number
  entrada: number
  saida: number
  velocidade?: number
}

const TIQUES = 254_016_000_000
interface Tempo {
  seconds: number
  ticks: string
}
const tempo = (segundos: number): Tempo => {
  const tiques = Math.round(segundos * TIQUES)
  return { seconds: tiques / TIQUES, ticks: String(tiques) }
}

interface Dados {
  id: number
  segundo: number
  nome: string
  comentario: string
  cor: number
  tipo: string
  link: string
}

/** O que o ExtendScript não tem: usar por engano falha no teste, e não na casa da pessoa. */
const TIRAR = `
  delete globalThis.JSON
  delete globalThis.Map
  delete globalThis.Set
  delete globalThis.Promise
  for (const nome of Object.getOwnPropertyNames(Object))
    if (!['prototype', 'length', 'name'].includes(nome)) delete Object[nome]
  for (const nome of 'at every fill filter find findIndex flat flatMap forEach includes indexOf lastIndexOf map reduce some'.split(' '))
    delete Array.prototype[nome]
  delete Array.isArray
  for (const nome of 'endsWith includes padEnd padStart repeat startsWith trim'.split(' '))
    delete String.prototype[nome]
  delete Function.prototype.bind
`

/**
 * Um Premiere de mentira que roda o `premiere.jsx` de verdade: um projeto com uma sequência, clipes
 * selecionados, marcadores e a lista do Ctrl+Z, em que cada marcador criado ou apagado é um passo.
 */
export class PremiereFalso {
  marcadores: Dados[] = []
  selecao: ClipeFalso[]
  agulha = 0
  readonly #historico: Dados[][] = []
  readonly #contexto
  #proximo = 1

  constructor(...selecao: ClipeFalso[]) {
    this.selecao = selecao
    const $ = { version: '4.5.6', global: null as unknown }
    this.#contexto = createContext({
      $,
      app: this.#app(),
      Time: function (this: Tempo) {
        let segundos = 0
        Object.defineProperties(this, {
          seconds: { get: () => segundos, set: (s: number) => (segundos = s) },
          ticks: { get: () => tempo(segundos).ticks },
        })
      },
      File: function (this: object, caminho: string) {
        Object.assign(this, { fsName: caminho, exists: true })
      },
    })
    $.global = runInContext('globalThis', this.#contexto)
    runInContext(TIRAR, this.#contexto)
  }

  /** Como o `evalScript`: o resultado volta sempre como texto. */
  rodar(script: string): string {
    try {
      return String(runInContext(script, this.#contexto))
    } catch {
      return 'EvalScript error.'
    }
  }

  desfazer() {
    this.marcadores = this.#historico.pop() ?? this.marcadores
  }

  #mudar(novos: Dados[]) {
    this.#historico.push(this.marcadores)
    this.marcadores = novos
  }

  #marcador(id: number) {
    const ver = () => this.marcadores.find((m) => m.id === id)!
    const por = (muda: Partial<Dados>) => {
      this.marcadores = this.marcadores.map((m) => (m.id === id ? { ...m, ...muda } : m))
    }
    return {
      id,
      get name() {
        return ver().nome
      },
      set name(nome: string) {
        por({ nome })
      },
      get comments() {
        return ver().comentario
      },
      set comments(comentario: string) {
        por({ comentario })
      },
      get start() {
        return tempo(ver().segundo)
      },
      get type() {
        return ver().tipo
      },
      guid: String(id),
      getColorByIndex: () => ver().cor,
      setColorByIndex: (cor: number) => por({ cor }),
      setTypeAsWebLink: (link: string) => por({ tipo: 'WebLink', link }),
      getWebLinkURL: () => ver().link,
    }
  }

  #app() {
    const ordem = () => this.marcadores.toSorted((a, b) => a.segundo - b.segundo)
    const markers = {
      createMarker: (segundo: number) => {
        const id = this.#proximo++
        const novo = { id, segundo, nome: '', comentario: '', cor: 0, tipo: 'Comment', link: '' }
        this.#mudar([...this.marcadores, novo])
        return this.#marcador(id)
      },
      deleteMarker: ({ id }: { id: number }) =>
        this.#mudar(this.marcadores.filter((m) => m.id !== id)),
      getFirstMarker: () => {
        const [primeiro] = ordem()
        return primeiro && this.#marcador(primeiro.id)
      },
      getNextMarker: ({ id }: { id: number }) => {
        const todos = ordem()
        const seguinte = todos[todos.findIndex((m) => m.id === id) + 1]
        return seguinte && this.#marcador(seguinte.id)
      },
    }
    const clipe = (c: ClipeFalso) => ({
      mediaType: 'Video',
      start: tempo(c.inicio),
      end: tempo(c.fim),
      inPoint: tempo(c.entrada),
      outPoint: tempo(c.saida),
      duration: tempo(c.fim - c.inicio),
      getSpeed: () => c.velocidade ?? 1,
      isSpeedReversed: () => 0,
      projectItem: {
        getMediaPath: () => resolve(c.arquivo),
        isOffline: () => false,
        isSequence: () => false,
        isMulticamClip: () => false,
        isMergedClip: () => false,
      },
    })
    const activeSequence = {
      markers,
      zeroPoint: '0',
      getSelection: () => this.selecao.map(clipe),
      setPlayerPosition: (tiques: string) => {
        this.agulha = Number(tiques) / TIQUES
        return true
      },
      getPlayerPosition: () => tempo(this.agulha),
      exportAsMediaDirect: () => true,
    }
    return { version: '26.0.0', build: '1', path: 'C:/Premiere/', project: { activeSequence } }
  }
}

declare global {
  interface Window {
    abertos: unknown[]
    rodarNoPremiere(script: string): Promise<string>
    tamanhoNoDisco(caminho: string): Promise<number>
    lerDoDisco(caminho: string, de: number, tamanho: number): Promise<string>
  }
}

/** Abre o painel pronto, do disco, com o que o CEP dá a ele: o Premiere, o Node e o navegador. */
export async function abrirPainel(page: Page, pasta: string, premiere: PremiereFalso) {
  const abertos = new Map<string, number>()
  await page.exposeFunction('rodarNoPremiere', (script: string) => premiere.rodar(script))
  await page.exposeFunction('tamanhoNoDisco', (caminho: string) => statSync(caminho).size)
  await page.exposeFunction('lerDoDisco', (caminho: string, de: number, tamanho: number) => {
    let fd = abertos.get(caminho)
    if (fd === undefined) abertos.set(caminho, (fd = openSync(caminho, 'r')))
    const bytes = Buffer.alloc(tamanho)
    return bytes.subarray(0, readSync(fd, bytes, 0, tamanho, de)).toString('base64')
  })
  page.on('close', () => abertos.forEach((fd) => closeSync(fd)))
  await page.addInitScript(imitarCep)
  await page.goto(pathToFileURL(resolve(pasta, 'painel.html')).href)
}

/** Roda no navegador: não pode usar nada de fora dela. */
function imitarCep() {
  type Retorno = (e: Error | null, valor?: unknown) => void
  const responder = (promessa: Promise<unknown>, ok: Retorno) =>
    void promessa.then(
      (valor) => ok(null, valor),
      (e: Error) => ok(e),
    )
  const caminhos: string[] = []
  const modulos: Record<string, unknown> = {
    fs: {
      open: (caminho: string, _: string, ok: Retorno) =>
        responder(
          window.tamanhoNoDisco(caminho).then(() => caminhos.push(caminho) - 1),
          ok,
        ),
      fstat: (fd: number, ok: Retorno) =>
        responder(
          window.tamanhoNoDisco(caminhos[fd]!).then((size) => ({ size })),
          ok,
        ),
      read: (fd: number, para: Uint8Array, em: number, n: number, onde: number, ok: Retorno) =>
        responder(
          window.lerDoDisco(caminhos[fd]!, onde, n).then((b64) => {
            const bytes = Uint8Array.from(atob(b64), (l) => l.charCodeAt(0))
            para.set(bytes, em)
            return bytes.length
          }),
          ok,
        ),
      close: (_: number, ok: Retorno) => ok(null),
      readFileSync: (caminho: string) => {
        const guardado = localStorage.getItem(caminho)
        if (guardado === null) throw new Error('Não existe.')
        return guardado
      },
      writeFileSync: (caminho: string, dados: string) => localStorage.setItem(caminho, dados),
      statSync: () => ({ size: 5000 }),
      unlinkSync: () => {},
    },
    os: { tmpdir: () => 'C:\\Temp' },
    process: { versions: { node: '17.7.1' } },
  }
  const exigir = (nome: string) => modulos[nome]
  window.abertos = []
  Object.assign(window, {
    __adobe_cep__: {
      evalScript: (script: string, ok: (r: string) => void) =>
        void window.rodarNoPremiere(script).then(ok),
      getCurrentApiVersion: () => '{"major":12}',
    },
    cep: { util: { openURLInDefaultBrowser: (endereco: string) => window.abertos.push(endereco) } },
    cep_node: { require: exigir },
    // Com o Node ligado, a página ganha os globais dele, e uma biblioteca pode achar que está no Node.
    require: exigir,
    process: modulos.process,
    module: { exports: {} },
    exports: {},
    global: window,
  })
}
