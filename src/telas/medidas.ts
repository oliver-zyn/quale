/** Onde fica o meio das letras minúsculas dentro da linha, para o fio apontar para o nome. */
export const MEIO_DA_LETRA = 0.57

/** O retângulo da primeira linha de texto, mesmo se o texto quebrar em várias. */
export function primeiraLinha(el: Element): DOMRect {
  const trecho = document.createRange()
  trecho.selectNodeContents(el)
  return trecho.getClientRects()[0] ?? el.getBoundingClientRect()
}

export const telaPequena = () => window.matchMedia('(max-width: 700px)').matches
