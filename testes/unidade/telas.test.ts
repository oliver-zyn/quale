import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import type { SomAchado } from '../../src/busca/contrato.ts'
import { MESA_DE_EXEMPLO } from '../../src/exemplo/mesa.ts'
import { ROTEIRO } from '../../src/exemplo/roteiro.ts'
import { barras, donos, volumes } from '../../src/midia/onda.ts'
import type { SomNaTela } from '../../src/telas/sons.ts'
import {
  ajustarTrecho,
  atualizar,
  destrocar,
  doAchado,
  janelaDoTrecho,
  paraOuvir,
  somDaVez,
  vizinho,
} from '../../src/telas/sons.ts'
import { lerTons, resumo } from '../../src/tons/tons.ts'
import { textoDoPedido } from '../../src/util/pedido.ts'
import { simples, tempo, tempoCurto } from '../../src/util/texto.ts'

test('tempo em português', () => {
  expect([tempo(7.94), tempo(59.96), tempo(75.2), tempo(-1)]).toEqual([
    '0:07,9',
    '1:00,0',
    '1:15,2',
    '0:00,0',
  ])
  expect([tempoCurto(22.5), tempoCurto(600)]).toEqual(['0:22', '10:00'])
  expect(simples('Atenção')).toBe('atencao')
})

test('a onda mostra o som no lugar certo, e silêncio fica em zero', () => {
  const taxa = 1000
  const amostras = Float32Array.from({ length: 10 * taxa }, (_, i) =>
    i >= 5 * taxa && i < 6 * taxa ? 0.5 * Math.sin(i) : 0.01 * Math.sin(i),
  )
  const b = barras(volumes({ amostras, taxa }), 10, 10)
  expect(b.indexOf(1)).toBe(5)
  expect(Math.max(...b.filter((_, i) => i !== 5))).toBeLessThan(0.05)
  const mudo = barras(volumes({ amostras: new Float32Array(1000).fill(1e-5), taxa }), 1, 10)
  expect(Math.max(...mudo)).toBe(0)
})

test('mais barras do que medidas não deixa buracos', () => {
  const b = barras(new Float32Array(30).fill(0.5), 0.3, 200)
  expect(Math.min(...b)).toBe(1)
})

test('de perto, a onda mostra só aquela parte do vídeo, com a mesma altura', () => {
  const inteiro = new Float32Array(1000).fill(0.1)
  inteiro.fill(0.4, 500, 600)
  inteiro.fill(0.2, 700, 800)
  const perto = [...barras(inteiro, 2, 4, 6.5)].map((v) => +v.toFixed(2))
  expect(perto).toEqual([0.25, 0.5, 0.5, 0.25])
})

test('cada som pinta o pedaço dele na onda, e o último que começou fica por cima', () => {
  const sons = [
    { instante: 1, dura: 3 },
    { instante: 2, dura: 0.01 },
    { instante: 9, dura: 5 },
  ]
  expect([...donos(sons, { ini: 0, fim: 10 }, 10)]).toEqual([-1, 0, 1, 0, -1, -1, -1, -1, -1, 2])
  // De perto, só entra o que cai na janela.
  expect([...donos(sons, { ini: 3, fim: 5 }, 4)]).toEqual([0, 0, -1, -1])
})

test('o trecho fica dentro do vídeo, em ordem e com pelo menos 0,3 s', () => {
  expect(ajustarTrecho(5, 3, 10)).toEqual({ ini: 3, fim: 5 })
  expect(ajustarTrecho(-0.2, 0.8, 10)).toEqual({ ini: 0, fim: 0.8 })
  const fim = ajustarTrecho(10, 10.8, 10)
  expect(fim.fim).toBe(10)
  expect(fim.ini).toBeCloseTo(9.7)
})

const naLista = (id: string, instante: number, dura?: number): SomNaTela => ({
  id,
  instante,
  dura,
  estado: 'certo',
  nome: id,
  pagina: `https://a.b/${id}`,
})

test('apertar um som toca o pedaço dele, e ao menos o que dá para reconhecer', () => {
  expect(paraOuvir(naLista('a', 2, 3), 10)).toEqual({ ini: 2, fim: 5.3 })
  expect(paraOuvir(naLista('a', 2, 0.1), 10).fim).toBeCloseTo(3.2)
  // Perto do fim do vídeo, ainda toca alguma coisa.
  expect(paraOuvir(naLista('a', 10, 2), 10)).toEqual({ ini: 9.7, fim: 10 })
  const marca: SomNaTela = { id: 's', instante: 4, estado: 'semnome', trecho: { ini: 4, fim: 6 } }
  expect(paraOuvir(marca, 10)).toEqual({ ini: 4, fim: 6.3 })
})

test('a vez é do som escolhido ou do último que começou; ao sair um, passa ao do lado', () => {
  const sons = [naLista('a', 1), naLista('b', 3), naLista('c', 5)]
  expect(somDaVez(sons, 'c', 0)?.id).toBe('c')
  expect([0, 1, 4.9, 9].map((t) => somDaVez(sons, null, t)?.id)).toEqual(['a', 'a', 'b', 'c'])
  expect(somDaVez([], null, 0)).toBeUndefined()
  expect([vizinho(sons, 'a'), vizinho(sons, 'c'), vizinho([sons[0]!], 'a')]).toEqual([
    'b',
    'b',
    null,
  ])
})

