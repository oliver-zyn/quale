import { readFileSync } from 'node:fs'
import { beforeAll, describe, expect, test } from 'vitest'
import { acharBipes } from '../../../src/busca/bipe.ts'
import type { Achado } from '../../../src/busca/busca.ts'
import {
  BuscaNoVideo,
  distintos,
  duracaoConhecida,
  maisParecidos,
  naTela,
  nomearBipes,
  picos,
  repartir,
} from '../../../src/busca/busca.ts'
import type { Casador } from '../../../src/busca/casador.ts'
import { abrirCasador, criarCasador, VOTO } from '../../../src/busca/casador.ts'
import type { Catalogo, Molde } from '../../../src/busca/catalogo.ts'
import { cortar, lerCatalogo } from '../../../src/busca/catalogo.ts'
import { criarEspectro } from '../../../src/busca/espectro.ts'
import { notasDoTrecho, notasDoVideo } from '../../../src/busca/nota.ts'
import { PARAMETROS as P, POR_DB, segundos } from '../../../src/busca/parametros.ts'
import { somSeguro } from '../../../src/lista/sons.ts'
import python from './referencia.json'
import { LUGARES, ruido, videoSintetico } from './sintetico.ts'

const ler = (nome: string) => new Uint8Array(readFileSync(new URL(nome, import.meta.url))).buffer
const modulo = new WebAssembly.Module(ler('../../../src/busca/wasm/casar.wasm'))

function terminar<T, R>(g: Generator<T, R>, aoPasso?: (t: T) => void): R {
  for (;;) {
    const p = g.next()
    if (p.done) return p.value
    aoPasso?.(p.value)
  }
}
const medir = (amostras: Float32Array, taxa: number = P.taxa, pedaco = amostras.length || 1) => {
  const e = criarEspectro(taxa)
  for (let i = 0; i < amostras.length; i += pedaco) e.por(amostras.subarray(i, i + pedaco))
  return e.fim()
}
const espectro = (amostras: Float32Array, taxa: number = P.taxa) =>
  abrirCasador(modulo, medir(amostras, taxa))

let catalogo: Catalogo
let casador: Casador
beforeAll(async () => {
  catalogo = await lerCatalogo(ler('./sintetico.qcat'))
  casador = espectro(videoSintetico())
})

const maiorDiferenca = (a: ArrayLike<number>, b: ArrayLike<number>) => {
  let m = Math.abs(a.length - b.length)
  for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i]! - b[i]!))
  return m
}

describe('igual ao Python', () => {
  test('espectro, a menos do arredondamento de 1/64 dB', () => {
    expect(casador.quadros).toBe(python.quadros)
    for (const [quadro, esperado] of Object.entries(python.espectro)) {
      const coluna = esperado.map((_, f) => casador.db[f * casador.quadros + +quadro]! / POR_DB)
      expect(maiorDiferenca(coluna, esperado)).toBeLessThan(0.02)
    }
  })

  test('espectro igual a 44.100 Hz, sem converter a taxa', () => {
    const tom = (taxa: number) =>
      Float32Array.from({ length: 2 * taxa }, (_, i) => {
        const t = i / taxa
        return 0.3 * Math.sin(2 * Math.PI * (300 * t + 2400 * t * t))
      })
    const a = espectro(tom(P.taxa))
    const b = espectro(tom(2 * P.taxa), 2 * P.taxa)
    expect(b.quadros).toBe(a.quadros)
    // Longe das pontas, onde o som começa e acaba de repente, e só onde há som.
    let maior = 0
    a.db.forEach((v, i) => {
      const q = i % a.quadros
      if (q > 4 && q < a.quadros - 5 && v > -40 * POR_DB)
        maior = Math.max(maior, Math.abs(v - b.db[i]!) / POR_DB)
    })
    expect(maior).toBeLessThan(0.05)
    expect(() => espectro(tom(48_000), 48_000)).toThrow('48000')
  })

  test('espectro igual com o áudio em pedaços de qualquer tamanho', () => {
    const x = videoSintetico().slice(0, 13 * P.taxa + 77)
    const inteiro = medir(x)
    expect(inteiro.quadros).toBe(1 + Math.floor(x.length / P.salto))
    for (const pedaco of [100, 960, 1024, 50_000])
      expect(medir(x, P.taxa, pedaco), `${pedaco}`).toEqual(inteiro)
  })

  test('votos de cada molde, a menos de 2% dos pontos', () => {
    catalogo.sons.forEach((s, k) => {
      const votos = Array.from(casador.casar(s.a), (v) => v / VOTO)
      expect(maiorDiferenca(votos, python.votos[k]!)).toBeLessThan(4.4)
    })
  })

  test('nota de cada som em cada quadro, inclusive nas pontas do vídeo', () => {
    catalogo.sons.forEach((s, k) => {
      const { notas } = notasDoVideo(casador, s)
      expect(maiorDiferenca(notas, python.notas[k]!)).toBeLessThan(0.75)
    })
  })

  test('os mesmos sons nos mesmos instantes, e o mesmo bipe', () => {
    const achados = catalogo.sons
      .flatMap((s, som) =>
        picos(notasDoVideo(casador, s).notas, P.notaTalvez).map((p) => ({ som, ...p })),
      )
      .toSorted((a, b) => b.nota - a.nota)
    const doPython = python.achados.map(([som, quadro]) => [som, quadro])
    expect(achados.map((a) => [a.som, a.quadro])).toEqual(doPython)
    const bipes = acharBipes(casador).map((b) => [segundos(b.de), segundos(b.ate - b.de)])
    expect(bipes).toHaveLength(python.bipes.length)
    bipes.forEach((b, i) => expect(maiorDiferenca(b, python.bipes[i]!)).toBeLessThan(0.02))
  })
})

