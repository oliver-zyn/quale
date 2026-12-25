import { readFileSync } from 'node:fs'
import { beforeAll, expect, test } from 'vitest'
import { lerCatalogo } from '../../src/busca/catalogo.ts'
import { ROTEIRO } from '../../src/exemplo/roteiro.ts'
import type { Tom } from '../../src/tons/tons.ts'
import { lerTons, resumo, TONS } from '../../src/tons/tons.ts'

const ler = (arquivo: string) => new Uint8Array(readFileSync(arquivo)).buffer
let tons: Map<number, Tom>
beforeAll(() => {
  tons = lerTons(ler('src/tons/tons.bin'))
})
const tomDe = (pagina: string) => tons.get(resumo(pagina))

test('todo som do catálogo e do exemplo tem um tom, e nenhuma cor toma conta', async () => {
  const { sons } = await lerCatalogo(ler('src/busca/catalogo.qcat'))
  const doCatalogo = sons.map((s) => tomDe(s.pagina))
  expect(doCatalogo).not.toContain(undefined)
  expect(new Set(sons.map((s) => resumo(s.pagina))).size, 'resumos repetidos').toBe(sons.length)
  for (const tom of TONS) {
    const parte = doCatalogo.filter((t) => t === tom).length / sons.length
    expect(parte).toBeGreaterThan(0.15)
    expect(parte).toBeLessThan(0.25)
  }
  const doExemplo = [...ROTEIRO.eventos.map((e) => e.som), ...Object.values(ROTEIRO.parecidos).flat()]
  for (const som of doExemplo) if (som) expect(tomDe(som.pagina), som.nome).toBeDefined()
})

test('sons conhecidos ficam na ponta certa da escala', async () => {
  const { sons } = await lerCatalogo(ler('src/busca/catalogo.qcat'))
  const tomDoNome = (nome: string) => tomDe(sons.find((s) => s.nome === nome)!.pagina)
  const graves = ['Vine Boom (meme)', 'Heart Beat Speeds Up', 'Windows XP Error sound (download)']
  const agudos = ['Crickets Chirping', 'sonic ring', 'Glass breaking sound effect', 'Duck toy sound']
  expect(graves.map(tomDoNome)).toEqual([0, 0, 0])
  expect(agudos.map(tomDoNome)).toEqual([4, 4, 4, 4])
  expect(tomDoNome('FAAAH')).toBe(2)
})

test('página fora do catálogo não tem tom, e arquivo cortado é recusado', () => {
  expect(tomDe('https://exemplo.com/som')).toBeUndefined()
  expect(() => lerTons(ler('src/tons/tons.bin').slice(0, -1))).toThrow('incompleto')
})
