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
  /** Como no Premiere: o segundo do arquivo dividido pela velocidade. */
  entrada: number
  saida: number
  velocidade?: number
  invertido?: boolean
  /** O que o Premiere diz do item do projeto. O padrão é um arquivo comum. */
  tipo?: 'sumido' | 'sequencia' | 'multicamera' | 'mesclado' | 'titulo'
  /** O padrão é os dois, que o Premiere seleciona juntos. */
  partes?: ('Video' | 'Audio')[]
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

export interface MarcadorFalso {
  id: number
  segundo: number
  nome: string
  comentario: string
  cor: number
  link?: string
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
 * Um Premiere de mentira que roda o `premiere.jsx` de verdade: um projeto com uma sequência, clipes na
 * linha do tempo e marcadores. Como no de verdade (26.0.0), criar e apagar marcadores não entra no
 * histórico do Ctrl+Z, mudar a cor entra, e o marcador de link já é laranja.
 */
export class PremiereFalso {
  /** Troque por `null` para um Premiere sem sequência aberta. */
  sequencia: string | null = 'sequencia-1'
  marcadores: MarcadorFalso[] = []
  /** Os clipes da linha do tempo. */
  clipes: ClipeFalso[]
  selecao: ClipeFalso[]
  agulha = 0
  /** O que o Ctrl+Z desfaria antes da última edição da pessoa. */
  historico: string[] = []
  /** Falso para um Premiere que não dá o `nodeId` dos itens. */
  comId = true
  /** Quantos dos próximos pedidos falham. */
  falhas = 0
  /** Pedaços de arquivo que o painel leu. */
  leituras = 0
  /** Quantos marcadores ainda aceita criar. */
  aceita = Infinity
  readonly #contexto
  #proximo = 1

  constructor(...selecao: ClipeFalso[]) {
    this.clipes = selecao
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
    if (this.falhas-- > 0) return 'EvalScript error.'
    try {
      const valor: unknown = runInContext(script, this.#contexto)
      // O que o de verdade responde a um programa inteiro não está escrito: ninguém pode contar com isso.
      return script.includes('\n') ? '' : String(valor)
    } catch {
      return 'EvalScript error.'
    }
  }

  /** Um marcador que a pessoa pôs. */
  marcar(segundo: number, nome: string, comentario = '') {
    this.marcadores.push({ id: this.#proximo++, segundo, nome, comentario, cor: 0 })
  }

  #marcador(id: number) {
    const ver = () => this.marcadores.find((m) => m.id === id)!
    return {
      id,
      get name() {
        return ver().nome
      },
      set name(nome: string) {
        ver().nome = nome
      },
      get comments() {
        return ver().comentario
      },
      set comments(comentario: string) {
        ver().comentario = comentario
      },
      get start() {
        return tempo(ver().segundo)
      },
      setColorByIndex: (cor: number) => {
        ver().cor = cor
        this.historico.push('cor')
      },
      setTypeAsWebLink: (link: string) => Object.assign(ver(), { link, cor: 3 }),
    }
  }

  /** A imagem e o som de um clipe são itens separados. */
  #itens(clipes: ClipeFalso[], parte: 'Video' | 'Audio') {
    return clipes
      .filter((c) => (c.partes ?? ['Video', 'Audio']).includes(parte))
      .map((c) => ({
        nodeId: this.comId ? `${parte}-${this.clipes.indexOf(c)}` : undefined,
        mediaType: parte,
        start: tempo(c.inicio),
        end: tempo(c.fim),
        inPoint: tempo(c.entrada),
        outPoint: tempo(c.saida),
        getSpeed: () => c.velocidade ?? 1,
        isSpeedReversed: () => (c.invertido ? 1 : 0),
        projectItem:
          c.tipo === 'titulo'
            ? null
            : {
                getMediaPath: () => (c.tipo === 'sequencia' ? '' : resolve(c.arquivo)),
                isOffline: () => c.tipo === 'sumido',
                isSequence: () => c.tipo === 'sequencia',
                isMulticamClip: () => c.tipo === 'multicamera',
                isMergedClip: () => c.tipo === 'mesclado',
              },
      }))
  }

  /** As listas do ExtendScript não são as do JavaScript: têm índice e um total com outro nome. */
  #trilhas(parte: 'Video' | 'Audio') {
    const itens = this.#itens(this.clipes, parte)
    return { numTracks: 1, 0: { clips: { ...itens, numItems: itens.length } } }
  }

