export const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`

/** 0:07,9 */
export function tempo(segundos: number) {
  const t = Math.max(0, Math.round(segundos * 10) / 10)
  const resto = (t % 60).toFixed(1).padStart(4, '0').replace('.', ',')
  return `${Math.floor(t / 60)}:${resto}`
}

/** 0:07. Arredonda como `tempo`: a lista e a lupa mostram o mesmo segundo. */
export function tempoCurto(segundos: number) {
  const t = Math.floor(Math.round(segundos * 10) / 10)
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`
}

/** Sem acento e em minúsculas, para comparar o que a pessoa digita. */
export const simples = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
