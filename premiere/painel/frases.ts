import { LIMITE_GB, LIMITE_MINUTOS } from '../../src/midia/limites.ts'
import type { Motivo } from '../adobe.ts'
import { ErroDoPainel } from '../adobe.ts'

const FRASES: Record<Motivo, string> = {
  'sem-projeto': 'Abra um projeto no Premiere e tente de novo.',
  'sem-sequencia': 'Abra uma sequência na linha do tempo e tente de novo.',
  'outra-sequencia': 'A sequência aberta agora é outra. Volte para a do clipe ou procure de novo.',
  'sem-clipe': 'Selecione um clipe na linha do tempo e tente de novo.',
  'varios-clipes': 'Há mais de um clipe selecionado. Deixe só um e tente de novo.',
  'clipe-sumiu': 'O clipe saiu da linha do tempo. Selecione outro e procure de novo.',
  'sem-arquivo':
    'Este item não tem um arquivo de vídeo que dê para ler. Selecione um clipe de vídeo ou religue a mídia.',
  sequencia: 'Este clipe é uma sequência. Abra-a e selecione o vídeo que está dentro dela.',
  composto: 'Este clipe é multicâmera ou mesclado. Selecione o vídeo original dele.',
  invertido: 'Este clipe está invertido, e os sons tocam ao contrário. Desfaça a inversão.',
  velocidade:
    'Não dá para saber o lugar de cada som com a velocidade deste clipe. Volte para 100% e tente de novo.',
  formato: 'Este arquivo não é MP4, MOV nem WebM. Exporte o vídeo em MP4 e use-o no lugar.',
  'sem-audio': 'Este clipe não tem som. Selecione um clipe com áudio.',
  'audio-ilegivel': 'Não dá para ler o som deste arquivo. Exporte o vídeo em MP4 e use-o no lugar.',
  ilegivel: 'O arquivo do clipe não abriu. Confira se ele ainda está no lugar e tente de novo.',
  tamanho: `O arquivo do clipe passa de ${LIMITE_GB} GB, o máximo. Exporte só o pedaço que interessa.`,
  duracao: `O arquivo do clipe passa de ${LIMITE_MINUTOS} minutos, o máximo, mesmo que o clipe use só um pedaço. Exporte esse pedaço e use-o no lugar.`,
}

export const explicar = (e: unknown) =>
  e instanceof ErroDoPainel
    ? FRASES[e.motivo]
    : 'Algo deu errado. Copie o motivo abaixo e mande para quem cuida do Qualé.'

/** Mais do que isto não ajuda. */
const MAXIMO = 900

/** O texto vai para outra pessoa: sai sem nome nem pasta dos arquivos de quem usa. */
export function semCaminhos(texto: string, arquivo = ''): string {
  const nome = arquivo.split(/[\\/]/).pop()!
  const conhecidos = [arquivo, JSON.stringify(arquivo).slice(1, -1), nome, encodeURIComponent(nome)]
  return conhecidos
    .filter(Boolean)
    .reduce((s, c) => s.replaceAll(c, '…'), texto)
    .replace(/file:\/\/\S*\/(painel\.html)/g, '$1')
    .replace(/(?:\b[a-z]:|\\|file:\/)[\\/][^"'\n]*/gi, '…')
    .slice(0, MAXIMO)
}

/** O que dizer a quem cuida do painel sobre um erro que a tela não sabe explicar. */
export function motivoTecnico(e: unknown, etapa: string, arquivo?: string): string | undefined {
  if (e instanceof ErroDoPainel) return undefined
  const erro =
    e instanceof Error ? `${e}\n${e.stack?.replace(String(e), '').trim() ?? ''}` : String(e)
  const navegador = /Chrome\/[\d.]+/.exec(navigator.userAgent)?.[0]
  const cabeca = `Painel do Qualé ${import.meta.env.VITE_VERSAO}, ${navegador}\nEtapa: ${etapa}`
  return semCaminhos(`${cabeca}\n${erro}`, arquivo)
}
