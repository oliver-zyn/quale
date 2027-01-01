import { inflateRawSync } from 'node:zlib'
import { expect, test } from 'vitest'
import { fazerZip } from '../../../premiere/zip.ts'

test('o zip guarda os nomes e os conteúdos', () => {
  const arquivos = { 'leia.txt': 'Qualé', 'pasta/dados.bin': new Uint8Array([0, 255, 7]) }
  const zip = fazerZip(arquivos)
  const fim = zip.length - 22
  expect(zip.readUInt32LE(fim)).toBe(0x06054b50)
  expect(zip.readUInt16LE(fim + 10)).toBe(2)
  let em = zip.readUInt32LE(fim + 16)
  for (const [nome, conteudo] of Object.entries(arquivos)) {
    expect(zip.readUInt32LE(em)).toBe(0x02014b50)
    const nomeAte = em + 46 + zip.readUInt16LE(em + 28)
    expect(zip.toString('utf8', em + 46, nomeAte)).toBe(nome)
    const local = zip.readUInt32LE(em + 42)
    const de = local + 30 + zip.readUInt16LE(local + 26)
    const dados = inflateRawSync(zip.subarray(de, de + zip.readUInt32LE(em + 20)))
    expect(dados).toEqual(Buffer.from(conteudo as Uint8Array))
    em = nomeAte
  }
})
