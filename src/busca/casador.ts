import type { Molde } from './catalogo.ts'
import type { Espectro } from './contrato.ts'
import { PARAMETROS as P, POR_DB } from './parametros.ts'

/** Quanto vale um ponto que concorda. Inteiro, para o desconto de 0,3 também ser. */
export const VOTO = 20
/** Pontos por molde: os votos são contados em um byte. */
export const MAX_PONTOS = 255

const PAGINA = 65_536
/** O começo da memória é dos contadores do WebAssembly. */
const LIVRE = PAGINA

interface Exportado {
  CAIXAS: WebAssembly.Global
  VOTO: WebAssembly.Global
  casar(
    db: number,
    quadros: number,
    posicoes: number,
    volumes: number,
    atrasos: number,
    corte1: number,
    corte2: number,
    pontos: number,
    de: number,
    ate: number,
    saida: number,
  ): void
  destacar(
    x: number,
    n: number,
    alcance: number,
    janela: number,
    copia: number,
    saida: number,
  ): void
}

/** O espectro de um vídeo na memória do WebAssembly, e as contas que o percorrem. */
export function criarCasador(modulo: WebAssembly.Module, quadros: number) {
  const comMargem = quadros + 2 * P.alcance
  let fim = LIVRE
  // Múltiplos de 16, para as leituras de 16 bytes não caírem em duas linhas do cache.
  const reservar = (bytes: number) => {
    const inicio = fim
    fim += Math.ceil(bytes / 16) * 16
    return inicio
  }
  const posicoes = reservar(4 * MAX_PONTOS)
  const atrasos = reservar(4 * MAX_PONTOS)
  const volumes = reservar(2 * MAX_PONTOS)
  const db = reservar(2 * P.faixas * quadros)
  const votos = reservar(2 * comMargem)
  const copia = reservar(2 * comMargem)
  const destaques = reservar(2 * quadros)

  const memory = new WebAssembly.Memory({ initial: Math.ceil(fim / PAGINA) })
  const instancia = new WebAssembly.Instance(modulo, { env: { memory } })
  const wasm = instancia.exports as unknown as Exportado
  if (wasm.CAIXAS.value !== P.caixas || wasm.VOTO.value !== VOTO)
    throw new Error('casar.wasm foi compilado com outros números. Rode npm run wasm.')
  const vPosicoes = new Int32Array(memory.buffer, posicoes, MAX_PONTOS)
  const vAtrasos = new Int32Array(memory.buffer, atrasos, MAX_PONTOS)
  const vVolumes = new Int16Array(memory.buffer, volumes, MAX_PONTOS)
  const vVotos = new Int16Array(memory.buffer, votos, comMargem)
  const vDestaques = new Int16Array(memory.buffer, destaques, quadros)

  const vDb = new Int16Array(memory.buffer, db, P.faixas * quadros)
  let silencio: ReturnType<typeof acharSilencio> | undefined
  // Um som pede uns 3 MB de rascunho num vídeo de 30 min. Criar tudo de novo a cada som encheria a
  // memória antes de o navegador limpar.
  const inteiros = Array.from({ length: 4 }, () => new Int16Array(quadros))
  const quebrados = Array.from({ length: 3 }, () => new Float32Array(quadros))

  return {
    quadros,
    /** `db[faixa * quadros + quadro]`, em 1/64 dB. */
    db: vDb,
    /** Só depois de `db` pronto. */
    silencio: () => (silencio ??= acharSilencio(vDb, quadros)),

    /** Vetores para reaproveitar de som em som. */
    rascunho: { inteiros, quebrados },

    /**
     * Para cada quadro de `de` a `ate`, quantos pontos do molde concordam, em `VOTO`s. Cada um dos
     * três grupos de frequência acha o seu volume: a melhor diferença entre o vídeo e o molde, em
     * três caixas vizinhas de 1 dB. Onde a fala ou a música cobre o som, o ponto só deixa de votar;
     * onde o vídeo está mais baixo do que o som, ele desconta 0,3.
     * O resultado vale até a próxima chamada.
     */
    casar(m: Molde, de = 0, ate = quadros): Int16Array {
      const n = m.db.length
      for (let i = 0; i < n; i++) {
        vPosicoes[i] = m.faixa[i]! * quadros + m.quadro[i]!
        vAtrasos[i] = m.quadro[i]!
        vVolumes[i] = Math.round((m.db[i]! - P.caixas / 2) * POR_DB)
      }
      const [corte1, corte2] = m.cortes
      const saida = votos + 2 * P.alcance
      wasm.casar(db, quadros, posicoes, volumes, atrasos, corte1, corte2, n, de, ate, saida)
      return vVotos.subarray(P.alcance, P.alcance + ate - de)
    },

    /**
     * Quanto cada quadro dos últimos votos se destaca dos vizinhos (0,06 a 0,6 s): som de verdade
     * casa num ponto só; som estourado casa em todos. Pula os primeiros `antes` quadros e olha os
     * `n` seguintes. Fora dos `total` quadros que foram calculados, o vizinho vale `fora`.
     */
    destacar(antes: number, n: number, total: number, fora: number): Int16Array {
      vVotos.fill(fora, 0, P.alcance)
      vVotos.fill(fora, P.alcance + total, Math.min(comMargem, total + 2 * P.alcance))
      wasm.destacar(votos + 2 * antes, n, P.alcance, P.vizinhanca, copia, destaques)
      return vDestaques.subarray(0, n)
    },
  }
}

/**
 * Em quais quadros um molde que comece ali ouve alguma coisa. O silêncio comprido não entra na conta
 * do que o vídeo costuma dar: nele todo voto é igual, e qualquer fala pareceria um achado.
 */
function acharSilencio(db: Int16Array, quadros: number) {
  const volume = new Int16Array(quadros).fill(-32_768)
  for (let i = 0; i < db.length; i++) {
    const q = i % quadros
    if (db[i]! > volume[q]!) volume[q] = db[i]!
  }
  const alto = volume.reduce((a, b) => Math.max(a, b), -32_768)
  const limite = Math.max(P.silencio, alto / POR_DB - P.vaoDoSilencio) * POR_DB
  const ouve = new Uint8Array(quadros)
  let quantos = 0
  for (let q = quadros - 1, ultimo = Infinity; q >= 0; q--) {
    if (volume[q]! > limite) ultimo = q
    if (ultimo - q >= P.quadrosDoMolde) continue
    ouve[q] = 1
    quantos++
  }
  return { ouve, quantos }
}

export type Casador = ReturnType<typeof criarCasador>

/** Um casador já com o espectro do vídeo. */
export function abrirCasador(modulo: WebAssembly.Module, { quadros, db }: Espectro): Casador {
  const casador = criarCasador(modulo, quadros)
  casador.db.set(db)
  return casador
}
