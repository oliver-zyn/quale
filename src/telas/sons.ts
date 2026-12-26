import type { SomAchado, Trecho } from '../busca/contrato.ts'
import { MESMO_COMECO } from '../busca/contrato.ts'
import { somSeguro } from '../lista/sons.ts'
import { prende } from '../util/numeros.ts'

/** Um som na lista do vídeo. "Sem nome" é sempre uma marca feita pela pessoa. */
export type SomNaTela =
  | {
      id: string
      instante: number
      estado: 'certo' | 'talvez'
      nome: string
      pagina: string
      /** Segundos, pelo que se sabe do som. */
      dura?: number
      /** A pessoa escolheu ou confirmou este nome: a busca não mexe mais nele. */
      decidido?: true
    }
  | { id: string; instante: number; estado: 'semnome'; trecho: Trecho }

export type SomComNome = Extract<SomNaTela, { nome: string }>

export const nomeNaTela = (som: SomNaTela) =>
  som.estado === 'semnome' ? 'Sem nome, pedido copiado' : som.nome

let ultimo = 0
export const novoId = () => `s${++ultimo}`

/** Um som vindo da busca. Sem nome ou sem link https, ele não entra na tela. */
export function doAchado(achado: SomAchado): SomComNome | null {
  const { id, instante, dura, certeza, ...resto } = achado
  const som = somSeguro(resto)
  return som && { id, instante, dura, estado: certeza, ...som }
}

export const porInstante = (sons: SomNaTela[]) => sons.toSorted((a, b) => a.instante - b.instante)

/** Põe na tela a lista nova da busca, sem desfazer o que a pessoa decidiu enquanto ela corria. */
export function atualizar(sons: SomNaTela[], achados: SomAchado[]): SomNaTela[] {
  const dela = sons.filter((s) => s.estado === 'semnome' || s.decidido)
  const novos = achados.map(doAchado).filter((s) => s !== null)
  const repete = (n: SomComNome) =>
    dela.some(
      (s) =>
        s.id === n.id ||
        (s.estado !== 'semnome' && Math.abs(s.instante - n.instante) < MESMO_COMECO),
    )
  return porInstante([...dela, ...novos.filter((n) => !repete(n))])
}

/**
 * A lista de antes de uma troca: `id` é o som que entrou ou saiu, e `antes`, o que havia no lugar.
 * `achados` é a lista da busca que chegou depois da troca, se chegou: o que a escolha segurou volta.
 */
export function destrocar(
  sons: SomNaTela[],
  id: string,
  antes: SomNaTela | undefined,
  achados?: SomAchado[],
): SomNaTela[] {
  const voltou = porInstante([...sons.filter((s) => s.id !== id), ...(antes ? [antes] : [])])
  return achados ? atualizar(voltou, achados) : voltou
}

/** A parte do vídeo que é do som. Sem saber quanto ele dura, um pouco mais do que os mais curtos. */
export function pedacoDoSom(som: SomNaTela): Trecho {
  if (som.estado === 'semnome') return som.trecho
  return { ini: som.instante, fim: som.instante + (som.dura ?? 0.6) }
}

/** Menos do que isto não dá para reconhecer de ouvido. */
const MINIMO_PARA_OUVIR = 0.9
const FOLGA_NO_FIM = 0.3
/** O que toca quando a pessoa aperta o som. Um som no último instante do vídeo toca o fim dele. */
export function paraOuvir(som: SomNaTela, duracao: number): Trecho {
  const { ini, fim } = pedacoDoSom(som)
  return {
    ini: Math.max(0, Math.min(ini, duracao - FOLGA_NO_FIM)),
    fim: Math.min(duracao, Math.max(fim, ini + MINIMO_PARA_OUVIR) + FOLGA_NO_FIM),
  }
}

/** O som da vez: o que a pessoa escolheu ou, com o vídeo andando, o último que já começou. */
export const somDaVez = (sons: SomNaTela[], escolhido: string | null, t: number) =>
  sons.find((s) => s.id === escolhido) ??
  sons.findLast((s) => s.instante <= t + 0.001) ??
  sons[0]

/** Segundos em volta do som em que a lupa ainda fala dele. */
const ANTES = 0.1
const DEPOIS = 1
/** O som está soando no instante `t`, ou acabou há pouco. Longe dele, a lupa mostra só a onda. */
export function soando(som: SomNaTela, t: number) {
  const { ini, fim } = pedacoDoSom(som)
  return t >= ini - ANTES && t <= Math.max(fim, ini + MINIMO_PARA_OUVIR) + DEPOIS
}

