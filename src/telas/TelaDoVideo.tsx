import './video.css'
import type { ReactElement } from 'react'
import { useCallback, useEffect, useMemo, useRef } from 'react'
import { FRASE_SEM_BUSCA } from '../busca/ligada.ts'
import type { Midia } from '../midia/midia.ts'
import type { Tocador } from '../midia/tocador.ts'
import { useTocador } from '../midia/useTocador.ts'
import { AbrirPagina, Botao, BotaoIcone, CopiarNome, Salvar } from '../pecas/Botoes.tsx'
import { focarDesfazer } from '../util/avisos.ts'
import { plural, tempo, tempoCurto } from '../util/texto.ts'
import { Margem } from './Margem.tsx'
import { telaPequena } from './medidas.ts'
import { PainelDoTrecho } from './PainelDoTrecho.tsx'
import type { Item } from './Partitura.tsx'
import { Partitura } from './Partitura.tsx'
import type { SomComNome, SomNaTela } from './sons.ts'
import type { Sessao, VideoAberto } from './useSessao.ts'
import { presa } from './useSessao.ts'

export interface Salvos {
  tem: (pagina: string) => boolean
  mudar: (som: SomComNome) => void
}

/** Para onde o foco vai quando o alvo não está mais na tela. */
const RESERVA = '.linha.atual .vai, .vazio .bt, [data-marcar]'

interface Props {
  video: VideoAberto
  sessao: Sessao
  salvos: Salvos
}

