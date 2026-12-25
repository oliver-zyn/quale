import { expect, test, vi } from 'vitest'
import { abrirLista } from '../../src/lista/arquivo.ts'
import { CHAVE, Guarda } from '../../src/lista/guarda.ts'
import type { SomSalvo } from '../../src/lista/sons.ts'
import {
  escreverLista,
  juntar,
  lerLista,
  linkSeguro,
  TAMANHO_MAXIMO,
} from '../../src/lista/sons.ts'

const MINI = 'data:image/jpeg;base64,/9j/4AAQSkZJRg=='
const som = (n: number, resto: Partial<SomSalvo> = {}): SomSalvo => ({
  nome: `Som ${n}`,
  pagina: `https://exemplo.com/som-${n}/`,
  video: 'corte.mp4',
  miniatura: MINI,
  ...resto,
})
const arquivo = (sons: unknown, resto = {}) =>
  JSON.stringify({ formato: 'lista-de-sons', versao: 1, sons, ...resto })

test('o que foi escrito volta igual, com miniaturas', () => {
  const sons = [som(1), som(2, { miniatura: null })]
  expect(lerLista(escreverLista(sons))).toEqual({ ok: true, sons })
})

test('juntar não repete nem apaga, e quem já estava fica como estava', () => {
  const minha = [som(1, { nome: 'Meu nome' }), som(2)]
  const juntas = juntar(minha, [som(1, { nome: 'Outro' }), som(3), som(3)])
  expect(juntas.map((s) => s.nome)).toEqual(['Meu nome', 'Som 2', 'Som 3'])
})

test('som repetido dentro do arquivo entra uma vez', () => {
  expect(lerLista(arquivo([som(1), som(1)]))).toEqual({ ok: true, sons: [som(1)] })
})

test.each([
  ['texto qualquer', 'nada de json'],
  ['cortado no meio', arquivo([som(1)]).slice(0, -20)],
  ['nulo', 'null'],
  ['de outro programa', '{"sons":[]}'],
  ['sem a lista', arquivo(undefined)],
  ['item que não é som', arquivo([som(1), 5])],
  ['nome vazio', arquivo([som(1, { nome: ' ' })])],
  ['nome enorme', arquivo([som(1, { nome: 'a'.repeat(301) })])],
  ['link javascript:', arquivo([som(1), som(2, { pagina: 'javascript:alert(1)' })])],
  ['link http', arquivo([som(1, { pagina: 'http://exemplo.com/' })])],
  ['miniatura de fora', arquivo([som(1, { miniatura: 'https://exemplo.com/a.jpg' })])],
  ['miniatura SVG', arquivo([som(1, { miniatura: 'data:image/svg+xml;base64,PHN2Zz4=' })])],
  ['miniatura enorme', arquivo([som(1, { miniatura: MINI + 'A'.repeat(60_000) })])],
])('recusa arquivo inteiro: %s', (_nome, json) => {
  expect(lerLista(json)).toEqual({ ok: false, motivo: 'estragado' })
})

test('recusa versão desconhecida e arquivo grande demais', async () => {
  expect(lerLista(arquivo([], { versao: 2 }))).toEqual({ ok: false, motivo: 'versao' })
  const demais = Array.from({ length: 5001 }, (_, i) => som(i, { miniatura: null }))
  expect(lerLista(arquivo(demais))).toEqual({ ok: false, motivo: 'grande' })
  const grande = new File(['a'.repeat(TAMANHO_MAXIMO + 1)], 'lista.json')
  const ler = vi.spyOn(grande, 'text')
  expect(await abrirLista(grande)).toEqual({ ok: false, motivo: 'grande' })
  expect(ler).not.toHaveBeenCalled()
})

test('campos desconhecidos do arquivo não entram na lista', () => {
  expect(lerLista(arquivo([{ ...som(1), extra: '<img>' }]))).toEqual({ ok: true, sons: [som(1)] })
})

