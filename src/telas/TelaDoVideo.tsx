import './video.css'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Trecho } from '../busca/contrato.ts'
import type { Midia } from '../midia/midia.ts'
import { pontasNaOnda } from '../midia/onda.ts'
import type { Tocador } from '../midia/tocador.ts'
import { useTocador } from '../midia/useTocador.ts'
import { Botao, BotaoIcone } from '../pecas/Botoes.tsx'
import { Contorno } from '../pecas/Contorno.tsx'
import { Onda } from '../pecas/Onda.tsx'
import { Volume } from '../pecas/Volume.tsx'
import { focarDesfazer } from '../util/avisos.ts'
import { medida } from '../util/medida.ts'
import { tempo, tempoCurto } from '../util/texto.ts'
import type { Salvos } from './Dizeres.tsx'
import { Achando, Dizeres, Falhou, SemSons } from './Dizeres.tsx'
import { ListaDeSons } from './ListaDeSons.tsx'
import { PainelDoTrecho } from './PainelDoTrecho.tsx'
import type { SomNaTela } from './sons.ts'
import {
  janelaDoSom,
  larguraDaPagina,
  LONGO,
  minutosDe,
  paginaDe,
  pedacoDoSom,
  soando,
  somDaVez,
} from './sons.ts'
import { Trilha } from './Trilha.tsx'
import type { Abrindo as LeituraEmCurso, Sessao, VideoAberto } from './useSessao.ts'

const DA_VEZ = '[data-vez]'
/** Para onde o foco vai quando o alvo não está mais na tela. */
const RESERVA = [DA_VEZ, '[data-som]', '.vazio .bt', '[data-marcar]']

const acender = (som: SomNaTela) => {
  const { ini, fim } = pedacoDoSom(som)
  return { instante: ini, dura: fim - ini }
}

interface Props {
  video: VideoAberto
  sessao: Sessao
  salvos: Salvos
}

