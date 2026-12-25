/** Do grave (0) ao agudo (4). */
export type Tom = 0 | 1 | 2 | 3 | 4
export const TONS: readonly Tom[] = [0, 1, 2, 3, 4]

/** O endereço de um som em 24 bits (FNV-1a dobrado), para o arquivo não levar os endereços. */
export function resumo(pagina: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < pagina.length; i++) h = Math.imul(h ^ pagina.charCodeAt(i), 0x01000193)
  return ((h >>> 24) ^ h) & 0xffffff
}

/**
 * Lê `tons.bin`: quantos sons há em cada tom, em 2 bytes, e depois o resumo de cada um, em 3 bytes,
 * um tom depois do outro.
 */
export function lerTons(arquivo: ArrayBuffer): Map<number, Tom> {
  const dados = new DataView(arquivo)
  const quantos = TONS.map((t) => dados.getUint16(2 * t, true))
  const total = quantos.reduce((a, b) => a + b)
  if (dados.byteLength !== 2 * TONS.length + 3 * total) throw new Error('Arquivo de tons incompleto.')
  const tons = new Map<number, Tom>()
  let p = 2 * TONS.length
  for (const tom of TONS)
    for (let i = 0; i < quantos[tom]!; i++, p += 3)
      tons.set(dados.getUint16(p, true) | (dados.getUint8(p + 2) << 16), tom)
  return tons
}
