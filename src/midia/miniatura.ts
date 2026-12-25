export const LARGURA = 80
export const ALTURA = 112

/** Desenha num quadro de 80 × 112 px e devolve em JPEG, ou null se não der. */
export function fazerMiniatura(desenhar: (c: CanvasRenderingContext2D) => void): string | null {
  const canvas = document.createElement('canvas')
  canvas.width = LARGURA
  canvas.height = ALTURA
  const c = canvas.getContext('2d')
  if (!c) return null
  desenhar(c)
  const imagem = canvas.toDataURL('image/jpeg', 0.8)
  return imagem.startsWith('data:image/jpeg') ? imagem : null
}