export function TelaDoVideo({ video, sessao, salvos }: Props) {
  const { midia, busca, andamento, falha, sons, escolhido, novo, trecho } = video
  const { tocador } = midia
  const { duracao } = tocador
  const { marcarAqui, fecharTrecho, resolver, tocarSom, alternar } = sessao
  const procurando = andamento != null
  const solto = trecho?.solto ?? null
  // Enquanto a pessoa arrasta, a lista não muda.
  const marcado = solto && trecho
  const raiz = useRef<HTMLDivElement>(null)
  const faixa = useRef<HTMLDivElement>(null)
  const lente = useRef<HTMLDivElement>(null)
  const painel = useRef<HTMLElement>(null)

  const idDaVez = useTocador(
    tocador,
    (t) => somDaVez(sons, escolhido ?? (procurando ? novo : null), t.tempo)?.id ?? null,
  )
  const vez = sons.find((s) => s.id === idDaVez)
  const aqui = useTocador(
    tocador,
    (t) => !!vez && (procurando || vez.id === escolhido || soando(vez, t.tempo)),
  )
  const som = aqui ? vez : undefined
  const { janela, acesos, aoSegurar, naFaixa } = useJanela(video, som)

  useAtalhos(tocador, procurando, sessao)
  const focarDepois = useFocoDepois(raiz, procurando, marcado?.id ?? null)
  const aoVoltar = useCallback(
    (id: string | undefined) => focarDepois(id ? `[data-som~="${id}"]` : DA_VEZ),
    [focarDepois],
  )
  const confirmou = (som: SomNaTela) => {
    focarDepois(`[data-som~="${som.id}"]`)
    focarDesfazer()
  }

  const origem = marcado ? sons.find((s) => s.id === marcado.de) : undefined
  const classes = [
    'folha',
    midia.proporcao > 1 && 'deitado',
    procurando && 'procurando',
    solto && 'marcando',
    !sons.length && 'sem-sons',
    !som && !procurando && 'longe',
    duracao >= 600 && 'horas-largas',
  ]
  const daTrilha = {
    midia,
    andamento,
    trecho,
    aoMover: sessao.moverTrecho,
    aoSoltar: sessao.soltarTrecho,
    aoRecomecar: sessao.recomecarTrecho,
  }
  const inteiro = useMemo(() => ({ ini: 0, fim: duracao }), [duracao])
  const todos = useMemo(() => sons.map(acender), [sons])
  return (
    <div
      ref={raiz}
      className={classes.filter(Boolean).join(' ')}
      style={{ '--proporcao': midia.proporcao }}
    >
      <section className="lado" aria-label="Vídeo">
        <Palco midia={midia} aoTocar={procurando ? undefined : alternar} />
        {procurando ? (
          <div className="controles buscando">
            <Andamento nome="Procurando os sons" texto="Procurando" parte={andamento} />
            <Botao onClick={sessao.cancelar}>Cancelar</Botao>
          </div>
        ) : (
          <Controles tocador={tocador} aoTocar={alternar} />
        )}
      </section>
      <Trilha
        {...daTrilha}
        lugar={faixa}
        classe="faixa"
        nome="Linha do tempo"
        nomeDaAgulha="Posição no vídeo"
        janela={inteiro}
        aoIr={(t) => {
          naFaixa(true)
          sessao.irParaInstante(t)
        }}
      >
        <Onda picos={midia.picos} janela={inteiro} acesos={todos} naLupa={janela} />
        <Minutos duracao={duracao} />
      </Trilha>
      <section
        ref={painel}
        className="lupa"
        aria-label={marcado ? 'Trecho na lupa' : 'Som escolhido'}
      >
        <Trilha
          {...daTrilha}
          lugar={lente}
          classe="lente"
          nome="Linha do tempo, de perto"
          nomeDaAgulha="Posição de perto"
          janela={janela}
          comPontas
          aoSegurar={aoSegurar}
          aoIr={(t) => {
            naFaixa(false)
            sessao.irParaInstante(t)
          }}
        >
          <Onda picos={midia.picos} janela={janela} acesos={acesos} />
        </Trilha>
        <div className="dizeres">
          {marcado ? (
            <PainelDoTrecho
              key={marcado.id}
              midia={midia}
              busca={busca}
              trecho={marcado}
              procurando={procurando}
              recusado={origem && 'nome' in origem ? origem.nome : undefined}
              aoFechar={fecharTrecho}
              aoEscolher={(som) => {
                resolver(som, aoVoltar)
                focarDesfazer()
              }}
              aoPedir={() => resolver(null, aoVoltar)}
              aoTirar={
                origem &&
                (() => {
                  sessao.tirar(origem, aoVoltar)
                  fecharTrecho()
                  focarDesfazer()
                })
              }
            />
          ) : procurando && (!vez || vez.id !== escolhido) ? (
            <Achando som={vez} />
          ) : sons.length ? (
            <Dizeres
              tocador={tocador}
              sons={sons}
              som={som}
              salvos={salvos}
              procurando={procurando}
              parecidos={busca ? 'Ver parecidos' : 'Abrir o trecho'}
              aoIrPara={tocarSom}
              aoMarcar={marcarAqui}
              aoVerParecidos={sessao.verParecidos}
              aoConfirmar={(som) => {
                sessao.confirmar(som, aoVoltar)
                confirmou(som)
              }}
              aoConfirmarTodas={(som) => {
                sessao.confirmarTodas(som, aoVoltar)
                confirmou(som)
              }}
              aoApagar={(som) => {
                sessao.tirar(som, aoVoltar)
                if (!focarDesfazer()) focarDepois(DA_VEZ)
              }}
            />
          ) : falha ? (
            <Falhou arquivo={midia.arquivo} falha={falha} aoTentar={sessao.tentarDeNovo} />
          ) : (
            <SemSons arquivo={midia.arquivo} ligada={!!busca} aoMarcar={marcarAqui} />
          )}
        </div>
      </section>
      {marcado ? (
        <h1 className="so-leitor">{midia.arquivo}</h1>
      ) : (
        (sons.length > 0 || procurando) && (
          <ListaDeSons
            arquivo={midia.arquivo}
            sons={sons}
            vez={vez}
            aqui={aqui}
            procurando={procurando}
            ligada={!!busca}
            aoIrPara={tocarSom}
            aoMarcar={marcarAqui}
          />
        )
      )}
      <Contorno
        onda={faixa}
        painel={painel}
        pedaco={`${janela.ini} ${janela.fim}`}
        pontas={(onda) =>
          pontasNaOnda(janela, duracao, onda.clientWidth, medida('--larg-minima-do-aro'))
        }
      />
    </div>
  )
}