export function TelaDoVideo({ video, sessao, salvos }: Props) {
  const { midia, busca, andamento, falha, sons, trecho } = video
  const { tocador } = midia
  const { marcarAqui, fecharTrecho, moverTrecho, soltarTrecho, resolver, verParecidos } = sessao
  const { confirmar, tirar, tentarDeNovo } = sessao
  const procurando = andamento != null
  const solto = trecho?.solto ?? null
  // Enquanto a pessoa arrasta, a lista não muda.
  const marcado = solto && trecho
  const raiz = useRef<HTMLDivElement>(null)

  // O som de agora é o último que já começou.
  const atual = useTocador(tocador, (t) =>
    procurando || solto ? null : (sons.findLast((s) => s.instante <= t.tempo + 0.001)?.id ?? null),
  )
  useSeguirAtual(raiz, atual, tocador)
  useAtalhos(tocador, procurando, sessao)
  const focarDepois = useFocoDepois(raiz, procurando, marcado?.id ?? null)
  const aoVoltar = useCallback(
    (id: string | undefined) =>
      focarDepois(id ? `[data-som="${id}"]` : RESERVA),
    [focarDepois],
  )

  const itens = useMemo((): Item[] => {
    if (marcado?.solto) {
      const { solto } = marcado
      const origem = sons.find((s) => s.id === marcado.de)
      return [
        {
          id: marcado.id,
          instante: (solto.ini + solto.fim) / 2,
          tipo: 'solto',
          classe: '',
          fio: 'atual',
          conteudo: (
            <PainelDoTrecho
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
                  tirar(origem, aoVoltar)
                  fecharTrecho()
                  focarDesfazer()
                })
              }
            />
          ),
        },
      ]
    }
    if (!procurando && !sons.length) {
      const conteudo = falha ? (
        <Falhou falha={falha} aoTentar={tentarDeNovo} />
      ) : (
        <SemSons ligada={!!busca} aoMarcar={marcarAqui} />
      )
      return [{ id: 'sem-sons', instante: 0, tipo: 'sem-fio', classe: '', fio: '', conteudo }]
    }
    return sons.map((som) => ({
      id: som.id,
      instante: som.instante,
      tipo: 'som',
      classe: som.estado,
      fio: som.estado,
      conteudo: (
        <LinhaDoSom
          som={som}
          acoes={
            <Acoes
              som={som}
              salvos={salvos}
              procurando={procurando}
              parecidos={busca ? 'Ver parecidos' : 'Abrir o trecho'}
              aoVerParecidos={() => verParecidos(som)}
              aoConfirmar={() => {
                confirmar(som, aoVoltar)
                focarDepois(`[data-som="${som.id}"]`)
                focarDesfazer()
              }}
              aoApagar={() => {
                tirar(som, aoVoltar)
                if (!focarDesfazer()) focarDepois('.vazio .bt, [data-marcar]')
              }}
            />
          }
          aoIr={() => {
            if (!procurando) tocador.tocarDe(som.instante)
          }}
        />
      ),
    }))
  }, [
    marcado,
    sons,
    procurando,
    falha,
    busca,
    midia,
    tocador,
    salvos,
    fecharTrecho,
    resolver,
    marcarAqui,
    tentarDeNovo,
    verParecidos,
    confirmar,
    tirar,
    focarDepois,
    aoVoltar,
  ])

  const classes = [
    'folha',
    procurando && 'procurando',
    presa(video) && 'presa',
    solto && 'marcando',
    !sons.length && 'sem-sons',
  ]
  // As marcas sem nome são da pessoa: não entram na conta do que a busca achou.
  const achados = sons.filter((s) => s.estado !== 'semnome').length
  return (
    <div ref={raiz} className={classes.filter(Boolean).join(' ')}>
      <section className="roteiro" aria-label="Sons">
        <header className="cabeca">
          {procurando ? (
            <>
              <h1 className="so-leitor">Procurando os sons</h1>
              <p
                role="progressbar"
                aria-label="Procurando os sons"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(andamento * 100)}
              >
                Procurando, {Math.round(andamento * 100)}%
              </p>
              <Botao className="puro" onClick={sessao.cancelar}>
                Cancelar
              </Botao>
            </>
          ) : (
            <h1>
              {achados > 0 && `${plural(achados, 'som', 'sons')} em `}
              {midia.arquivo}
            </h1>
          )}
          {!busca && (sons.length > 0 || solto) && <p className="sem-busca">{FRASE_SEM_BUSCA}</p>}
        </header>
        <Partitura
          midia={midia}
          itens={itens}
          quantos={sons.length}
          atual={atual}
          margem={
            <Margem
              midia={midia}
              andamento={andamento}
              presa={presa(video)}
              trecho={trecho}
              aoMover={moverTrecho}
              aoSoltar={soltarTrecho}
              aoRecomecar={() => {
                tocador.pausar()
                fecharTrecho()
              }}
            />
          }
        />
      </section>
      <aside className="ao-lado" aria-label="Vídeo">
        <Palco midia={midia} parado={procurando} />
        <Transporte tocador={tocador} />
        <p className="faltou">
          {busca ? 'Faltou algum som?' : 'Ouvir uma parte?'}
          <Botao
            className="principal"
            data-marcar=""
            title="Marcar o trecho onde o vídeo está (M)"
            onClick={marcarAqui}
          >
            Marcar trecho
          </Botao>
        </p>
      </aside>
    </div>
  )
}

function SemSons({ ligada, aoMarcar }: { ligada: boolean; aoMarcar: () => void }) {
  return (
    <div className="vazio">
      <h2 className="nome">{ligada ? 'Nenhum som do catálogo aqui' : FRASE_SEM_BUSCA}</h2>
      <p>
        {ligada
          ? 'Ouviu algum? Marque o trecho e compare com os mais parecidos.'
          : 'Por enquanto dá para tocar o vídeo, marcar um trecho e ouvir só ele.'}
      </p>
      <Botao className="cheio" data-marcar="" onClick={aoMarcar}>
        Marcar trecho
      </Botao>
    </div>
  )
}

