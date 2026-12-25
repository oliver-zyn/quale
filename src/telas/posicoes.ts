import { prende } from '../util/numeros.ts'

/**
 * Espalha linhas de altura `tamanhos` o mais perto possível de `centros` (em ordem crescente), sem
 * que uma cubra a outra, dentro de `fim`. Devolve o topo de cada uma. É regressão isotônica:
 * vizinhas que se empurram viram um bloco, e o bloco fica na média do que cada uma queria.
 */
export function espalhar(centros: number[], tamanhos: number[], fim: number): number[] {
  let soma = 0
  const base = tamanhos.map((t) => {
    const antes = soma
    soma += t
    return antes
  })
  const blocos: { soma: number; n: number }[] = []
  const media = (b: { soma: number; n: number }) => b.soma / b.n
  centros.forEach((centro, i) => {
    let bloco = { soma: centro - tamanhos[i]! / 2 - base[i]!, n: 1 }
    let anterior = blocos.at(-1)
    while (anterior && media(bloco) < media(anterior)) {
      blocos.pop()
      bloco = { soma: anterior.soma + bloco.soma, n: anterior.n + bloco.n }
      anterior = blocos.at(-1)
    }
    blocos.push(bloco)
  })
  const maximo = Math.max(0, fim - soma)
  return blocos
    .flatMap((b) => Array<number>(b.n).fill(prende(media(b), 0, maximo)))
    .map((y, i) => y + base[i]!)
}