  #app() {
    const ordem = () => this.marcadores.toSorted((a, b) => a.segundo - b.segundo)
    const markers = {
      createMarker: (segundo: number) => {
        if (this.aceita-- <= 0) throw new Error('Não deu.')
        const id = this.#proximo++
        this.marcadores.push({ id, segundo, nome: '', comentario: '', cor: 0 })
        return this.#marcador(id)
      },
      deleteMarker: ({ id }: { id: number }) => {
        this.marcadores = this.marcadores.filter((m) => m.id !== id)
      },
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
    const activeSequence = () =>
      this.sequencia && {
        sequenceID: this.sequencia,
        markers,
        videoTracks: this.#trilhas('Video'),
        audioTracks: this.#trilhas('Audio'),
        getSelection: () => [
          ...this.#itens(this.selecao, 'Video'),
          ...this.#itens(this.selecao, 'Audio'),
        ],
        setPlayerPosition: (tiques: string) => {
          this.agulha = Number(tiques) / TIQUES
        },
      }
    return {
      project: {
        get activeSequence() {
          return activeSequence()
        },
      },
    }
  }
}

declare global {
  interface Window {
    /** Os endereços que o painel mandou para o navegador da pessoa. */
    abertos: string[]
    rodarNoPremiere(script: string): Promise<string>
    medirNoDisco(caminho: string): Promise<{ size: number; mtimeMs: number }>
    lerDoDisco(caminho: string, de: number, tamanho: number): Promise<string>
  }
}

/** Abre o painel pronto, do disco, com o que o CEP dá a ele: o Premiere, o Node e o navegador. */
export async function abrirPainel(
  page: Page,
  premiere: PremiereFalso,
  /** Para fingir um arquivo enorme. */
  tamanhoDe: (caminho: string) => number | undefined = () => undefined,
) {
  const abertos = new Map<string, number>()
  await page.exposeFunction('rodarNoPremiere', (script: string) => premiere.rodar(script))
  await page.exposeFunction('medirNoDisco', (caminho: string) => {
    const { size, mtimeMs } = statSync(caminho)
    return { size: tamanhoDe(caminho) ?? size, mtimeMs }
  })
  await page.exposeFunction('lerDoDisco', (caminho: string, de: number, tamanho: number) => {
    premiere.leituras++
    let fd = abertos.get(caminho)
    if (fd === undefined) abertos.set(caminho, (fd = openSync(caminho, 'r')))
    const bytes = Buffer.alloc(tamanho)
    return bytes.subarray(0, readSync(fd, bytes, 0, tamanho, de)).toString('base64')
  })
  page.on('close', () => abertos.forEach((fd) => closeSync(fd)))
  await page.addInitScript(imitarCep)
  await page.goto(pathToFileURL(resolve('dist-premiere/quale-premiere/painel/painel.html')).href)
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
          window.medirNoDisco(caminho).then(() => caminhos.push(caminho) - 1),
          ok,
        ),
      fstat: (fd: number, ok: Retorno) => responder(window.medirNoDisco(caminhos[fd]!), ok),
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
    },
  }
  const exigir = (nome: string) => modulos[nome]
  window.abertos = []
  Object.assign(window, {
    __adobe_cep__: {
      evalScript: (script: string, ok: (r: string) => void) =>
        void window.rodarNoPremiere(script).then(ok),
    },
    cep: { util: { openURLInDefaultBrowser: (endereco: string) => window.abertos.push(endereco) } },
    cep_node: { require: exigir },
    // Com o Node ligado, a página ganha os globais dele, e uma biblioteca pode achar que está no Node.
    require: exigir,
    process: { versions: { node: '17.7.1' } },
    module: { exports: {} },
    exports: {},
    global: window,
  })
}
