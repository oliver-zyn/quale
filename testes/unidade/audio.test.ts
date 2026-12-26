import { describe, expect, test } from 'vitest'
import type { Espectro } from '../../src/busca/contrato.ts'
import { criarEspectro } from '../../src/busca/espectro.ts'
import { PARAMETROS as P, POR_DB } from '../../src/busca/parametros.ts'
import { criarConversor } from '../../src/midia/conversor.ts'
import { comInstante } from '../../src/midia/instantes.ts'
import { medir, TAXA } from '../../src/midia/medidas.ts'
import { ruido } from './busca/sintetico.ts'

const tom = (hz: number, taxa: number, segundos: number) =>
  Float32Array.from({ length: Math.round(segundos * taxa) }, (_, i) =>
    Math.sin((2 * Math.PI * hz * i) / taxa),
  )
const juntar = (partes: Float32Array[]) => {
  const r = new Float32Array(partes.reduce((n, p) => n + p.length, 0))
  let i = 0
  for (const p of partes) {
    r.set(p, i)
    i += p.length
  }
  return r
}
const converter = (x: Float32Array, de: number, para: number, pedaco = x.length) => {
  const c = criarConversor(de, para)
  const partes = []
  for (let i = 0; i < x.length; i += pedaco) partes.push(c.por(x.subarray(i, i + pedaco)).slice())
  return juntar([...partes, c.fim()])
}
/** Longe das pontas, onde o som começa e acaba de repente. */
const meio = (x: Float32Array) => x.subarray(2000, -2000)
const maior = (x: Float32Array) => x.reduce((a, b) => Math.max(a, Math.abs(b)), 0)

describe('conversor de taxa', () => {
  test.each([48_000, 96_000, 32_000, 44_056])(
    'de %i Hz, o som continua no mesmo instante e com os agudos que a busca olha',
    (de) => {
      for (const hz of [100, 1000, 8000, P.freqMax]) {
        const saiu = converter(tom(hz, de, 1), de, TAXA)
        expect(saiu.length).toBe(TAXA)
        const erro = saiu.map((v, i) => v - Math.sin((2 * Math.PI * hz * i) / TAXA))
        expect(maior(meio(erro)), `${hz} Hz`).toBeLessThan(0.003)
      }
    },
  )

  test('o que não cabe na taxa nova some, em vez de virar outro som', () => {
    // A 44.100 Hz, 40.000 Hz apareceria como um apito de 4.100 Hz.
    expect(maior(meio(converter(tom(40_000, 96_000, 1), 96_000, TAXA)))).toBeLessThan(0.001)
  })

  test('sem marca na emenda: igual com pedaços de qualquer tamanho', () => {
    const x = Float32Array.from(ruido(20_000, 7))
    const inteiro = converter(x, 48_000, TAXA)
    for (const pedaco of [1, 648, 960, 1024]) {
      expect(converter(x, 48_000, TAXA, pedaco), `${pedaco}`).toEqual(inteiro)
    }
    expect(converter(x, TAXA, TAXA, 960)).toEqual(x)
  })
})

