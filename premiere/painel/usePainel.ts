import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Busca, SomAchado } from '../../src/busca/contrato.ts'
import { plural } from '../../src/util/texto.ts'
import type { Adobe } from '../adobe.ts'
import { ErroDoPainel } from '../adobe.ts'
import { type Clipe, umClipe } from '../clipe.ts'
import { foraDoLugar, novosMarcadores, type SomNaLinha, soOsNossos } from '../marcadores.ts'
import { type Andamento, criarProcura } from '../procura.ts'
import { naLinhaDoTempo } from '../tempo.ts'
import { explicar, motivoTecnico } from './frases.ts'

export interface Recado {
  texto: string
  erro: boolean
  /** Para copiar e mandar a quem cuida do painel. */
  motivo?: string
}
interface Achados {
  clipe: Clipe
  /** Os do arquivo inteiro. */
  sons: SomAchado[]
}

/** Os sons que o clipe usa, no lugar em que tocam na linha do tempo. */
function sonsDoClipe({ clipe, sons }: Achados): SomNaLinha[] {
  const converter = naLinhaDoTempo(clipe.corte)
  return sons
    .flatMap((som) => {
      const segundo = converter(som.instante)
      return segundo === null ? [] : [{ ...som, segundo }]
    })
    .toSorted((a, b) => a.segundo - b.segundo)
}

export const FASES = { lendo: 'Lendo o som do clipe', comparando: 'Comparando com o catálogo' }

const marcadores = (n: number) => plural(n, 'marcador', 'marcadores')

