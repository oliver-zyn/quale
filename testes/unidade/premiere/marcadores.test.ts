import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import {
  comentarioDe,
  foraDoLugar,
  novosMarcadores,
  type SomNaLinha,
  soOsNossos,
} from '../../../premiere/marcadores.ts'
import { lerCatalogo } from '../../../src/busca/catalogo.ts'

const som = (nome: string, segundo: number, certeza: 'certo' | 'talvez' = 'certo'): SomNaLinha => ({
  id: `${nome}-${segundo}`,
  nome,
  pagina: `https://exemplo.com/${nome.replaceAll(' ', '-')}`,
  instante: segundo,
  segundo,
  certeza,
})
const marcador = (s: SomNaLinha) => ({
  segundo: s.segundo,
  nome: s.nome,
  comentario: comentarioDe(s),
})

test('o marcador leva o nome, a página e se é talvez', () => {
  const [novo] = novosMarcadores([som('Buzina', 3, 'talvez')], [])
  expect(novo).toMatchObject({ segundo: 3, nome: 'Buzina', talvez: true })
  expect(novo!.comentario).toContain('https://exemplo.com/Buzina')
})

test('não repete o que já está no lugar', () => {
  const sons = [som('Buzina', 3), som('Buzina', 9), som('Sino', 3)]
  const quaseLa = { ...marcador(sons[0]!), segundo: 3.04 }
  expect(novosMarcadores(sons, [quaseLa]).map((m) => [m.nome, m.segundo])).toEqual([
    ['Buzina', 9],
    ['Sino', 3],
  ])
  const daPessoa = { segundo: 3, nome: 'Buzina', comentario: 'minha' }
  expect(novosMarcadores([sons[0]!], [daPessoa])).toHaveLength(1)
})

test('só é nosso o que ninguém mudou', () => {
  const nosso = marcador(som('Buzina alta', 3))
  const comOutraQuebra = { ...nosso, comentario: nosso.comentario.replace('\n', '\r\n') }
  expect(soOsNossos([nosso, comOutraQuebra])).toHaveLength(2)
  const daPessoa = [
    { ...nosso, nome: 'Trocar esta buzina' },
    { ...nosso, comentario: `${nosso.comentario} cortar antes` },
    { ...nosso, comentario: `ver ${nosso.comentario}` },
    { ...nosso, comentario: '' },
    { ...nosso, comentario: nosso.comentario.replace('https:', 'http:') },
    { ...nosso, comentario: 'https://exemplo.com/Buzina' },
  ]
  expect(soOsNossos(daPessoa)).toEqual([])
})

test('acha os que ficaram no lugar antigo do clipe', () => {
  const [antes, depois] = [som('Buzina', 3), som('Buzina', 5)]
  // Os de outros clipes, dos dois lados deste.
  const vizinhos = [som('Buzina', 1), som('Buzina', 50)]
  const existentes = [antes, depois, ...vizinhos].map(marcador)
  const paginas = new Set([antes.pagina])
  expect(foraDoLugar([depois], paginas, { inicio: 2, fim: 20 }, existentes)).toEqual([
    marcador(antes),
  ])
  // Sons de outro arquivo no mesmo lugar não contam.
  expect(foraDoLugar([], new Set(), { inicio: 2, fim: 20 }, existentes)).toEqual([])
})

test('reconhece o marcador de qualquer som do catálogo', async () => {
  const { sons } = await lerCatalogo(new Uint8Array(readFileSync('src/busca/catalogo.qcat')).buffer)
  const marcadores = sons.map((s) => ({ segundo: 1, nome: s.nome, comentario: comentarioDe(s) }))
  expect(marcadores.length).toBeGreaterThan(1000)
  expect(soOsNossos(marcadores)).toHaveLength(marcadores.length)
})
