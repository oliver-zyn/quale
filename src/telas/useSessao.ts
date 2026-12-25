import { useCallback, useRef, useState } from 'react'
import type { Busca, SomDoCatalogo, Trecho } from '../busca/contrato.ts'
import { buscaDeExemplo } from '../exemplo/busca.ts'
import { midiaDeExemplo } from '../exemplo/midia.ts'
import { ROTEIRO } from '../exemplo/roteiro.ts'
import { linkSeguro } from '../lista/sons.ts'
import type { Midia } from '../midia/midia.ts'
import type { MotivoDaRecusa } from '../midia/video.ts'
import { abrirVideo, ErroDeVideo } from '../midia/video.ts'
import { avisar, dizer } from '../util/avisos.ts'
import { irPara } from '../util/rota.ts'
import { plural } from '../util/texto.ts'
import type { SomNaTela } from './sons.ts'
import { ajustarTrecho, doAchado, novoId, porInstante } from './sons.ts'

export interface TrechoMarcado extends Trecho {
  id: string
  /** O trecho como ficou quando a pessoa soltou o mouse. Até lá, a lista de nomes continua na tela. */
  solto: Trecho | null
  /** O som que ela disse que não era aquele. */
  de?: string
}

export interface VideoAberto {
  midia: Midia
  busca: Busca | null
  /** De 0 a 1 enquanto procura; null quando termina. */
  andamento: number | null
  sons: SomNaTela[]
  trecho: TrechoMarcado | null
}

export interface Recusa {
  arquivo: string
  motivo: MotivoDaRecusa
}

/** O vídeo aberto e tudo o que se faz com ele. Só um de cada vez: abrir outro cancela o anterior. */
export function useSessao(buscaDosVideos: Busca | null) {
  const [abrindo, setAbrindo] = useState<string | null>(null)
  const [recusa, setRecusa] = useState<Recusa | null>(null)
  const [aberto, setAberto] = useState<VideoAberto | null>(null)
  const agora = useRef<VideoAberto | null>(null)
  const controle = useRef<AbortController | null>(null)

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

  const abrir = useCallback(
    async (
      arquivo: string,
      abrirMidia: (sinal: AbortSignal) => Promise<Midia>,
      busca: Busca | null,
    ) => {
      interromper()
      const { signal: sinal } = (controle.current = new AbortController())
      setRecusa(null)
      setAbrindo(arquivo)
      irPara('video')
      let midia: Midia
      try {
        midia = await abrirMidia(sinal)
      } catch (e) {
        if (sinal.aborted) return
        const motivo = e instanceof ErroDeVideo ? e.motivo : 'ilegivel'
        setAbrindo(null)
        setRecusa({ arquivo, motivo })
        irPara('inicio', true)
        return
      }
      if (sinal.aborted) return midia.fechar()
      if (agora.current?.midia.tocador.mudo) midia.tocador.porMudo(true)
      trocar({ midia, busca, andamento: busca ? 0 : null, sons: [], trecho: null })
      setAbrindo(null)
      if (!busca) return

      const { duracao } = midia.tocador
      try {
        await busca.procurar(midia.audio, {
          sinal,
          aoAndar(andamento) {
            if (sinal.aborted) return
            midia.acompanhar?.(andamento * duracao)
            mudar(() => ({ andamento }))
          },
          aoAchar(achado) {
            const som = doAchado(achado)
            if (som && !sinal.aborted) mudar(({ sons }) => ({ sons: porInstante([...sons, som]) }))
          },
        })
      } catch {
        if (sinal.aborted) return
        avisar('A busca parou antes do fim. Abra o vídeo de novo para repetir')
      }
      if (sinal.aborted) return
      midia.tocador.ir(0)
      mudar(() => ({ andamento: null }))
      const n = agora.current?.sons.length ?? 0
      dizer(`Busca terminada: ${n ? plural(n, 'som', 'sons') : 'nenhum som achado'}`)
    },
    [interromper, mudar, trocar],
  )

  const abrirArquivo = useCallback(
    (arquivo: File) => abrir(arquivo.name, (sinal) => abrirVideo(arquivo, sinal), buscaDosVideos),
    [abrir, buscaDosVideos],
  )
  const abrirExemplo = useCallback(
    () => abrir(ROTEIRO.arquivo, async () => midiaDeExemplo(ROTEIRO), buscaDeExemplo(ROTEIRO)),
    [abrir],
  )
  const cancelar = useCallback(() => {
    interromper()
    irPara('inicio', true)
  }, [interromper])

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
    () => mudar(({ trecho: t }) => ({ trecho: t && { ...t, solto: { ini: t.ini, fim: t.fim } } })),
    [mudar],
  )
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
    if (!v || v.andamento != null) return
    const t = v.midia.tocador.tempo
    marcar(t - 0.2, t + 0.8)
  }, [marcar])
  const fecharTrecho = useCallback(() => {
    if (!agora.current?.trecho) return
    agora.current.midia.tocador.pausar()
    mudar(() => ({ trecho: null }))
  }, [mudar])

  /** Dá um destino ao trecho aberto: um nome escolhido ou a marca de sem nome. */
  const resolver = useCallback(
    (escolhido: SomDoCatalogo | null) => {
      const v = agora.current
      if (!v?.trecho) return
      const { de, ini, fim } = v.trecho
      const base = v.sons.find((s) => s.id === de)
      const onde = { id: base?.id ?? novoId(), instante: base?.instante ?? ini }
      const link = escolhido && linkSeguro(escolhido.pagina)
      const som: SomNaTela = link
        ? { ...onde, estado: 'certo', nome: escolhido.nome, pagina: link }
        : { ...onde, estado: 'semnome', trecho: { ini, fim } }
      v.midia.tocador.pausar()
      v.midia.tocador.ir(som.instante)
      mudar(({ sons }) => ({
        sons: porInstante([...sons.filter((s) => s !== base), som]),
        trecho: null,
      }))
    },
    [mudar],
  )
  const confirmar = useCallback(
    (som: SomNaTela) => {
      if (som.estado !== 'talvez') return
      mudar(({ sons }) => ({
        sons: sons.map((s) => (s.id === som.id ? { ...som, estado: 'certo' } : s)),
      }))
      dizer(`Confirmado: ${som.nome}`)
    },
    [mudar],
  )
  const verParecidos = useCallback(
    (som: SomNaTela) => {
      agora.current?.midia.tocador.pausar()
      agora.current?.midia.tocador.ir(som.instante)
      if (som.estado === 'semnome') marcar(som.trecho.ini, som.trecho.fim, som.id)
      else marcar(som.instante - 0.1, som.instante + 0.8, som.id)
    },
    [marcar],
  )
  const apagarMarca = useCallback(
    (som: SomNaTela) => {
      const { midia } = agora.current ?? {}
      mudar(({ sons }) => ({ sons: sons.filter((s) => s.id !== som.id) }))
      avisar('Marca apagada', () => {
        if (agora.current?.midia === midia)
          mudar(({ sons }) => ({ sons: porInstante([...sons, som]) }))
      })
    },
    [mudar],
  )

  return {
    abrindo,
    recusa,
    aberto,
    abrirArquivo,
    abrirExemplo,
    cancelar,
    esquecerRecusa: useCallback(() => setRecusa(null), []),
    moverTrecho,
    soltarTrecho,
    marcarAqui,
    fecharTrecho,
    resolver,
    confirmar,
    verParecidos,
    apagarMarca,
  }
}

export type Sessao = ReturnType<typeof useSessao>
