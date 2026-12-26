interface Aviso {
  texto: string
  desfazer?: () => void
  comFoco?: boolean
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

/**
 * Para quem está no teclado, leva o foco ao "Desfazer": o aviso fica no fim do código da página, longe
 * demais para chegar com o Tab antes de ele sumir. Com o mouse, não faz nada e devolve `false`.
 */
export function focarDesfazer() {
  if (!aviso?.desfazer || !document.activeElement?.matches(':focus-visible')) return false
  aviso = { ...aviso, comFoco: true }
  avisarOuvintes()
  return true
}

export function fecharAviso() {
  aviso = null
  avisarOuvintes()
}