/**
 * Que parte do vídeo a lupa mostra: o trecho aberto, o som de agora ou, longe dos sons, uma página.
 * Num vídeo longo, quem toca na onda inteira vê primeiro a página, para então acertar o ponto.
 */
function useJanela({ midia, andamento, escolhido, sons, trecho }: VideoAberto, som?: SomNaTela) {
  const { tocador } = midia
  const { duracao } = tocador
  const tocando = useTocador(tocador, (t) => t.tocando)
  const pagina = useTocador(
    tocador,
    (t) => paginaDe(andamento == null ? t.tempo : andamento * duracao, duracao).ini,
  )
  const [pelaFaixa, setPelaFaixa] = useState(false)
  useEffect(() => {
    if (tocando || escolhido != null) setPelaFaixa(false)
  }, [tocando, escolhido])
  const deLonge = pelaFaixa && !tocando && escolhido == null
  const focado = deLonge ? undefined : som

  const livre = useMemo(
    () =>
      focado
        ? janelaDoSom(focado, duracao)
        : { ini: pagina, fim: pagina + larguraDaPagina(duracao) },
    [focado, pagina, duracao],
  )
  /** Com o dedo na lupa, ela não sai do lugar. */
  const [presa, setPresa] = useState<Trecho | null>(null)
  const janela = trecho?.janela ?? presa ?? livre
  const aberto = trecho?.janela && trecho
  const acesos = useMemo(() => {
    if (aberto) return [{ instante: aberto.ini, dura: aberto.fim - aberto.ini }]
    return focado ? [acender(focado)] : sons.map(acender)
  }, [aberto, focado, sons])
  return {
    janela,
    acesos,
    aoSegurar: (segurando: boolean) => setPresa(segurando ? janela : null),
    naFaixa: (sim: boolean) => setPelaFaixa(sim && duracao >= LONGO),
  }
}

/** Num vídeo longo, um risco por minuto e a hora de alguns. */
function Minutos({ duracao }: { duracao: number }) {
  const minutos = minutosDe(duracao)
  if (!minutos.length) return null
  return (
    <div className="minutos" aria-hidden="true">
      {minutos.map(({ t, comHora }) => {
        const p = t / duracao
        // Perto do fim, a hora vai para a esquerda do risco, ou sairia da onda.
        const classe = p > 0.85 ? 'com-hora no-fim' : 'com-hora'
        return (
          <span key={t} className={comHora ? classe : undefined} style={{ '--p': p }}>
            {comHora && tempoCurto(t)}
          </span>
        )
      })}
    </div>
  )
}

interface PropsDoAndamento {
  nome: string
  texto: string
  /** De 0 a 1. */
  parte: number
}
const Andamento = ({ nome, texto, parte }: PropsDoAndamento) => (
  <p
    className="andamento"
    role="progressbar"
    aria-label={nome}
    aria-valuemin={0}
    aria-valuemax={100}
    aria-valuenow={Math.round(parte * 100)}
  >
    {texto}, {Math.round(parte * 100)}%
  </p>
)

/** O teclado usa o botão de tocar; clicar na imagem é um atalho do mouse. */
function Palco({ midia, aoTocar }: { midia: Midia; aoTocar: (() => void) | undefined }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => midia.montar(ref.current!), [midia])
  return <div ref={ref} className="palco" onClick={aoTocar} />
}

interface PropsDosControles {
  tocador: Tocador
  aoTocar: () => void
}
function Controles({ tocador, aoTocar }: PropsDosControles) {
  const tocando = useTocador(tocador, (t) => t.tocando)
  const agora = useTocador(tocador, (t) => tempo(t.tempo))
  return (
    <div className="controles">
      <BotaoIcone
        className="tocar"
        data-tocar=""
        icone={tocando ? 'pausar' : 'tocar'}
        title={tocando ? 'Pausar' : 'Tocar'}
        onClick={aoTocar}
      />
      <span className="relogio">
        <span className="agora">{agora}</span> / {tempoCurto(tocador.duracao)}
      </span>
      <Volume />
    </div>
  )
}