export function usePainel(adobe: Adobe, busca: Busca) {
  const procurarNoArquivo = useMemo(() => criarProcura(adobe, busca), [adobe, busca])
  const [achados, setAchados] = useState<Achados | null>(null)
  const [escolhidos, setEscolhidos] = useState<ReadonlySet<string>>(new Set())
  const [andamento, setAndamento] = useState<Andamento | null>(null)
  const [recado, setRecado] = useState<Recado | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const procura = useRef<AbortController | null>(null)
  // O estado só muda na tela seguinte: dois cliques seguidos passariam os dois por ele.
  const trabalhando = useRef(false)
  /** Onde se está, para o motivo de um erro inesperado. */
  const etapa = useRef('')
  const arquivo = useRef('')
  useEffect(() => () => procura.current?.abort(), [])

  const sons = useMemo(() => (achados ? sonsDoClipe(achados) : []), [achados])
  const dizer = (texto: string, erro = false) => setRecado({ texto, erro })
  const dizerErro = (e: unknown, onde = etapa.current) =>
    setRecado({ texto: explicar(e), erro: true, motivo: motivoTecnico(e, onde, arquivo.current) })

  /** Uma coisa por vez, dizendo qual: os botões esperam. O que falha vira um recado. */
  const fazer = async (qual: string, acao: () => Promise<void>) => {
    if (trabalhando.current) return
    trabalhando.current = true
    setOcupado(true)
    etapa.current = qual
    dizer(qual)
    try {
      await acao()
    } catch (e) {
      dizerErro(e)
    } finally {
      trabalhando.current = false
      setOcupado(false)
    }
  }

  const procurar = () =>
    fazer('Lendo a seleção…', async () => {
      const controle = new AbortController()
      procura.current = controle
      const { signal } = controle
      try {
        const clipe = umClipe(await adobe.selecionados())
        arquivo.current = clipe.caminho
        // Antes da espera: um clipe que não dá para marcar é recusado na hora.
        naLinhaDoTempo(clipe.corte)
        signal.throwIfAborted()
        setRecado(null)
        etapa.current = 'Abrindo o arquivo'
        setAndamento({ fase: 'lendo', parte: 0 })
        const sons = await procurarNoArquivo(clipe.caminho, signal, (a) => {
          etapa.current = `${FASES[a.fase]}, ${Math.round(a.parte * 100)}%`
          if (!signal.aborted) setAndamento(a)
        })
        signal.throwIfAborted()
        etapa.current = 'Montando a lista'
        const novos = { clipe, sons }
        setAchados(novos)
        const certos = sonsDoClipe(novos).filter((s) => s.certeza === 'certo')
        setEscolhidos(new Set(certos.map((s) => s.id)))
      } catch (e) {
        if (!signal.aborted) throw e
        dizer('Busca cancelada.')
      } finally {
        procura.current = null
        setAndamento(null)
      }
    })

  const criar = () =>
    fazer('Criando os marcadores…', async () => {
      if (!achados) return
      // O clipe pode ter andado ou sido cortado depois da busca: vale onde ele está agora.
      const { sequencia, ids } = achados.clipe
      const selecao = await adobe.deNovo(sequencia, ids)
      if (!selecao.itens.length) throw new ErroDoPainel('clipe-sumiu')
      const clipe = umClipe(selecao)
      const agora = { clipe, sons: achados.sons }
      const todos = sonsDoClipe(agora)
      setAchados(agora)
      const existentes = await adobe.marcadores(sequencia)
      const querem = todos.filter((s) => escolhidos.has(s.id))
      const novos = novosMarcadores(querem, existentes)
      const criados = novos.length ? await adobe.criarMarcadores(sequencia, novos) : 0
      const repetidos = querem.length - novos.length
      const paginas = new Set(achados.sons.map((s) => s.pagina))
      const soltos = foraDoLugar(todos, paginas, clipe.corte, existentes).length
      const falhas = novos.length - criados
      dizer(
        [
          criados
            ? `${marcadores(criados)} ${criados === 1 ? 'criado' : 'criados'}.`
            : 'Nenhum marcador novo.',
          repetidos ? `${repetidos} já ${repetidos === 1 ? 'existia' : 'existiam'}.` : '',
          falhas ? `O Premiere recusou ${falhas}. Tente de novo.` : '',
          soltos
            ? `Há ${marcadores(soltos)} do Qualé no lugar antigo do clipe. Para acertar, tire os marcadores do Qualé e crie de novo.`
            : '',
        ]
          .filter(Boolean)
          .join(' '),
        falhas > 0,
      )
    })

  const tirar = () =>
    fazer('Tirando os marcadores…', async () => {
      const sequencia = (await adobe.selecionados()).sequencia
      const nossos = soOsNossos(await adobe.marcadores(sequencia))
      if (!nossos.length) return dizer('Não há marcadores do Qualé nesta sequência.')
      const n = await adobe.apagarMarcadores(sequencia, nossos)
      dizer(`${marcadores(n)} do Qualé ${n === 1 ? 'tirado' : 'tirados'} desta sequência.`)
    })

  const irAte = async (som: SomNaLinha) => {
    try {
      if (achados) await adobe.irPara(achados.clipe.sequencia, som.segundo)
    } catch (e) {
      dizerErro(e, 'Levando a agulha')
    }
  }

  const escolher = useCallback((id: string, sim: boolean) => {
    setEscolhidos((antes) => {
      const depois = new Set(antes)
      if (sim) depois.add(id)
      else depois.delete(id)
      return depois
    })
  }, [])

  return {
    /** `null` antes da primeira busca. */
    sons: achados ? sons : null,
    /** Sons que o arquivo tem em partes que o clipe não usa. */
    foraDoClipe: achados ? achados.sons.length - sons.length : 0,
    /** Abaixo de 100%, a conta do instante nunca foi vista no Premiere. */
    lento: !!achados && achados.clipe.corte.velocidade < 1,
    escolhidos,
    quantos: sons.filter((s) => escolhidos.has(s.id)).length,
    andamento,
    recado,
    ocupado,
    procurar,
    cancelar: () => procura.current?.abort(new DOMException('Cancelado.', 'AbortError')),
    criar,
    tirar,
    irAte,
    abrirPagina: (som: SomNaLinha) => adobe.abrirPagina(som.pagina),
    escolher,
  }
}
