/** Uma medida dos tokens, em px, para o que é desenhado por código. */
export const medida = (nome: `--${string}`) =>
  parseFloat(getComputedStyle(document.documentElement).getPropertyValue(nome))

/** Uma cor dos tokens, também para o que é desenhado por código. */
export const cor = (nome: `--${string}`) =>
  getComputedStyle(document.documentElement).getPropertyValue(nome).trim()