describe('medidas do áudio', () => {
  /** Em que segundos o volume passa da metade, em ordem. */
  const apitos = (volumes: Float32Array) =>
    [...volumes].flatMap((v, i) => (v > 0.3 && !(volumes[i - 1]! > 0.3) ? [i / 100] : []))
  /** Um apito de 0,1 s a cada segundo, em blocos de 20 ms com o instante certo. */
  const blocos = (taxa: number, de: number, ate: number) => {
    const n = taxa / 50
    return Array.from({ length: Math.round((ate - de) * 50) }, (_, b) => {
      const inicio = Math.round(de * taxa) + b * n
      const amostras = Float32Array.from({ length: n }, (_, i) => {
        const t = (inicio + i) / taxa
        return t % 1 < 0.1 && t >= 0 ? Math.sin(2 * Math.PI * 1500 * t) : 0
      })
      return { amostras, taxa, instante: inicio / taxa }
    })
  }
  type Bloco = ReturnType<typeof blocos>[number]
  const medirBlocos = (lista: Bloco[], duracao = 6) => {
    const m = medir(duracao)
    for (const b of lista) m.por(b.amostras, b.taxa, b.instante)
    return m.fim()
  }

  test.each([44_100, 48_000])('a %i Hz, cada som fica no instante do bloco dele', (taxa) => {
    const onde = (lista: Bloco[]) => apitos(medirBlocos(lista).volumes)
    expect(onde(blocos(taxa, 0, 6))).toEqual([0, 1, 2, 3, 4, 5])
    expect(onde(blocos(taxa, 1.5, 6)), 'começo atrasado').toEqual([2, 3, 4, 5])
    expect(onde(blocos(taxa, -0.08, 6)), 'preenchimento do codec').toEqual([0, 1, 2, 3, 4, 5])
    const comBuraco = [...blocos(taxa, 0, 2.5), ...blocos(taxa, 3.4, 6)]
    expect(onde(comBuraco), 'buraco').toEqual([0, 1, 2, 4, 5])
    const repetido = [...blocos(taxa, 0, 3.5), ...blocos(taxa, 2.5, 6)]
    expect(onde(repetido), 'pedaço repetido').toEqual([0, 1, 2, 3, 4, 5])
  })

  test('instante arredondado não corta nem estica o áudio', () => {
    const certos = blocos(48_000, 0, 6)
    const tortos = certos.map((b, i) => ({ ...b, instante: b.instante + (i % 3) * 0.01 }))
    expect(medirBlocos(tortos)).toEqual(medirBlocos(certos))
  })

  test('a taxa pode mudar no meio', () => {
    const { volumes } = medirBlocos([...blocos(48_000, 0, 3), ...blocos(24_000, 3, 6)])
    expect(apitos(volumes)).toEqual([0, 1, 2, 3, 4, 5])
    expect(volumes.length).toBe(600)
  })

  test('um instante absurdo não vira horas de silêncio', () => {
    const [ultimo] = blocos(48_000, 5, 5.02)
    const estragado = [...blocos(48_000, 0, 5), { ...ultimo!, instante: 90_000 }]
    expect(medirBlocos(estragado).volumes.length).toBe(500)
  })

  test('sem áudio nenhum, sobra um vídeo mudo', () => {
    const { espectro, volumes } = medirBlocos([])
    expect([espectro.quadros, volumes.length]).toEqual([1, 0])
  })

  test('a 48.000 Hz, o espectro é o mesmo que a 44.100', () => {
    const varredura = (taxa: number) =>
      Float32Array.from({ length: 2 * taxa }, (_, i) => {
        const t = i / taxa
        return 0.3 * Math.sin(2 * Math.PI * (300 * t + 2600 * t * t))
      })
    const m = medir(2)
    m.por(varredura(48_000), 48_000, 0)
    const direto = criarEspectro(TAXA)
    direto.por(varredura(TAXA))
    const [a, b]: Espectro[] = [m.fim().espectro, direto.fim()]
    expect(a!.quadros).toBe(b!.quadros)
    let pior = 0
    b!.db.forEach((v, i) => {
      const q = i % b!.quadros
      if (q > 4 && q < b!.quadros - 5 && v > -40 * POR_DB)
        pior = Math.max(pior, Math.abs(v - a!.db[i]!) / POR_DB)
    })
    expect(pior).toBeLessThan(0.1)
  })
})

describe('o instante de cada bloco', () => {
  const ler = async (pacotes: number[], blocos: [contado: number, duracao: number][]) => {
    const fila = [...pacotes]
    const decodificados = (async function* () {
      for (const [timestamp, duration] of blocos) yield { timestamp, duration }
    })()
    const r = []
    for await (const { bloco, instante } of comInstante(decodificados, async () => fila.shift())) {
      expect(bloco.timestamp).toBe(blocos[r.length]![0])
      r.push(+instante.toFixed(3))
    }
    return r
  }
  const seguidos = (n: number, dura: number, de = 0): [number, number][] =>
    Array.from({ length: n }, (_, i) => [de + i * dura, dura])

  test('vem do pacote: depois de um buraco, o que o navegador conta está adiantado', async () => {
    const pacotes = Array.from({ length: 20 }, (_, i) => i * 0.02 + (i < 12 ? 0 : 0.9))
    expect((await ler(pacotes, seguidos(20, 0.02))).slice(11, 14)).toEqual([0.22, 1.14, 1.16])
    const cedo = Array.from({ length: 20 }, (_, i) => i * 0.02 + (i < 3 ? 0 : 0.9))
    expect((await ler(cedo, seguidos(20, 0.02))).at(-1)).toBe(1.28)
  })

  test('desconta o que o navegador corta do primeiro pacote do Opus', async () => {
    const pacotes = Array.from({ length: 10 }, (_, i) => i * 0.02 - 0.007)
    expect((await ler(pacotes, seguidos(10, 0.02, -0.0005)))[5]).toBe(0.1)
  })

  test('pula o primeiro pacote do Vorbis, que não gera bloco', async () => {
    const pacotes = [-0.003, 0, 0.02, 0.04, 0.06]
    expect(await ler(pacotes, seguidos(4, 0.02))).toEqual([0, 0.02, 0.04, 0.06])
  })

  test.each([
    ['dois pacotes por bloco', 60, 30, 0.04],
    ['dois blocos por pacote', 60, 60, 0.01],
    ['quatro blocos por pacote', 60, 60, 0.005],
    ['quatro blocos por pacote, num áudio curto', 2, 7, 0.005],
    ['um pacote só', 1, 4, 0.005],
  ])('%s: vale desde o começo o que o navegador conta', async (_, quantos, n, dura) => {
    const pacotes = Array.from({ length: quantos }, (_, i) => i * 0.02)
    const blocos = seguidos(n, dura)
    expect(await ler(pacotes, blocos)).toEqual(blocos.map(([contado]) => +contado.toFixed(3)))
  })
})
