// AssemblyScript. Depois de mudar, rode `npm run wasm`, que regrava `casar.wasm`.

// Contadores de 128 caixas por 128 quadros: 16 KB, para caber no cache mais rápido do processador.
// Ficam na primeira página da memória, que `casador.ts` deixa livre, e estão sempre zerados entre
// um grupo e outro.
const LOTE: i32 = 128
const contadores: usize = 1024
const totais: usize = contadores + 128 * 128

// As caixas 1 a CAIXAS valem; a 0 e a CAIXAS + 1 recebem o que cai fora.
export const CAIXAS: i32 = 120
/** Um voto vale 20, e cada ponto em que o vídeo está baixo demais desconta 6: 0,3 voto. */
export const VOTO: i32 = 20
const DESCONTO: i32 = 6

/** Soma em `totais` o melhor volume do grupo em cada quadro do lote. */
function somarGrupo(menor: i32, maior: i32): void {
  if (maior > CAIXAS) memory.fill(contadores + (CAIXAS + 1) * LOTE, 0, LOTE)
  const voto = i8x16.splat(<i8>VOTO)
  const desconto = i8x16.splat(<i8>DESCONTO)
  // Antes da primeira caixa ocupada e depois da última, nenhum volume passa do que já foi contado.
  const primeira = max(1, menor - 2)
  const ultima = min(CAIXAS, maior)
  for (let x: usize = 0; x < <usize>LOTE; x += 16) {
    const coluna = contadores + x
    const baixos = v128.load(coluna)
    let abaixo0 = i16x8.extmul_low_i8x16_u(baixos, desconto)
    let abaixo1 = i16x8.extmul_high_i8x16_u(baixos, desconto)
    let maior0 = i16x8.neg(abaixo0)
    let maior1 = i16x8.neg(abaixo1)
    let p = coluna + <usize>(primeira * LOTE)
    let a = v128.load(p)
    let b = v128.load(p, LOTE)
    for (let v = primeira; v <= ultima; v++, p += LOTE) {
      const c = v128.load(p, 2 * LOTE)
      const trio = i8x16.add(i8x16.add(a, b), c)
      maior0 = i16x8.max_s(maior0, i16x8.sub(i16x8.extmul_low_i8x16_u(trio, voto), abaixo0))
      maior1 = i16x8.max_s(maior1, i16x8.sub(i16x8.extmul_high_i8x16_u(trio, voto), abaixo1))
      abaixo0 = i16x8.add(abaixo0, i16x8.extmul_low_i8x16_u(a, desconto))
      abaixo1 = i16x8.add(abaixo1, i16x8.extmul_high_i8x16_u(a, desconto))
      a = b
      b = c
    }
    const t = totais + 2 * x
    v128.store(t, i16x8.add(v128.load(t), maior0))
    v128.store(t, i16x8.add(v128.load(t, 16), maior1), 16)
  }
  memory.fill(contadores + menor * LOTE, 0, (min(maior, CAIXAS) - menor + 1) * LOTE)
}

/**
 * db: i16 em 1/64 dB, `faixa * quadros + quadro`. Molde: posição na matriz (i32), volume já com o
 * meio das caixas descontado (i16, 1/64 dB) e quadro (i32), em três grupos: até `corte1`, até
 * `corte2` e até `pontos`. Grava em `saida` a soma dos três (i16) em cada quadro de `de` a `ate`.
 */