/** A partir de quantas vezes um som ocupa uma linha só da lista. */
export const JUNTA = 3
/** Todas as vezes do mesmo som, contando esta. */
export const vezesDe = (sons: SomNaTela[], som: SomNaTela): SomNaTela[] =>
  som.estado === 'semnome'
    ? [som]
    : sons.filter((s) => s.estado !== 'semnome' && s.pagina === som.pagina)

/** As linhas da lista. O som repetido fica todo na linha da primeira vez dele. */
export function emLinhas(sons: SomNaTela[]): SomNaTela[][] {
  const vezes = new Map<string, SomNaTela[]>()
  for (const s of sons)
    if (s.estado !== 'semnome') vezes.set(s.pagina, [...(vezes.get(s.pagina) ?? []), s])
  return sons.flatMap((s) => {
    const todas = s.estado === 'semnome' ? [s] : vezes.get(s.pagina)!
    if (todas.length < JUNTA) return [[s]]
    return todas[0] === s ? [todas] : []
  })
}

/** Quem fica escolhido quando o som `id` sai da lista. */
export function vizinho(sons: SomNaTela[], id: string): string | null {
  const i = sons.findIndex((s) => s.id === id)
  return (sons[i + 1] ?? sons[i - 1])?.id ?? null
}

/** De perto, a onda mostra o som e um pouco do que há em volta. */
export function janelaDoSom(som: SomNaTela, duracao: number): Trecho {
  const { ini, fim } = pedacoDoSom(som)
  const dura = fim - ini
  const largura = Math.min(duracao, Math.max(3.2, dura * 1.9))
  const de = prende(ini - (largura - dura) * 0.42, 0, duracao - largura)
  return { ini: de, fim: de + largura }
}

/** Quanto do vídeo cabe na lupa longe dos sons: 4 s num curto, até 1 minuto num longo. */
export const larguraDaPagina = (duracao: number) =>
  Math.min(duracao, prende(Math.round(duracao / 16), 4, 60))
/** Longe dos sons, a lupa anda de página em página: assim a onda não corre debaixo do dedo. */
export function paginaDe(t: number, duracao: number): Trecho {
  const largura = larguraDaPagina(duracao)
  const ini = prende(Math.floor(t / largura) * largura, 0, duracao - largura)
  return { ini, fim: ini + largura }
}

/** Segundos. Daqui em diante, a onda inteira é larga demais para o dedo acertar um som. */
export const LONGO = 180
/** Os minutos de um vídeo longo. Só alguns levam a hora, para ela caber até no celular. */
export function minutosDe(duracao: number): { t: number; comHora: boolean }[] {
  if (duracao < LONGO) return []
  const passo = duracao <= 300 ? 1 : duracao <= 480 ? 2 : duracao <= 1200 ? 5 : 10
  return Array.from({ length: Math.ceil(duracao / 60) - 1 }, (_, i) => ({
    t: (i + 1) * 60,
    comHora: (i + 1) % passo === 0,
  }))
}

/** A onda mostra ao menos estes segundos em volta do trecho. */
const PERTO = 5
const FOLGA_DA_JANELA = 0.25
/**
 * Que parte do vídeo a onda mostra com um trecho aberto: de perto, o dedo acerta as pontas. A janela
 * de antes fica, se o trecho ainda cabe nela com folga.
 */
export function janelaDoTrecho({ ini, fim }: Trecho, duracao: number, antes?: Trecho): Trecho {
  const cabe = (de: number, ate: number) =>
    (ini >= de + FOLGA_DA_JANELA || de <= 0) && (fim <= ate - FOLGA_DA_JANELA || ate >= duracao)
  if (antes && cabe(antes.ini, antes.fim)) return antes
  const largura = Math.min(duracao, Math.max(PERTO, (fim - ini) * 2.4))
  const de = prende((ini + fim - largura) / 2, 0, duracao - largura)
  return { ini: de, fim: de + largura }
}

const MINIMO_DO_TRECHO = 0.3

/** Põe as pontas em ordem, dentro do vídeo e a pelo menos 0,3 s uma da outra. */
export function ajustarTrecho(a: number, b: number, duracao: number): Trecho {
  const fim = Math.min(duracao, Math.max(a, b, Math.min(a, b) + MINIMO_DO_TRECHO))
  return { ini: Math.max(0, Math.min(a, b, fim - MINIMO_DO_TRECHO)), fim }
}
