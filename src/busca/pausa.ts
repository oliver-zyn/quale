const canal = new MessageChannel()
const espera: (() => void)[] = []
canal.port1.onmessage = () => espera.shift()?.()

/**
 * Deixa o Web Worker atender o que chegou antes de continuar. Um setTimeout custaria 4 ms por vez, e
 * até um minuto com a aba escondida.
 */
export const pausa = () =>
  new Promise<void>((ok) => {
    espera.push(ok)
    canal.port2.postMessage(0)
  })
