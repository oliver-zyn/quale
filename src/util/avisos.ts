interface Aviso {
  texto: string
  desfazer?: () => void
}

let aviso: Aviso | null = null
let falado = ''
const ouvintes = new Set<() => void>()
const avisarOuvintes = () => {
  for (const ouvinte of ouvintes) ouvinte()
}

export const assinarAvisos = (ouvinte: () => void) => {
  ouvintes.add(ouvinte)
  return () => void ouvintes.delete(ouvinte)
}
export const avisoAtual = () => aviso
export const faladoAtual = () => falado

/** Só para o leitor de tela, quando a própria tela já mostra o que mudou. */
export function dizer(texto: string) {
  // O leitor de tela ignora um texto igual ao anterior: o espaço no fim faz dele um texto novo.
  falado = texto === falado ? `${texto}\u00a0` : texto
  avisarOuvintes()
}

/** Mostra uma faixa por alguns segundos, com "Desfazer" se houver o que desfazer. */
export function avisar(texto: string, desfazer?: () => void) {
  aviso = { texto, desfazer }
  dizer(texto)
}

export function fecharAviso() {
  aviso = null
  avisarOuvintes()
}
