import { useCallback, useRef, useState } from 'react'
import type { Busca, SomAchado, SomDoCatalogo, Trecho } from '../busca/contrato.ts'
import { ErroAoBaixar } from '../busca/contrato.ts'
import type { Midia } from '../midia/midia.ts'
import type { MotivoDaRecusa } from '../midia/recusa.ts'
import { ErroDeVideo } from '../midia/recusa.ts'
import { abrirVideo } from '../midia/video.ts'
import { avisar, dizer } from '../util/avisos.ts'
import { irPara } from '../util/rota.ts'
import { plural } from '../util/texto.ts'
import type { SomNaTela } from './sons.ts'
import {
  ajustarTrecho,
  atualizar,
  destrocar,
  janelaDoTrecho,
  novoId,
  paraOuvir,
  porInstante,
  vezesDe,
  vizinho,
} from './sons.ts'

export interface TrechoMarcado extends Trecho {
  id: string
  /** O trecho como ficou quando a pessoa soltou o mouse. Até lá, a lista de nomes continua na tela. */
  solto: Trecho | null
  /** A parte do vídeo que a onda mostra. Muda ao soltar, nunca debaixo do dedo. */
  janela?: Trecho
  /** A pessoa está arrastando outro trecho por cima deste, que fica na tela até ela soltar. */
  refazendo?: true
  /** O som que ela disse que não era aquele. */
  de?: string
}

export interface VideoAberto {
  midia: Midia
  busca: Busca | null
  /** De 0 a 1 enquanto procura; null quando termina. */
  andamento: number | null
  /** Por que a busca não chegou ao fim: não deu para baixar, ou parou no meio. */
  falha: 'baixar' | 'parou' | null
  sons: SomNaTela[]
  /** O id do som que a pessoa escolheu. Com null, a vez é do que está tocando. */
  escolhido: string | null
  /** O id do som que a busca achou por último. */
  novo: string | null
  trecho: TrechoMarcado | null
}

/** Leva o foco ao que voltou: o id do som, ou nada se ele não existia antes. */
type AoVoltar = (id: string | undefined) => void

const nomeEPagina = ({ nome, pagina }: SomDoCatalogo) => ({ nome, pagina })

/** Um vídeo ainda sem tela: falta ler o áudio dele. */
export interface Abrindo {
  arquivo: string
  /** De 0 a 1. */
  lido: number
}

export interface Recusa {
  arquivo: string
  motivo: MotivoDaRecusa
}

