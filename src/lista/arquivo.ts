import type { Leitura, SomSalvo } from './sons.ts'
import { escreverLista, lerLista, TAMANHO_MAXIMO } from './sons.ts'

export function baixarLista(sons: SomSalvo[], hoje = new Date()) {
  const dia = [hoje.getFullYear(), hoje.getMonth() + 1, hoje.getDate()]
    .map((n) => String(n).padStart(2, '0'))
    .join('-')
  const url = URL.createObjectURL(new Blob([escreverLista(sons)], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `meus-sons-${dia}.json`
  link.click()
  // O navegador lê o endereço depois do clique: soltar na hora cancela o download em alguns.
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

export async function abrirLista(arquivo: File): Promise<Leitura> {
  if (arquivo.size > TAMANHO_MAXIMO) return { ok: false, motivo: 'grande' }
  try {
    return lerLista(await arquivo.text())
  } catch {
    return { ok: false, motivo: 'estragado' }
  }
}