export function casar(
  db: usize,
  quadros: i32,
  posicoes: usize,
  volumes: usize,
  atrasos: usize,
  corte1: i32,
  corte2: i32,
  pontos: i32,
  de: i32,
  ate: i32,
  saida: usize,
): void {
  const um = i16x8.splat(1)
  const oito = i16x8.splat(8)
  const zero = i16x8.splat(0)
  const fora = i16x8.splat(<i16>(CAIXAS + 1))
  for (let ini = de; ini < ate; ini += LOTE) {
    const fim = min(ini + LOTE, ate)
    memory.fill(totais, 0, 2 * LOTE)
    let i = 0
    for (let grupo = 0; grupo < 3; grupo++) {
      const fimDoGrupo = grupo == 0 ? corte1 : grupo == 1 ? corte2 : pontos
      let menores = fora
      let maiores = zero
      let menor = CAIXAS + 1
      let maior = 0
      for (; i < fimDoGrupo; i++) {
        const e: i32 = load<i16>(volumes + (<usize>i << 1))
        const ultimo = min(fim, quadros - load<i32>(atrasos + (<usize>i << 2)))
        let p = db + (<usize>(load<i32>(posicoes + (<usize>i << 2)) + ini) << 1)
        let c = contadores
        let q = ini
        const ve = i16x8.splat(<i16>e)
        let colunas = i16x8.add(i16x8.splat(<i16>contadores), i16x8(0, 1, 2, 3, 4, 5, 6, 7))
        for (; q + 8 <= ultimo; q += 8, p += 16, c += 8) {
          const d = i16x8.sub(v128.load(p), ve)
          // Divide por 64 arredondando para o zero, como a conversão para inteiro do Python.
          const caixa = i16x8.shr_s(i16x8.add(d, i16x8.shr_u(i16x8.shr_s(d, 15), 10)), 6)
          const v = i16x8.min_s(i16x8.max_s(i16x8.add(caixa, um), zero), fora)
          menores = i16x8.min_s(menores, v)
          maiores = i16x8.max_s(maiores, v)
          const linha = i16x8.add(i16x8.shl(v, 7), colunas)
          colunas = i16x8.add(colunas, oito)
          let a: usize = 0
          a = <usize>i16x8.extract_lane_u(linha, 0)
          store<u8>(a, load<u8>(a) + 1)
          a = <usize>i16x8.extract_lane_u(linha, 1)
          store<u8>(a, load<u8>(a) + 1)
          a = <usize>i16x8.extract_lane_u(linha, 2)
          store<u8>(a, load<u8>(a) + 1)
          a = <usize>i16x8.extract_lane_u(linha, 3)
          store<u8>(a, load<u8>(a) + 1)
          a = <usize>i16x8.extract_lane_u(linha, 4)
          store<u8>(a, load<u8>(a) + 1)
          a = <usize>i16x8.extract_lane_u(linha, 5)
          store<u8>(a, load<u8>(a) + 1)
          a = <usize>i16x8.extract_lane_u(linha, 6)
          store<u8>(a, load<u8>(a) + 1)
          a = <usize>i16x8.extract_lane_u(linha, 7)
          store<u8>(a, load<u8>(a) + 1)
        }
        for (; q < ultimo; q++, p += 2, c++) {
          const v = min(max((<i32>load<i16>(p) - e) / 64 + 1, 0), CAIXAS + 1)
          menor = min(menor, v)
          maior = max(maior, v)
          store<u8>(c + v * LOTE, load<u8>(c + v * LOTE) + 1)
        }
      }
      for (let b = 0; b < 8; b++) {
        menor = min(menor, <i32>load<i16>(guardar(menores) + (b << 1)))
        maior = max(maior, <i32>load<i16>(guardar(maiores) + (b << 1)))
      }
      if (menor <= maior) somarGrupo(menor, maior)
    }
    memory.copy(saida + (<usize>(ini - de) << 1), totais, <usize>(fim - ini) << 1)
  }
}

const rascunho: usize = totais + 2 * 128
function guardar(v: v128): usize {
  v128.store(rascunho, v)
  return rascunho
}

/**
 * Quanto cada um dos `n` quadros passa do maior vizinho: os `janela` quadros que terminam de um lado
 * e começam do outro, até `alcance` de distância. `x` (i16) traz `alcance` quadros a mais em cada
 * ponta. `copia` é do tamanho de `x` e se perde.
 */
export function destacar(
  x: usize,
  n: i32,
  alcance: i32,
  janela: i32,
  copia: usize,
  saida: usize,
): void {
  const total = n + 2 * alcance
  memory.copy(copia, x, <usize>total << 1)
  // O maior de cada janela que começa em i, por dobras: 1, 2, 4...
  let feito = 1
  while (feito < janela) {
    const passo = min(feito, janela - feito)
    const longe = <usize>passo << 1
    let i = 0
    let p = copia
    for (; i + 8 <= total - passo; i += 8, p += 16)
      v128.store(p, i16x8.max_s(v128.load(p), v128.load(p + longe)))
    for (; i < total - passo; i++, p += 2)
      store<i16>(p, max(load<i16>(p), load<i16>(p + longe)))
    feito += passo
  }
  const meio = <usize>alcance << 1
  const depois = <usize>(2 * alcance - janela + 1) << 1
  let i = 0
  let p: usize = 0
  for (; i + 8 <= n; i += 8, p += 16) {
    const vizinho = i16x8.max_s(v128.load(copia + p), v128.load(copia + p + depois))
    v128.store(saida + p, i16x8.sub(v128.load(x + p + meio), vizinho))
  }
  for (; i < n; i++, p += 2) {
    const vizinho = max(load<i16>(copia + p), load<i16>(copia + p + depois))
    store<i16>(saida + p, load<i16>(x + p + meio) - vizinho)
  }
}