interface PropsDaFalha {
  falha: 'baixar' | 'parou'
  aoTentar: () => void
}
const Falhou = ({ falha, aoTentar }: PropsDaFalha) => (
  <div className="vazio">
    <h2 className="nome">
      {falha === 'baixar' ? 'Não deu para baixar a lista de sons' : 'A busca parou antes do fim'}
    </h2>
    <p>
      {falha === 'baixar'
        ? 'Confira a internet e tente de novo. Se não der, recarregue a página e abra o vídeo.'
        : 'O vídeo continua aberto: dá para procurar de novo.'}
    </p>
    <Botao className="cheio" onClick={aoTentar}>
      Tentar de novo
    </Botao>
  </div>
)

interface PropsDaLinha {
  som: SomNaTela
  acoes: ReactElement
  aoIr: () => void
}
const LinhaDoSom = ({ som, acoes, aoIr }: PropsDaLinha) => (
  <>
    <button type="button" className="vai" data-som={som.id} onClick={aoIr}>
      <span className="instante">{tempo(som.instante)}</span>{' '}
      <span className="nome">
        {som.estado === 'talvez' && <i>Talvez </i>}
        {som.estado === 'semnome' ? 'Sem nome, pedido copiado' : som.nome}
      </span>
    </button>
    {acoes}
  </>
)

interface PropsDasAcoes {
  som: SomNaTela
  salvos: Salvos
  procurando: boolean
  parecidos: string
  aoVerParecidos: () => void
  aoConfirmar: () => void
  aoApagar: () => void
}
function Acoes(props: PropsDasAcoes) {
  const { som, salvos, procurando, parecidos, aoVerParecidos, aoConfirmar, aoApagar } = props
  if (som.estado === 'semnome')
    return (
      <div className="acoes">
        <Botao className="principal" onClick={aoVerParecidos}>
          {parecidos}
        </Botao>
        <span className="vaga" />
        <BotaoIcone icone="fechar" title="Apagar marca" onClick={aoApagar} />
      </div>
    )
  if (som.estado === 'talvez')
    return (
      <div className="acoes">
        <NaoE nome={som.nome} disabled={procurando} onClick={aoVerParecidos} />
        <Botao className="principal" aria-label={`É este: ${som.nome}`} onClick={aoConfirmar}>
          É este
        </Botao>
        <AbrirPagina {...som} />
        <span className="vaga" />
      </div>
    )
  return (
    <div className="acoes">
      <NaoE nome={som.nome} disabled={procurando} onClick={aoVerParecidos} />
      <CopiarNome nome={som.nome} />
      <AbrirPagina {...som} />
      <Salvar nome={som.nome} salvo={salvos.tem(som.pagina)} aoMudar={() => salvos.mudar(som)} />
    </div>
  )
}

interface PropsDoNaoE {
  nome: string
  disabled: boolean
  onClick: () => void
}
const NaoE = ({ nome, ...resto }: PropsDoNaoE) => (
  <Botao aria-label={`Não é ${nome}, ver parecidos`} {...resto}>
    Não é
  </Botao>
)

/** O teclado usa o botão de tocar; clicar na imagem é um atalho do mouse. */
function Palco({ midia, parado }: { midia: Midia; parado: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => midia.montar(ref.current!), [midia])
  return (
    <div
      ref={ref}
      className="palco"
      style={{ '--proporcao': midia.proporcao }}
      onClick={() => {
        if (!parado) midia.tocador.alternar()
      }}
    />
  )
}

function Transporte({ tocador }: { tocador: Tocador }) {
  const tocando = useTocador(tocador, (t) => t.tocando)
  const mudo = useTocador(tocador, (t) => t.mudo)
  const agora = useTocador(tocador, (t) => tempo(t.tempo))
  return (
    <div className="transporte">
      <BotaoIcone
        className="tocar"
        data-tocar=""
        icone={tocando ? 'pausar' : 'tocar'}
        title={tocando ? 'Pausar' : 'Tocar'}
        onClick={() => tocador.alternar()}
      />
      <span className="relogio">
        <span className="agora">{agora}</span> / {tempoCurto(tocador.duracao)}
      </span>
      <BotaoIcone
        icone={mudo ? 'mudo' : 'som'}
        title={mudo ? 'Ligar o som' : 'Tirar o som'}
        onClick={() => tocador.porMudo(!mudo)}
      />
    </div>
  )
}

