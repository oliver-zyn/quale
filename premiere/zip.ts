import { crc32, deflateRawSync } from 'node:zlib'

/** 1º de janeiro de 1980, a data mais antiga do formato: o mesmo conteúdo dá sempre o mesmo zip. */
const DATA = 0x0021
/** Os nomes estão em UTF-8. */
const UTF8 = 0x0800
const COMPRIMIDO = 8
const VERSAO = 20

/** Os nomes usam `/`. */
export function fazerZip(arquivos: Record<string, Uint8Array | string>): Buffer {
  const partes: Buffer[] = []
  const indice: Buffer[] = []
  let posicao = 0
  for (const [caminho, conteudo] of Object.entries(arquivos)) {
    const dados = Buffer.from(conteudo as Uint8Array)
    const nome = Buffer.from(caminho)
    const curto = deflateRawSync(dados, { level: 9 })
    // Os campos que o cabeçalho de cada arquivo e o índice do fim têm em comum.
    const comum = Buffer.alloc(26)
    comum.writeUInt16LE(VERSAO, 0)
    comum.writeUInt16LE(UTF8, 2)
    comum.writeUInt16LE(COMPRIMIDO, 4)
    comum.writeUInt16LE(DATA, 8)
    comum.writeUInt32LE(crc32(dados), 10)
    comum.writeUInt32LE(curto.length, 14)
    comum.writeUInt32LE(dados.length, 18)
    comum.writeUInt16LE(nome.length, 22)
    partes.push(Buffer.from('PK\x03\x04', 'latin1'), comum, nome, curto)
    const resto = Buffer.alloc(14)
    resto.writeUInt32LE(posicao, 10)
    const versao = Buffer.alloc(2)
    versao.writeUInt16LE(VERSAO)
    indice.push(Buffer.from('PK\x01\x02', 'latin1'), versao, comum, resto, nome)
    posicao += 4 + comum.length + nome.length + curto.length
  }
  const total = Buffer.concat(indice)
  const fim = Buffer.alloc(22)
  fim.write('PK\x05\x06', 'latin1')
  fim.writeUInt16LE(Object.keys(arquivos).length, 8)
  fim.writeUInt16LE(Object.keys(arquivos).length, 10)
  fim.writeUInt32LE(total.length, 12)
  fim.writeUInt32LE(posicao, 16)
  return Buffer.concat([...partes, total, fim])
}