/** A mesma conta do WebAssembly, escrita do jeito mais direto. */
function casarDireto(c: Casador, m: Molde, de: number, ate: number) {
  const grupos = [0, ...m.cortes, m.db.length]
  return Array.from({ length: ate - de }, (_, i) => {
    let soma = 0
    for (let g = 0; g < 3; g++) {
      const caixas = new Array<number>(P.caixas + 2).fill(0)
      let abaixo = 0
      for (let j = grupos[g]!; j < grupos[g + 1]!; j++) {
        const q = de + i + m.quadro[j]!
        if (q >= c.quadros) continue
        const volume = Math.round((m.db[j]! - P.caixas / 2) * POR_DB)
        const v = Math.trunc((c.db[m.faixa[j]! * c.quadros + q]! - volume) / POR_DB)
        if (c.db[m.faixa[j]! * c.quadros + q]! - volume <= -POR_DB) abaixo++
        else if (v < P.caixas) caixas[v]!++
      }
      let melhor = -Infinity
      for (let v = 0; v < P.caixas; v++) {
        const trio = caixas[v]! + caixas[v + 1]! + caixas[v + 2]!
        melhor = Math.max(melhor, trio * VOTO - abaixo * 0.3 * VOTO)
        abaixo += caixas[v]!
      }
      soma += melhor
    }
    return Math.round(soma)
  })
}

