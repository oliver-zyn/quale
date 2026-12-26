import { expect, test } from 'vitest'
import { ganho, lerVolume, noNivel } from '../../src/midia/volume.ts'

test('o volume guardado volta como estava, e o estragado vira o cheio', () => {
  expect(lerVolume('{"nivel":35,"mudo":false}')).toEqual({ nivel: 35, mudo: false })
  expect(lerVolume('{"nivel":35,"mudo":true}')).toEqual({ nivel: 35, mudo: true })
  for (const ruim of [null, '', 'x', 'null', '[]', '{"nivel":"35"}', '{"nivel":0}', '{"nivel":900}'])
    expect(lerVolume(ruim), String(ruim)).toEqual({ nivel: 100, mudo: false })
})

test('a régua anda de 5 em 5, e o zero silencia sem perder o nível de antes', () => {
  expect(noNivel(52.4, 80)).toEqual({ nivel: 50, mudo: false })
  expect(noNivel(140, 80)).toEqual({ nivel: 100, mudo: false })
  expect(noNivel(1, 80)).toEqual({ nivel: 80, mudo: true })
  expect(noNivel(-30, 80)).toEqual({ nivel: 80, mudo: true })
})

test('onde o nível não vale, só sobra ligado ou mudo', () => {
  expect(ganho({ nivel: 40, mudo: false, fixo: false })).toBe(0.4)
  expect(ganho({ nivel: 40, mudo: true, fixo: false })).toBe(0)
  expect(ganho({ nivel: 40, mudo: false, fixo: true })).toBe(1)
  expect(ganho({ nivel: 40, mudo: true, fixo: true })).toBe(0)
})
