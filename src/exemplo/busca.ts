import type { Busca, SomAchado } from '../busca/contrato.ts'
import { MAXIMO_DE_CANDIDATOS } from '../busca/contrato.ts'
import type { Roteiro } from './roteiro.ts'

/** Responde o que está no roteiro, no ritmo de quem varre o vídeo. Não olha para o áudio. */
export function buscaDeExemplo(roteiro: Roteiro): Busca {
  const duracao = roteiro.cenas.reduce((soma, c) => soma + c.dur, 0)
  return {
    procurar: (_audio, { sinal, aoAndar, aoAchar }) =>
      new Promise((resolver, rejeitar) => {
        const demora = 4200 + duracao * 45
        const comeco = performance.now()
        const faltam = roteiro.eventos.filter((e) => e.som)
        const achados: SomAchado[] = []
        let quadro = 0
        const passo = () => {
          const fracao = Math.min(1, (performance.now() - comeco) / demora)
          aoAndar(fracao)
          const antes = achados.length
          while (faltam[0] && (faltam[0].t + 0.3 <= fracao * duracao || fracao === 1)) {
            const { t, dur, som, certeza } = faltam.shift()!
            achados.push({ ...som!, id: `${t}`, instante: t, dura: dur, certeza: certeza ?? 'certo' })
          }
          if (achados.length > antes) aoAchar([...achados])
          if (fracao === 1) resolver()
          else quadro = requestAnimationFrame(passo)
        }
        sinal.addEventListener('abort', () => {
          cancelAnimationFrame(quadro)
          rejeitar(sinal.reason)
        })
        quadro = requestAnimationFrame(passo)
      }),
    async candidatos(_audio, { ini, fim }) {
      const tocaNoTrecho = roteiro.eventos
        .filter((e) => e.t < fim && e.t + Math.min(e.dur, 1) > ini)
        .sort((a, b) => Math.abs(a.t - ini) - Math.abs(b.t - ini))[0]
      if (!tocaNoTrecho) return []
      const { parecidos } = roteiro
      return (parecidos[tocaNoTrecho.tipo] ?? parecidos.outro).slice(0, MAXIMO_DE_CANDIDATOS)
    },
  }
}
