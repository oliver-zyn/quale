import { describe, expect, test } from 'vitest'
import type { Corte } from '../../../premiere/adobe.ts'
import { naLinhaDoTempo } from '../../../premiere/tempo.ts'

const corte = (muda: Partial<Corte> = {}): Corte => ({
  inicio: 0,
  fim: 30,
  entrada: 0,
  saida: 30,
  velocidade: 1,
  invertido: false,
  ...muda,
})

describe('o instante na linha do tempo', () => {
  test('inteiro, movido e cortado no começo', () => {
    expect(naLinhaDoTempo(corte())(12)).toBe(12)
    expect(naLinhaDoTempo(corte({ inicio: 100, fim: 130 }))(12)).toBe(112)
    const cortado = naLinhaDoTempo(corte({ inicio: 100, fim: 120, entrada: 5, saida: 25 }))
    expect(cortado(12)).toBe(107)
  })

  test('o que o Premiere 26.0.0 respondeu de um clipe a 200%', () => {
    // O mesmo clipe a 100% ia dos 124,290833 aos 956,2553 s do arquivo.
    const em = naLinhaDoTempo({
      inicio: 152.285466666667,
      fim: 568.2677,
      entrada: 62.1454166666667,
      saida: 478.12765,
      velocidade: 2,
      invertido: false,
    })
    expect(em(124.290833333333)).toBeCloseTo(152.285467, 5)
    expect(em(324.290833333333)).toBeCloseTo(252.285467, 5)
    expect(em(956.2)).toBeCloseTo(568.24005, 5)
    expect(em(123)).toBeNull()
    expect(em(957)).toBeNull()
  })

  test('fora do pedaço usado não há lugar', () => {
    const em = naLinhaDoTempo(corte({ inicio: 100, fim: 110, entrada: 5, saida: 15 }))
    expect([4.9, 5, 14.9, 15, 20].map(em)).toEqual([null, 100, 109.9, null, null])
    // Menos de um quadro antes do corte ainda é o começo do clipe.
    expect(em(4.97)).toBe(100)
  })

  test('recusa o que não dá para calcular', () => {
    expect(() => naLinhaDoTempo(corte({ invertido: true }))).toThrow('invertido')
    expect(() => naLinhaDoTempo(corte({ velocidade: -1 }))).toThrow('invertido')
    expect(() => naLinhaDoTempo(corte({ velocidade: 0 }))).toThrow('velocidade')
    expect(() => naLinhaDoTempo(corte({ velocidade: NaN }))).toThrow('velocidade')
    // O pedaço no tempo do arquivo, ao contrário do que foi medido.
    expect(() => naLinhaDoTempo(corte({ fim: 15, velocidade: 2 }))).toThrow('velocidade')
    expect(() => naLinhaDoTempo(corte({ fim: 60, velocidade: 0.5 }))).toThrow('velocidade')
  })
})
