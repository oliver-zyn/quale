import { MAX_PONTOS } from './casador.ts'
import type { SomDoCatalogo } from './contrato.ts'
import { PARAMETROS as P } from './parametros.ts'

/** Os pontos do espectro em que o som mais se destaca, em até 1,2 s, em ordem de faixa. */
export interface Molde {
  faixa: Uint8Array
  quadro: Uint8Array
  db: Float32Array
  /** Onde começam o segundo e o terceiro grupo de frequência. */
  cortes: readonly [number, number]
}

export interface Impressao extends SomDoCatalogo {
  a: Molde
  b: Molde
  /** Quadros entre o começo do molde `a` e o do molde `b`. */
  distancia: number
  /** Quadros entre o começo do som e o do molde `a`. */
  inicio: number
  /** Se vale a regra do som sustentado. Estática, chuva e batida grave casam com qualquer coisa. */
  sustentado: boolean
}

export interface Catalogo {
  sons: Impressao[]
  /** O som que dá nome ao bipe de censura, achado por uma regra própria. */
  bipe: number | null
}

interface Cabecalho {
  versao: number
  taxa: number
  salto: number
  janela: number
  faixas: number
  freqMin: number
  freqMax: number
  passoVolume: number
  bipe: number | null
  sons: [nome: string, pagina: string][]
  distancias: number[]
  inicios: number[]
  pisos: number[]
  semCru: number[]
}

const VERSAO = 2

async function descomprimir(dados: ArrayBuffer): Promise<ArrayBuffer> {
  const gzip = new Uint8Array(dados, 0, Math.min(2, dados.byteLength))
  if (gzip[0] !== 0x1f || gzip[1] !== 0x8b) return dados
  const aberto = new Blob([dados]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new Response(aberto).arrayBuffer()
}

/** Três grupos do mesmo tamanho, sem separar pontos da mesma faixa. */
export function cortar(faixa: Uint8Array): [number, number] {
  const n = faixa.length
  const inicioDa = (i: number) => faixa.indexOf(faixa[i]!)
  return n ? [inicioDa(Math.floor(n / 3)), inicioDa(Math.floor((2 * n) / 3))] : [0, 0]
}

/**
 * Lê o arquivo das impressões digitais, com ou sem o gzip (alguns servidores já o tiram). O formato:
 * o tamanho do cabeçalho em 4 bytes, o cabeçalho em JSON e os moldes, dois por som, com cada coluna
 * inteira: pontos por faixa, quadros (a diferença dentro da faixa) e volumes (acima do piso).
 */
export async function lerCatalogo(arquivo: ArrayBuffer): Promise<Catalogo> {
  const dados = await descomprimir(arquivo)
  const tamanho = new DataView(dados).getUint32(0, true)
  const texto = new TextDecoder().decode(new Uint8Array(dados, 4, tamanho))
  const c = JSON.parse(texto) as Cabecalho
  if (c.versao !== VERSAO)
    throw new Error(`Catálogo na versão ${c.versao}; esta busca lê a ${VERSAO}.`)
  for (const k of ['taxa', 'salto', 'janela', 'faixas', 'freqMin', 'freqMax'] as const)
    if (c[k] !== P[k]) throw new Error(`Catálogo feito com ${k} ${c[k]}; a busca usa ${P[k]}.`)

  const corpo = new Uint8Array(dados, 4 + tamanho)
  const nMoldes = 2 * c.sons.length
  const contagens = corpo.subarray(0, nMoldes * P.faixas)
  const total = contagens.reduce((s, v) => s + v, 0)
  if (corpo.length !== contagens.length + 2 * total) throw new Error('Catálogo incompleto.')
  const quadros = corpo.subarray(contagens.length, contagens.length + total)
  const volumes = corpo.subarray(contagens.length + total)

  let p = 0
  const moldes = Array.from({ length: nMoldes }, (_, m): Molde => {
    const porFaixa = contagens.subarray(m * P.faixas, (m + 1) * P.faixas)
    const n = porFaixa.reduce((s, v) => s + v, 0)
    if (n > MAX_PONTOS) throw new Error(`Molde com ${n} pontos; cabem ${MAX_PONTOS}.`)
    const faixa = new Uint8Array(n)
    const quadro = new Uint8Array(n)
    const db = new Float32Array(n)
    let i = 0
    porFaixa.forEach((quantos, f) => {
      for (let j = 0, t = 0; j < quantos; j++, i++, p++) {
        t += quadros[p]!
        faixa[i] = f
        quadro[i] = t
        db[i] = (volumes[p]! + c.pisos[m]!) * c.passoVolume
      }
    })
    return { faixa, quadro, db, cortes: cortar(faixa) }
  })
  const semCru = new Set(c.semCru)
  const sons = c.sons.map(([nome, pagina], k) => ({
    nome,
    pagina,
    a: moldes[2 * k]!,
    b: moldes[2 * k + 1]!,
    distancia: c.distancias[k]!,
    inicio: c.inicios[k]!,
    sustentado: !semCru.has(k),
  }))
  return { sons, bipe: c.bipe }
}
