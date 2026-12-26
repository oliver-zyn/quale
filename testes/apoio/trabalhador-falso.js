// No lugar do Web Worker da busca. O teste escreve antes um `const CASO = {...}` e troca o arquivo na
// rede (`trocarBusca`, em tela.ts). Responde ao protocolo de src/busca/mensagens.ts sem olhar o áudio.
let primeiro = false
let conhecido = false

const seguir = new Promise((r) => {
  self.seguir = r
})

async function atender(p, avisar) {
  if (p.servico === 'preparar') primeiro = p.parte === 0
  if (p.servico === 'ler') {
    // Outro vídeo aberto no mesmo teste não tem som nenhum.
    conhecido = Math.abs(p.audio.amostras.length / p.audio.taxa - CASO.duracao) < 0.5
    return { espectro: { quadros: 0, db: new Int16Array() }, bipes: [] }
  }
  if (!primeiro || !conhecido) return p.servico === 'candidatos' ? [] : undefined
  if (p.servico === 'procurar') {
    if (CASO.param) {
      avisar({ parte: 0.4, achados: CASO.achados.slice(0, CASO.param) })
      await seguir
    }
    avisar({ parte: 1, achados: CASO.achados.slice(CASO.param) })
  }
  if (p.servico === 'candidatos') {
    const { ini, fim } = p.trecho
    const noTrecho = CASO.parecidos
      .filter(({ de, ate }) => de < fim && ate > ini)
      .sort((a, b) => Math.abs(a.de - ini) - Math.abs(b.de - ini))
    return noTrecho[0]?.achados ?? []
  }
}

self.onmessage = async ({ data: p }) => {
  if (p.servico === 'cancelar') return
  const avisar = (andamento) => self.postMessage({ tipo: 'andamento', id: p.id, andamento })
  self.postMessage({ tipo: 'pronto', id: p.id, resultado: await atender(p, avisar) })
}