test('só passa link https, sem usuário e senha', () => {
  expect(linkSeguro('https://exemplo.com/a b')).toBe('https://exemplo.com/a%20b')
  for (const ruim of [
    'JavaScript:alert(1)',
    'data:text/html,x',
    '//exemplo.com',
    'https://a:b@c.d',
    3,
  ])
    expect(linkSeguro(ruim)).toBeNull()
})

class Local {
  dados = new Map<string, string>()
  cheio = false
  getItem = (k: string) => this.dados.get(k) ?? null
  setItem = (k: string, v: string) => {
    if (this.cheio) throw new DOMException('cheio', 'QuotaExceededError')
    this.dados.set(k, v)
  }
}

test('guardar, tirar e devolver ao mesmo lugar', () => {
  const local = new Local()
  const guarda = new Guarda(local)
  for (const n of [1, 2, 3]) expect(guarda.salvar(som(n))).toBe('guardou')
  expect(guarda.sons().map((s) => s.nome)).toEqual(['Som 3', 'Som 2', 'Som 1'])
  guarda.tirar(som(2).pagina)
  guarda.devolver(som(2), 1)
  guarda.devolver(som(2), 1)
  expect(new Guarda(local).sons().map((s) => s.nome)).toEqual(['Som 3', 'Som 2', 'Som 1'])
})

test('duas abas: salvar em uma não apaga o que a outra salvou', () => {
  const local = new Local()
  const [a, b] = [new Guarda(local), new Guarda(local)]
  a.salvar(som(1))
  b.salvar(som(2))
  expect(new Guarda(local).sons()).toHaveLength(2)
  a.reler()
  expect(a.sons()).toHaveLength(2)
})

test('se o navegador recusa guardar, avisa e a lista segue valendo na página', () => {
  const local = new Local()
  const guarda = new Guarda(local)
  guarda.salvar(som(1))
  local.cheio = true
  expect(guarda.salvar(som(2))).toBe('so-na-pagina')
  expect(guarda.salvar(som(3))).toBe('so-na-pagina')
  expect(guarda.sons()).toHaveLength(3)
  local.cheio = false
  expect(guarda.salvar(som(4))).toBe('guardou')
  expect(new Guarda(local).sons()).toHaveLength(4)
  expect(new Guarda(null).salvar(som(1))).toBe('so-na-pagina')
})

test('lista aberta que não cabe não muda nada', () => {
  const local = new Local()
  const guarda = new Guarda(local)
  guarda.salvar(som(1))
  local.cheio = true
  expect(guarda.juntar([som(2)])).toBe('sem-espaco')
  expect(guarda.sons()).toEqual([som(1)])
})

test('tudo o que é aceito volta depois de recarregar', () => {
  const local = new Local()
  const guarda = new Guarda(local)
  guarda.salvar(som(1))
  // Cada "é" ocupa 6 caracteres no endereço normalizado.
  const longo = lerLista(arquivo([som(2, { pagina: `https://a.b/${'é'.repeat(700)}` })]))
  expect(longo.ok).toBe(false)
  expect(new Guarda(local).sons()).toEqual(guarda.sons())

  const cheia = lerLista(
    arquivo(Array.from({ length: 5000 }, (_, i) => som(i + 2, { miniatura: null }))),
  )
  expect(cheia.ok).toBe(true)
  if (cheia.ok) expect(guarda.juntar(cheia.sons)).toBe('cheia')
  expect(new Guarda(local).sons()).toEqual(guarda.sons())
  expect(guarda.sons()).toEqual([som(1)])

  if (cheia.ok) guarda.juntar(cheia.sons.slice(1))
  expect(guarda.salvar(som(9999))).toBe('cheia')
  expect(new Guarda(local).sons()).toHaveLength(5000)
})

test('o que estava guardado e não dá para ler vai para o lado, e não para o lixo', () => {
  const local = new Local()
  local.dados.set(CHAVE, arquivo([som(1)], { versao: 9 }))
  const guarda = new Guarda(local)
  expect(guarda.sons()).toEqual([])
  expect(guarda.salvar(som(2))).toBe('guardou')
  expect(local.dados.get(`${CHAVE}-ilegivel`)).toContain('"versao":9')
})