/** O vídeo aberto e tudo o que se faz com ele. Só um de cada vez: abrir outro cancela o anterior. */
export function useSessao(buscaDosVideos: Busca | null) {
  const [abrindo, setAbrindo] = useState<Abrindo | null>(null)
  const [recusa, setRecusa] = useState<Recusa | null>(null)
  const [aberto, setAberto] = useState<VideoAberto | null>(null)
  const agora = useRef<VideoAberto | null>(null)
  const controle = useRef<AbortController | null>(null)
  /** A última lista que a busca entregou. */
  const daBusca = useRef<SomAchado[]>([])

  const trocar = useCallback((novo: VideoAberto | null) => {
    const antes = agora.current
    agora.current = novo
    setAberto(novo)
    if (antes && antes.midia !== novo?.midia) antes.midia.fechar()
  }, [])

  const mudar = useCallback(
    (mudanca: (v: VideoAberto) => Partial<VideoAberto>) => {
      const v = agora.current
      if (v) trocar({ ...v, ...mudanca(v) })
    },
    [trocar],
  )

  /** Para o que estiver em curso. Um vídeo com a busca pela metade não tem resultado para mostrar. */
  const interromper = useCallback(() => {
    controle.current?.abort()
    setAbrindo(null)
    if (agora.current?.andamento != null) trocar(null)
    agora.current?.midia.tocador.pausar()
  }, [trocar])

  const procurar = useCallback(async () => {
    const { midia, busca } = agora.current!
    const { signal: sinal } = controle.current!
    if (!busca) return
    let falha: VideoAberto['falha'] = null
    try {
      await busca.procurar(midia.espectro, {
        sinal,
        aoAndar(andamento) {
          if (sinal.aborted) return
          mudar(() => ({ andamento }))
        },
        aoAchar(achados) {
          if (sinal.aborted) return
          daBusca.current = achados
          mudar((v) => {
            const sons = atualizar(v.sons, achados)
            const novo = sons.findLast((s) => !v.sons.some((antes) => antes.id === s.id))
            return { sons, novo: novo?.id ?? v.novo }
          })
        },
      })
    } catch (e) {
      falha = e instanceof ErroAoBaixar ? 'baixar' : 'parou'
    }
    if (sinal.aborted) return
    // O resultado abre com o primeiro som escolhido, a não ser que a pessoa já tenha escolhido outro.
    mudar(({ sons, escolhido }) => ({
      andamento: null,
      falha,
      escolhido: (sons.find((s) => s.id === escolhido) ?? sons[0])?.id ?? null,
    }))
    const n = agora.current?.sons.length ?? 0
    if (falha && n) avisar('A busca parou antes do fim. Abra o vídeo de novo para repetir')
    else if (falha) dizer('A busca não terminou')
    else dizer(`Busca terminada: ${n ? plural(n, 'som', 'sons') : 'nenhum som achado'}`)
  }, [mudar])

  const abrirArquivo = useCallback(
    async (arquivo: File) => {
      interromper()
      const { signal: sinal } = (controle.current = new AbortController())
      setRecusa(null)
      setAbrindo({ arquivo: arquivo.name, lido: 0 })
      irPara('video')
      let midia: Midia
      try {
        midia = await abrirVideo(arquivo, sinal, (lido) => {
          if (!sinal.aborted) setAbrindo({ arquivo: arquivo.name, lido })
        })
      } catch (e) {
        if (sinal.aborted) return
        const motivo = e instanceof ErroDeVideo ? e.motivo : 'ilegivel'
        setAbrindo(null)
        setRecusa({ arquivo: arquivo.name, motivo })
        irPara('inicio', true)
        return
      }
      if (sinal.aborted) return midia.fechar()
      const busca = buscaDosVideos
      const andamento = busca ? 0 : null
      const vazio = { falha: null, sons: [], escolhido: null, novo: null, trecho: null }
      trocar({ midia, busca, andamento, ...vazio })
      setAbrindo(null)
      await procurar()
    },
    [interromper, procurar, trocar, buscaDosVideos],
  )
  const tentarDeNovo = useCallback(() => {
    if (!agora.current?.falha) return
    controle.current = new AbortController()
    // Durante a busca o botão de pausar some.
    agora.current.midia.tocador.pausar()
    mudar(() => ({ andamento: 0, falha: null }))
    void procurar()
  }, [mudar, procurar])

  const cancelar = useCallback(() => {
    interromper()
    irPara('inicio', true)
  }, [interromper])

  const largar = useCallback(() => {
    if (agora.current?.escolhido != null) mudar(() => ({ escolhido: null }))
  }, [mudar])
  /** Toca só aquele som e para. Durante a busca, só escolhe. */
  const tocarSom = useCallback(
    (som: SomNaTela) => {
      mudar(() => ({ escolhido: som.id }))
      const { midia, andamento } = agora.current!
      if (andamento == null) midia.tocador.tocarTrecho(paraOuvir(som, midia.tocador.duracao))
    },
    [mudar],
  )
  /** O botão de tocar do vídeo: toca tudo, e a vez passa de som em som. */
  const alternar = useCallback(() => {
    const { tocador } = agora.current!.midia
    if (!tocador.tocando) largar()
    tocador.alternar()
  }, [largar])
  const irParaInstante = useCallback(
    (t: number) => {
      largar()
      agora.current?.midia.tocador.ir(t)
    },
    [largar],
  )

  /** Marca ou ajusta o trecho enquanto a pessoa arrasta. */
  const moverTrecho = useCallback(
    (a: number, b: number) =>
      mudar(({ midia, trecho }) => ({
        trecho: {
          ...(trecho ?? { id: novoId(), solto: null }),
          ...ajustarTrecho(a, b, midia.tocador.duracao),
        },
      })),
    [mudar],
  )
  const soltarTrecho = useCallback(
    () =>
      mudar(({ midia, trecho: t }) => {
        if (!t) return {}
        const solto = { ini: t.ini, fim: t.fim }
        const janela = janelaDoTrecho(solto, midia.tocador.duracao, t.janela)
        // Outro trecho começa do zero: não é mais a troca de um som da lista.
        if (t.refazendo) return { trecho: { id: novoId(), ...solto, solto, janela } }
        return { trecho: { ...t, solto, janela } }
      }),
    [mudar],
  )
  /** A pessoa começou a arrastar outro trecho na onda, que não muda de lugar debaixo do mouse. */
  const recomecarTrecho = useCallback(() => {
    agora.current?.midia.tocador.pausar()
    mudar(({ trecho }) => ({ trecho: trecho && { ...trecho, refazendo: true } }))
  }, [mudar])
  const marcar = useCallback(
    (ini: number, fim: number, de?: string) => {
      agora.current?.midia.tocador.pausar()
      mudar(() => ({ trecho: { id: novoId(), ini, fim, solto: null, de } }))
      moverTrecho(ini, fim)
      soltarTrecho()
    },
    [mudar, moverTrecho, soltarTrecho],
  )
  const marcarAqui = useCallback(() => {
    const v = agora.current
    if (!v) return
    const t = v.midia.tocador.tempo
    marcar(t - 0.2, t + 0.8)
  }, [marcar])
  const fecharTrecho = useCallback(() => {
    if (!agora.current?.trecho) return
    agora.current.midia.tocador.pausar()
    mudar(() => ({ trecho: null }))
  }, [mudar])

  /**
   * Põe `depois` no lugar de `antes`; sem um deles, só entra ou só sai. O que entra fica escolhido.
   * Devolve o "Desfazer".
   */
  const trocarSom = useCallback(
    (antes: SomNaTela | undefined, depois: SomNaTela | null, aoVoltar: AoVoltar) => {
      const { midia, escolhido } = agora.current!
      const achados = daBusca.current
      const { id } = (depois ?? antes)!
      mudar(({ sons, andamento }) => ({
        sons: porInstante([...sons.filter((s) => s.id !== id), ...(depois ? [depois] : [])]),
        escolhido: depois ? id : andamento == null ? vizinho(sons, id) : null,
      }))
      return () => {
        if (agora.current?.midia !== midia) return
        const novos = daBusca.current === achados ? undefined : daBusca.current
        mudar(({ sons }) => ({
          sons: destrocar(sons, id, antes, novos),
          escolhido: antes?.id ?? escolhido,
        }))
        aoVoltar(antes?.id)
      }
    },
    [mudar],
  )

  /**
   * Dá um destino ao trecho aberto: um nome escolhido ou a marca de sem nome. Quando a marca toma o
   * lugar de um nome, devolve o "Desfazer", para quem avisar do pedido.
   */
  const resolver = useCallback(
    (escolhido: SomDoCatalogo | null, aoVoltar: AoVoltar) => {
      const v = agora.current
      if (!v?.trecho) return
      const { de, ini, fim } = v.trecho
      const base = v.sons.find((s) => s.id === de)
      const onde = { id: base?.id ?? novoId(), instante: base?.instante ?? ini }
      const dura = base && base.estado !== 'semnome' ? base.dura : fim - ini
      const som: SomNaTela = escolhido
        ? { ...onde, dura, estado: 'certo', ...nomeEPagina(escolhido), decidido: true }
        : { ...onde, estado: 'semnome', trecho: { ini, fim } }
      v.midia.tocador.pausar()
      v.midia.tocador.ir(som.instante)
      const desfazer = trocarSom(base, som, aoVoltar)
      mudar(() => ({ trecho: null }))
      if (escolhido) avisar(`Marcado como ${escolhido.nome}`, desfazer)
      else if (base && base.estado !== 'semnome') return desfazer
    },
    [mudar, trocarSom],
  )
  const confirmar = useCallback(
    (som: SomNaTela, aoVoltar: AoVoltar) => {
      if (som.estado !== 'talvez') return
      const desfazer = trocarSom(som, { ...som, estado: 'certo', decidido: true }, aoVoltar)
      avisar(`Confirmado: ${som.nome}`, desfazer)
    },
    [trocarSom],
  )
  /** Confirma de uma vez todas as vezes em que o som está como "Talvez". "Desfazer" devolve todas. */
  const confirmarTodas = useCallback(
    (som: SomNaTela, aoVoltar: AoVoltar) => {
      const { midia, sons } = agora.current!
      const vezes = vezesDe(sons, som)
      const voltas = vezes.flatMap((s) =>
        s.estado === 'talvez'
          ? [trocarSom(s, { ...s, estado: 'certo', decidido: true }, () => {})]
          : [],
      )
      if (som.estado === 'semnome' || !voltas.length) return
      mudar(() => ({ escolhido: som.id }))
      avisar(`Confirmado nas ${vezes.length} vezes: ${som.nome}`, () => {
        if (agora.current?.midia !== midia) return
        for (const voltar of voltas.toReversed()) voltar()
        mudar(() => ({ escolhido: som.id }))
        aoVoltar(som.id)
      })
    },
    [mudar, trocarSom],
  )
  const verParecidos = useCallback(
    (som: SomNaTela) => {
      if (agora.current?.andamento != null) return
      agora.current?.midia.tocador.pausar()
      agora.current?.midia.tocador.ir(som.instante)
      if (som.estado === 'semnome') marcar(som.trecho.ini, som.trecho.fim, som.id)
      else marcar(som.instante - 0.1, som.instante + 0.8, som.id)
    },
    [marcar],
  )
  const tirar = useCallback(
    (som: SomNaTela, aoVoltar: AoVoltar) => {
      const desfazer = trocarSom(som, null, aoVoltar)
      avisar(som.estado === 'semnome' ? 'Marca apagada' : `Tirado da lista: ${som.nome}`, desfazer)
    },
    [trocarSom],
  )

  return {
    abrindo,
    recusa,
    aberto,
    abrirArquivo,
    interromper,
    cancelar,
    tentarDeNovo,
    tocarSom,
    alternar,
    irParaInstante,
    esquecerRecusa: useCallback(() => setRecusa(null), []),
    moverTrecho,
    soltarTrecho,
    recomecarTrecho,
    marcarAqui,
    fecharTrecho,
    resolver,
    confirmar,
    confirmarTodas,
    verParecidos,
    tirar,
  }
}

export type Sessao = ReturnType<typeof useSessao>