test('a onda chega perto do trecho e só muda de lugar quando ele encosta na borda', () => {
  const janela = janelaDoTrecho({ ini: 20, fim: 21 }, 60)
  expect(janela).toEqual({ ini: 18, fim: 23 })
  expect(janelaDoTrecho({ ini: 18.5, fim: 21 }, 60, janela)).toBe(janela)
  expect(janelaDoTrecho({ ini: 18.1, fim: 21 }, 60, janela).ini).toBeLessThan(18)
  expect(janelaDoTrecho({ ini: 0, fim: 0.5 }, 60)).toEqual({ ini: 0, fim: 5 })
  expect(janelaDoTrecho({ ini: 1, fim: 2 }, 3)).toEqual({ ini: 0, fim: 3 })
})

test('os sons da abertura têm o tom medido do som de verdade', () => {
  const bytes = readFileSync('src/tons/tons.bin')
  const tons = lerTons(new Uint8Array(bytes).buffer)
  const doExemplo = [
    ...ROTEIRO.eventos.flatMap((e) => e.som ?? []),
    ...Object.values(ROTEIRO.parecidos).flat(),
  ]
  for (const { nome, tom } of MESA_DE_EXEMPLO) {
    const { pagina } = doExemplo.find((s) => s.nome === nome)!
    expect(tons.get(resumo(pagina)), nome).toBe(tom)
  }
})

test('som da busca sem link https não entra na tela', () => {
  const achado: SomAchado = {
    id: '1',
    nome: 'x',
    pagina: 'javascript:alert(1)',
    instante: 1,
    certeza: 'certo',
  }
  expect(doAchado(achado)).toBeNull()
  expect(doAchado({ ...achado, nome: ' ', pagina: 'https://a.b/' })).toBeNull()
  expect(doAchado({ ...achado, pagina: 'https://a.b/' })).toMatchObject({ estado: 'certo' })
})

test('a lista nova da busca não desfaz o que a pessoa decidiu', () => {
  const achado = (id: string, instante: number): SomAchado => ({
    id,
    nome: `Som ${id}`,
    pagina: `https://a.b/${id}`,
    instante,
    certeza: 'talvez',
  })
  const [a, b, c] = [achado('a', 3), achado('b', 1), achado('c', 2)]
  const primeira = atualizar([], [a, b])
  expect(primeira.map((s) => s.id)).toEqual(['b', 'a'])
  const confirmado: SomNaTela = { ...doAchado(a)!, estado: 'certo', decidido: true }
  const marca: SomNaTela = { id: 's1', instante: 5, estado: 'semnome', trecho: { ini: 5, fim: 6 } }
  // O "b" deu lugar ao "c", que casou melhor.
  const segunda = atualizar([primeira[0]!, confirmado, marca], [a, c])
  expect(segunda).toEqual([doAchado(c), confirmado, marca])
  // Nem outro nome para o mesmo som.
  expect(atualizar([confirmado], [achado('d', 3.1)])).toEqual([confirmado])
})

test('o pedido leva o vídeo, o trecho e a descrição', () => {
  expect(textoDoPedido('corte.mp4', { ini: 13.4, fim: 14.4 }, ' um sininho\n')).toBe(
    'Falta um som no catálogo.\nVídeo: corte.mp4\nTrecho: 0:13,4 a 0:14,4\nComo é: um sininho',
  )
})

const arquivos = (fim: string) =>
  readdirSync('src', { recursive: true, encoding: 'utf8' })
    .filter((a) => a.endsWith(fim))
    .map((a) => [a.replaceAll('\\', '/'), readFileSync(join('src', a), 'utf8')] as const)

test('cor e medida só nos tokens', () => {
  for (const [nome, css] of arquivos('.css')) {
    if (nome === 'estilo/tokens.css') continue
    const semMedia = css.replace(/@media[^{]*/g, '').replace(/\/\*.*?\*\//gs, '')
    expect(semMedia.match(/#[\da-f]{3,8}\b|rgba?\(|\b[\d.]+px/gi), nome).toBeNull()
  }
})

test('o nome do site só em site.ts', () => {
  const comNome = ['.ts', '.tsx', '.css']
    .flatMap(arquivos)
    .filter(([, texto]) => /qualé/i.test(texto))
  expect(comNome.map(([nome]) => nome)).toEqual(['site.ts'])
  expect(readFileSync('index.html', 'utf8')).not.toMatch(/qualé/i)
})

test('desfazer uma troca devolve a lista, e o que a busca achou enquanto isso', () => {
  const achado = (id: string, instante: number): SomAchado => ({
    id,
    nome: `Som ${id}`,
    pagina: `https://a.b/${id}`,
    instante,
    certeza: 'talvez',
  })
  const antes = doAchado(achado('a', 3))!
  const escolhido: SomNaTela = { ...antes, nome: 'Outro', estado: 'certo', decidido: true }
  expect(destrocar([escolhido], 'a', antes)).toEqual([antes])
  const marca: SomNaTela = { ...escolhido, id: 's1', instante: 5 }
  expect(destrocar([antes, marca], 's1', undefined)).toEqual([antes])
  // Com a busca correndo: o nome escolhido não sobra, nem o som aparece duas vezes.
  const novos = [achado('a', 3), achado('b', 5.1)]
  expect(destrocar([escolhido], 'a', antes, novos).map((s) => [s.id, s.estado])).toEqual([
    ['a', 'talvez'],
    ['b', 'talvez'],
  ])
  expect(destrocar([antes, marca], 's1', undefined, novos).map((s) => s.id)).toEqual(['a', 'b'])
})