describe('casador', () => {
  const molde = (n: number, r: Float64Array, faixas = 64, espalha = 60): Molde => {
    const faixa = Uint8Array.from({ length: n }, (_, i) => (r[i]! + 0.5) * faixas).toSorted()
    return {
      faixa,
      quadro: Uint8Array.from({ length: n }, (_, i) => (r[300 + i]! + 0.5) * 104),
      db: Float32Array.from({ length: n }, (_, i) => r[600 + i]! * espalha),
      cortes: cortar(faixa),
    }
  }

  test('conta igual à versão direta, nos extremos de volume e no fim do vídeo', () => {
    const r = ruido(100_000, 11)
    // Volumes espalhados, todos abaixo do molde, todos acima, e juntos numa ponta das caixas.
    for (const [meio, vao] of [
      [0, 170],
      [-90, 4],
      [90, 4],
      [59, 6],
      [-60, 6],
    ] as const) {
      const c = criarCasador(modulo, 333)
      c.db.forEach((_, i) => (c.db[i] = (meio + r[i]! * vao) * POR_DB))
      for (const m of [
        molde(220, r.subarray(30_000)),
        molde(220, r.subarray(40_000), 64, 2),
        molde(1, r.subarray(50_000)),
        molde(2, r.subarray(51_000)),
        molde(37, r.subarray(52_000), 1),
        molde(100, r.subarray(53_000), 2),
      ]) {
        expect([...c.casar(m)]).toEqual(casarDireto(c, m, 0, 333))
        expect([...c.casar(m, 71, 214)]).toEqual(casarDireto(c, m, 71, 214))
      }
    }
  })

  test('três grupos por frequência, sem separar pontos da mesma faixa', () => {
    expect(cortar(Uint8Array.of(1, 2, 3, 4, 5, 6))).toEqual([2, 4])
    expect(cortar(Uint8Array.of(1, 2, 2, 2, 2, 6))).toEqual([1, 1])
    expect(cortar(Uint8Array.of(7, 7, 7))).toEqual([0, 0])
    expect(cortar(new Uint8Array())).toEqual([0, 0])
  })

  test('o destaque é a diferença para o maior vizinho dos dois lados', () => {
    const c = criarCasador(modulo, 300)
    const [m] = [catalogo.sons[0]!.a]
    c.db.forEach((_, i) => (c.db[i] = -30 * POR_DB + ((i * 7919) % 640)))
    const votos = c.casar(m).slice()
    const fora = 123
    const perto = P.alcance - P.vizinhanca + 1
    const esperado = Array.from(votos, (v, i) => {
      const vizinhos = []
      for (let d = perto; d <= P.alcance; d++)
        vizinhos.push(votos[i - d] ?? fora, votos[i + d] ?? fora)
      return v - Math.max(...vizinhos)
    })
    expect([...c.destacar(0, 300, 300, fora)]).toEqual(esperado)
  })
})

describe('trecho', () => {
  test('dá as mesmas notas que o vídeo inteiro, inclusive nas pontas', () => {
    const n = casador.quadros
    for (const som of catalogo.sons)
      for (const distancia of [som.distancia, 300, -300, 2 * n]) {
        const s = { ...som, distancia }
        const { notas: noRascunho, costumes } = notasDoVideo(casador, s)
        const notas = noRascunho.slice()
        for (const [de, ate] of [
          [0, 90],
          [400, 401],
          [500, 700],
          [n - 100, n],
          [0, n],
        ] as const)
          expect(notasDoTrecho(casador, s, costumes, de, ate)).toEqual(notas.slice(de, ate))
      }
  })
})

