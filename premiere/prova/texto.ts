export const textoDoErro = (e: unknown) =>
  e instanceof Error ? `${e.name}: ${e.message}` : String(e)