type Raiz = React.RefObject<HTMLDivElement | null>

function useAtalhos(tocador: Tocador, procurando: boolean, sessao: Sessao) {
  const { fecharTrecho, marcarAqui, alternar } = sessao
  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return fecharTrecho()
      const alvo = e.target as Element
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
      if (alvo.closest('input:not([type=range]), textarea')) return
      // Espaço toca e pausa como num editor; na lista, quem aperta o botão é o Enter.
      const naLista = alvo.closest('[data-som]')
      if (e.key === ' ' && !procurando && (!alvo.closest('button, a') || naLista)) {
        e.preventDefault()
        alternar()
      }
      if (e.key.toLowerCase() === 'm') {
        e.preventDefault()
        marcarAqui()
      }
    }
    // O botão só clica quando o espaço sobe.
    const aoSoltar = (e: KeyboardEvent) => {
      if (e.key === ' ' && (e.target as Element).closest('[data-som]')) e.preventDefault()
    }
    // Com a aba escondida, ninguém para o trecho no fim.
    const aoEsconder = () => {
      if (document.hidden) tocador.pausar()
    }
    document.addEventListener('visibilitychange', aoEsconder)
    document.addEventListener('keydown', aoTeclar)
    document.addEventListener('keyup', aoSoltar)
    return () => {
      document.removeEventListener('visibilitychange', aoEsconder)
      document.removeEventListener('keydown', aoTeclar)
      document.removeEventListener('keyup', aoSoltar)
    }
  }, [tocador, procurando, fecharTrecho, marcarAqui, alternar])
}

/** Quando o elemento com o foco some da tela, leva o foco para o lugar que continua o trabalho. */
function useFocoDepois(raiz: Raiz, procurando: boolean, trecho: string | null) {
  const alvo = useRef<string | null>(null)
  const antes = useRef({ procurando, trecho })
  useEffect(() => {
    const { procurando: procurava, trecho: tinha } = antes.current
    antes.current = { procurando, trecho }
    if (procurava && !procurando && !trecho) alvo.current = '[data-tocar]'
    if (tinha && !trecho) alvo.current = DA_VEZ
    if (!alvo.current) return
    const foco = document.activeElement
    // Se a pessoa já está em outro lugar, como no topo da página, fica onde está.
    if (foco === document.body || foco?.contains(raiz.current) || raiz.current!.contains(foco)) {
      const alvos = [alvo.current, ...RESERVA].map((seletor) =>
        raiz.current!.querySelector<HTMLElement>(seletor),
      )
      alvos
        .find((el) => el?.checkVisibility({ visibilityProperty: true }))
        ?.focus({ preventScroll: true })
    }
    alvo.current = null
  })
  return useCallback((seletor: string) => {
    alvo.current = seletor
  }, [])
}

interface PropsAbrindo extends LeituraEmCurso {
  aoCancelar: () => void
}
/** O vídeo está sendo lido: a folha já aparece, ainda sem imagem e sem onda. */
export function Abrindo({ arquivo, lido, aoCancelar }: PropsAbrindo) {
  const faixa = useRef<HTMLDivElement>(null)
  const painel = useRef<HTMLDivElement>(null)
  return (
    <div className="folha procurando sem-sons" aria-busy="true">
      <div className="lado">
        <div className="palco" />
        <div className="controles buscando">
          <Andamento nome="Lendo o áudio" texto="Lendo o áudio" parte={lido} />
          <Botao onClick={aoCancelar}>Cancelar</Botao>
        </div>
      </div>
      <div ref={faixa} className="trilha faixa" />
      <div ref={painel} className="lupa">
        <div className="trilha lente" />
        <div className="dizeres">
          <div className="linha-de-cima" />
          <h1 className="nome comprido">Abrindo {arquivo}</h1>
        </div>
      </div>
      <Contorno
        onda={faixa}
        painel={painel}
        pedaco={String(lido)}
        pontas={(onda) => {
          const larg = medida('--larg-minima-do-aro')
          const de = lido * (onda.clientWidth - larg)
          return [de, de + larg]
        }}
      />
    </div>
  )
}