describe('BuscaNoVideo', () => {
  const abrir = (x = videoSintetico(), parte = 0, partes = 1) =>
    new BuscaNoVideo(espectro(x), repartir(catalogo.sons, parte, partes))

  test('avisa o andamento e o que cada som achou, com o começo dele', () => {
    const partes: number[] = []
    const achados: Achado[] = []
    terminar(abrir().procurar(), (a) => {
      partes.push(a.parte)
      achados.push(...a.achados)
    })
    expect(partes).toEqual([0.25, 0.5, 0.75, 1])
    const emOrdem = distintos(achados).toSorted((a, b) => a.comeco - b.comeco)
    for (const [i, [seg, som]] of LUGARES.entries()) {
      expect(emOrdem[i]!.nome).toBe(`Som ${'ABCD'[som]}`)
      expect(Math.abs(emOrdem[i]!.comeco - seg)).toBeLessThan(0.05)
    }
    expect(emOrdem.at(-1), 'cortado pelo fim do vídeo').toMatchObject({ nome: 'Som A' })
  })

  test('dividida em partes, acha o mesmo que inteira', () => {
    const tudo = (partes: number) =>
      Array.from({ length: partes }, (_, parte) => {
        const achados: Achado[] = []
        const video = videoSintetico()
        terminar(abrir(video, parte, partes).procurar(), (a) => achados.push(...a.achados))
        return achados
      })
        .flat()
        .toSorted((a, b) => b.nota - a.nota)
    expect(tudo(3)).toEqual(tudo(1))
  })

  test('dá os mesmos candidatos com e sem uma busca antes', () => {
    const [antes, depois] = [abrir(), abrir()]
    terminar(depois.procurar())
    const a = terminar(antes.candidatos({ ini: 12.9, fim: 13.4 }))
    expect(a[0]!.nome).toBe('Som C')
    expect(terminar(depois.candidatos({ ini: 12.9, fim: 13.4 }))).toEqual(a)
  })

  test('o trecho só com o começo de um som acha o que é reconhecido bem depois', () => {
    // O som C toca aos 13 s. Aqui ele é o pedaço do meio de um som que começa 3 s antes.
    const comecaAntes = { ...catalogo.sons[2]!, inicio: catalogo.sons[2]!.inicio + 258 }
    const b = new BuscaNoVideo(casador, repartir([comecaAntes], 0, 1))
    const [achado] = terminar(b.candidatos({ ini: 9.9, fim: 10.8 }))
    expect(achado!.comeco).toBeCloseTo(10, 1)
    expect(achado!.nota).toBeGreaterThan(P.notaCerteza)
  })

  test('silêncio comprido não faz a fala parecer um achado, nem esconde um som', () => {
    const fala = videoSintetico().slice(8.8 * P.taxa, 12.8 * P.taxa)
    const comSom = videoSintetico().slice(8.8 * P.taxa, 14 * P.taxa)
    for (const [ruidoDeFundo, trecho, nomes] of [
      [0, fala, []],
      [2e-5, fala, []],
      [0, comSom, ['Som C']],
    ] as const) {
      const x = Float32Array.from(ruido(20 * P.taxa, 5), (v) => v * ruidoDeFundo)
      x.set(trecho, 3 * P.taxa)
      const achados: Achado[] = []
      terminar(abrir(x).procurar(), (a) => achados.push(...a.achados))
      expect(distintos(achados).map((a) => a.nome)).toEqual(nomes)
    }
  })

  test('um apito solto no silêncio não ganha o nome de um som do site', async () => {
    const { sons } = await lerCatalogo(ler('../../../src/busca/catalogo.qcat'))
    const x = new Float32Array(6 * P.taxa)
    for (let i = 0; i < 0.4 * P.taxa; i++)
      x[4 * P.taxa + i] = 0.5 * Math.sin((2 * Math.PI * 880 * i) / P.taxa)
    const c = espectro(x)
    // Pela nota passam alguns: há pouco com que comparar.
    expect(sons.some((s) => picos(notasDoVideo(c, s).notas, P.notaTalvez).length)).toBe(true)
    const busca = new BuscaNoVideo(c, repartir(sons, 0, 1))
    terminar(busca.procurar(), (a) => expect(a.achados).toEqual([]))
  })

  test('não quebra com áudio vazio, curto, mudo ou trecho fora do vídeo', () => {
    for (const n of [0, 100, P.taxa, 5 * P.taxa]) {
      const b = abrir(new Float32Array(n))
      terminar(b.procurar(), (a) => expect(a.achados).toEqual([]))
      expect(terminar(b.candidatos({ ini: 0, fim: 1 })).length).toBeLessThanOrEqual(5)
      expect(terminar(b.candidatos({ ini: 100, fim: 101 }))).toEqual([])
    }
  })
})

describe('cada regra muda o que aparece', () => {
  // Medidos com sons escondidos em vídeos e com o catálogo ao contrário. Mudar um pede medir de novo.
  test('os cortes', () => {
    const { notaCerteza, notaTalvez, acordoCerteza, acordoTalvez, poucoSom } = P
    expect([notaCerteza, notaTalvez]).toEqual([8, 6])
    expect([acordoCerteza, acordoTalvez, poucoSom]).toEqual([0.4, 0.25, 0.8])
  })

  test('um tom de 1.000 Hz só é bipe a partir de 0,15 s', () => {
    const comTom = (dura: number) => {
      const x = videoSintetico().slice(0, 3 * P.taxa)
      for (let i = 0; i < dura * P.taxa; i++)
        x[P.taxa + i]! += 0.4 * Math.sin((2 * Math.PI * 1000 * i) / P.taxa)
      return acharBipes(espectro(x))
    }
    expect(comTom(0.1)).toEqual([])
    expect(comTom(0.3)).toHaveLength(1)
  })

  test('um som repetido o vídeo todo continua a ser achado em cada vez', () => {
    const som = videoSintetico().slice(3 * P.taxa, 4 * P.taxa)
    const x = Float32Array.from(ruido(20 * P.taxa, 3), (v) => v * 0.02)
    for (let seg = 1; seg < 19; seg++) som.forEach((v, i) => (x[seg * P.taxa + i]! += v))
    const { notas } = notasDoVideo(espectro(x), catalogo.sons[0]!)
    expect(picos(notas, P.notaCerteza).length).toBeGreaterThanOrEqual(9)
  })
})

