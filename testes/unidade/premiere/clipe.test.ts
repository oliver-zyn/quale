import { describe, expect, test } from 'vitest'
import type { Item } from '../../../premiere/adobe.ts'
import { umClipe } from '../../../premiere/clipe.ts'

const item = (muda: Partial<Item> = {}): Item => ({
  id: 'v',
  som: false,
  origem: 'arquivo',
  caminho: 'C:\\video.mp4',
  inicio: 100,
  fim: 120,
  entrada: 5,
  saida: 25,
  velocidade: 1,
  invertido: false,
  ...muda,
})
const som = (muda: Partial<Item> = {}) => item({ id: 'a', som: true, ...muda })
const com = (...itens: Item[]) => umClipe({ sequencia: 's', itens })

describe('o clipe selecionado', () => {
  test('a imagem e o som são um clipe só, e vale o corte do som', () => {
    const clipe = com(item(), som({ inicio: 98, entrada: 3 }))
    expect(clipe).toMatchObject({ sequencia: 's', ids: ['v', 'a'], caminho: 'C:\\video.mp4' })
    expect(clipe.corte).toMatchObject({ inicio: 98, entrada: 3 })
  })

  test('acelerado, com a imagem e o som de tamanhos diferentes', () => {
    const clipe = com(item({ velocidade: 2 }), som({ velocidade: 2, inicio: 102, entrada: 7 }))
    expect(clipe.corte).toMatchObject({ inicio: 102, entrada: 7 })
  })

  test('só a imagem, só o som e o som em várias trilhas', () => {
    expect(com(item()).ids).toEqual(['v'])
    expect(com(som()).ids).toEqual(['a'])
    expect(com(item(), som(), som({ id: 'b' })).ids).toEqual(['v', 'a', 'b'])
  })

  test('recusa nenhum e mais de um', () => {
    expect(() => com()).toThrow('sem-clipe')
    expect(() => com(item(), som({ caminho: 'C:\\outro.mp4' }))).toThrow('varios-clipes')
    // Dois pedaços seguidos do mesmo arquivo continuam sendo dois.
    const seguinte = som({ id: 'b', inicio: 120, fim: 130, entrada: 25, saida: 35 })
    expect(() => com(som(), seguinte)).toThrow('varios-clipes')
    // O segundo sem o som dele.
    const soImagem = item({ id: 'w', inicio: 120, fim: 130, entrada: 25, saida: 35 })
    expect(() => com(item(), som(), soImagem)).toThrow('varios-clipes')
  })

  test('a imagem e o som têm de andar juntos', () => {
    for (const muda of [{ velocidade: 2 }, { invertido: true }, { entrada: 8, saida: 28 }])
      expect(() => com(item(), som(muda))).toThrow('varios-clipes')
  })

  test('recusa o que não é um arquivo', () => {
    for (const origem of ['sem-arquivo', 'sequencia', 'composto'] as const)
      expect(() => com(item({ origem, caminho: '' }))).toThrow(origem)
  })
})