type Raiz = React.RefObject<HTMLDivElement | null>

/** Enquanto toca, mantém o nome de agora à vista. */
function useSeguirAtual(raiz: Raiz, atual: string | null, tocador: Tocador) {
  useEffect(() => {
    const linha = raiz.current!.querySelector('.linha.atual')
    if (!atual || !linha || !tocador.tocando) return
    const { top, bottom } = linha.getBoundingClientRect()
    const teto = telaPequena()
      ? raiz.current!.querySelector('.ao-lado')!.getBoundingClientRect().bottom
      : 0
    if (top >= teto && bottom <= window.innerHeight) return
    const calmo = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    linha.scrollIntoView({ block: 'center', behavior: calmo ? 'auto' : 'smooth' })
  }, [raiz, atual, tocador])
}

function useAtalhos(tocador: Tocador, procurando: boolean, sessao: Sessao) {
  const { fecharTrecho, marcarAqui } = sessao
  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return fecharTrecho()
      const alvo = e.target as Element
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
      if (alvo.closest('input, textarea')) return
      // Espaço toca e pausa como num editor; nos nomes, quem leva até o som é o Enter.
      if (e.key === ' ' && !procurando && (!alvo.closest('button, a') || alvo.closest('.vai'))) {
        e.preventDefault()
        tocador.alternar()
      }
      if (e.key.toLowerCase() === 'm') {
        e.preventDefault()
        marcarAqui()
      }
    }
    // O botão do nome só clica quando o espaço sobe.
    const aoSoltar = (e: KeyboardEvent) => {
      if (e.key === ' ' && (e.target as Element).closest('.vai')) e.preventDefault()
    }
    // Com a aba escondida, ninguém para o trecho no fim nem conta o tempo do exemplo.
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
  }, [tocador, procurando, fecharTrecho, marcarAqui])
}

/** Quando o elemento com o foco some da tela, leva o foco para o lugar que continua o trabalho. */
function useFocoDepois(raiz: Raiz, procurando: boolean, trecho: string | null) {
  const alvo = useRef<string | null>(null)
  const antes = useRef({ procurando, trecho })
  useEffect(() => {
    const { procurando: procurava, trecho: tinha } = antes.current
    antes.current = { procurando, trecho }
    if (procurava && !procurando && !trecho) alvo.current = '[data-tocar]'
    if (tinha && !trecho) alvo.current = RESERVA
    if (!alvo.current) return
    const foco = document.activeElement
    // Se a pessoa já está em outro lugar, como no topo da página, fica onde está.
    if (foco === document.body || foco?.contains(raiz.current) || raiz.current!.contains(foco))
    {
      const achar = (seletor: string) => raiz.current!.querySelector<HTMLElement>(seletor)
      // Se o alvo sumiu, fica numa linha: durante a busca não há "Marcar trecho".
      const alvos = [alvo.current, '.linha.atual .vai', '.linhas .vai', RESERVA]
      alvos.map(achar).find(Boolean)?.focus({ preventScroll: true })
    }
    alvo.current = null
  })
  return useCallback((seletor: string) => {
    alvo.current = seletor
  }, [])
}

interface PropsAbrindo {
  arquivo: string
  aoCancelar: () => void
}
/** O vídeo está sendo lido: a folha já aparece, ainda sem onda. */
export const Abrindo = ({ arquivo, aoCancelar }: PropsAbrindo) => (
  <div className="folha procurando" aria-busy="true">
    <section className="roteiro">
      <header className="cabeca">
        <h1>Abrindo {arquivo}</h1>
        <Botao className="puro" onClick={aoCancelar}>
          Cancelar
        </Botao>
      </header>
    </section>
    <aside className="ao-lado">
      <div className="palco" />
    </aside>
  </div>
)