describe('achados', () => {
  const achado = (id: string, quadro: number, nota: number, resto = {}): Achado => ({
    id,
    nome: id,
    pagina: 'https://a.b/',
    quadro,
    comeco: segundos(quadro),
    dura: 1,
    nota,
    acordo: 1,
    ...resto,
  })

  test('no mesmo instante fica só o de nota maior', () => {
    const lista = [achado('a', 100, 6), achado('b', 150, 9), achado('c', 400, 7)]
    expect(distintos(lista).map((x) => x.id)).toEqual(['b', 'c'])
  })

  test('no mesmo começo também, mesmo que um seja reconhecido bem depois', () => {
    const lista = [
      achado('a', 100, 9, { comeco: 1 }),
      achado('b', 300, 7, { comeco: 1.2 }),
      achado('c', 300, 6, { comeco: 1.5 }),
    ]
    expect(distintos(lista).map((x) => x.id)).toEqual(['a', 'c'])
  })

  test('o bipe tira só os sons que cabem dentro dele', () => {
    const bipe = achado('bipe', 400, Infinity, { fim: segundos(400) + 1.5 })
    const lista = [
      bipe,
      achado('começa junto', 398, 9),
      achado('outro pedaço dele', 510, 7),
      achado('já tocava', 420, 8, { comeco: segundos(400) - 1 }),
      achado('logo depois', 570, 7),
    ]
    expect(distintos(lista).map((x) => x.id)).toEqual(['bipe', 'já tocava', 'logo depois'])
  })

  test('os parecidos não repetem a página', () => {
    const lista = [achado('a', 1, 5), achado('a', 90, 7), achado('b', 1, 6)]
    const porPagina = lista.map((a) => ({ ...a, pagina: `https://a.b/${a.nome}` }))
    expect(maisParecidos(porPagina).map((a) => [a.nome, a.nota])).toEqual([
      ['a', 7],
      ['b', 6],
    ])
  })

  test('na tela, o som vai no começo dele, com a certeza que a nota dá', () => {
    const certo = achado('a', 500, P.notaCerteza + 0.1, { comeco: 2 })
    expect(naTela(certo)).toEqual({
      id: 'a',
      nome: 'a',
      pagina: 'https://a.b/',
      instante: 2,
      dura: 1,
      certeza: 'certo',
    })
    expect(naTela(achado('a', 1, P.notaTalvez + 0.1)).certeza).toBe('talvez')
    expect(naTela({ ...certo, acordo: P.acordoCerteza - 0.01 }).certeza).toBe('talvez')
  })
})

describe('catálogo', () => {
  test('lê também sem o gzip e recusa arquivo cortado', async () => {
    const aberto = await new Response(
      new Blob([ler('./sintetico.qcat')]).stream().pipeThrough(new DecompressionStream('gzip')),
    ).arrayBuffer()
    expect(await lerCatalogo(aberto)).toEqual(catalogo)
    await expect(lerCatalogo(aberto.slice(0, -1))).rejects.toThrow('incompleto')
  })

  test('diz quanto se sabe que cada som dura, sem passar da duração dele', () => {
    const reais = [1.51, 3, 0.4, 0.8]
    for (const [i, som] of catalogo.sons.entries()) {
      const dura = segundos(duracaoConhecida(som))
      expect(dura, som.nome).toBeLessThan(reais[i]! + 0.05)
      expect(dura, som.nome).toBeGreaterThan(reais[i]! * 0.6)
    }
  })

  test('o do site tem nome, página que a lista aceita e nenhum som repetido', async () => {
    const doSite = await lerCatalogo(ler('../../../src/busca/catalogo.qcat'))
    expect(doSite.sons.length).toBeGreaterThan(2000)
    for (const { nome, pagina } of doSite.sons) expect(somSeguro({ nome, pagina })).not.toBeNull()
    expect(new Set(doSite.sons.map((s) => s.pagina)).size).toBe(doSite.sons.length)
    expect(nomearBipes([{ de: 0, ate: 20 }], doSite)).toMatchObject([
      { nome: 'Censor Beep 1', pagina: expect.stringContaining('/censor-beep-1/') },
    ])
  })
})
