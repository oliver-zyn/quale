export async function copiar(texto: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(texto)
    return true
  } catch {
    // Sem permissão ou fora de https, o jeito antigo ainda costuma funcionar.
    const campo = document.createElement('textarea')
    const foco = document.activeElement
    campo.value = texto
    campo.className = 'so-leitor'
    document.body.append(campo)
    campo.select()
    let copiou = false
    try {
      copiou = document.execCommand('copy')
    } catch {}
    campo.remove()
    if (foco instanceof HTMLElement) foco.focus()
    return copiou
  }
}
