import './video.css'
import { useCallback, useEffect, useMemo, useRef } from 'react'
import { FRASE_SEM_BUSCA } from '../busca/ligada.ts'
import type { Midia } from '../midia/midia.ts'
import type { Tocador } from '../midia/tocador.ts'
import { useTocador } from '../midia/useTocador.ts'
import { Bloco, Escala, setasNaMesa } from '../pecas/Bloco.tsx'
import { AbrirPagina, Botao, BotaoIcone, Salvar, useCopiarNome } from '../pecas/Botoes.tsx'
import { PainelDoSom } from '../pecas/PainelDoSom.tsx'
import { useTons } from '../tons/useTons.ts'
import { focarDesfazer } from '../util/avisos.ts'
import { plural, tempo, tempoCurto } from '../util/texto.ts'
import { PainelDoTrecho } from './PainelDoTrecho.tsx'
import type { SomComNome, SomNaTela } from './sons.ts'
import { pedacoDoSom, somDaVez } from './sons.ts'
import { Trilha } from './Trilha.tsx'
import type { Abrindo as LeituraEmCurso, Sessao, VideoAberto } from './useSessao.ts'

export interface Salvos {
  tem: (pagina: string) => boolean
  mudar: (som: SomComNome) => void
}

const DA_VEZ = '[data-som][aria-current]'
/** Para onde o foco vai quando o alvo não está mais na tela. */
const RESERVA = [DA_VEZ, '[data-som]', '.vazio .bt', '[data-marcar]']
/** Com poucos sons os botões crescem; com muitos, encolhem. */
const POUCOS = 4
const MUITOS = 14

const nomeNaTela = (som: SomNaTela) =>
  som.estado === 'semnome' ? 'Sem nome, pedido copiado' : som.nome

interface Props {
  video: VideoAberto
  sessao: Sessao
  salvos: Salvos
}

export function TelaDoVideo({ video, sessao, salvos }: Props) {
  const { midia, busca, andamento, falha, sons, escolhido, trecho } = video
  const { tocador } = midia
  const { marcarAqui, fecharTrecho, resolver, tentarDeNovo, tocarSom, alternar } = sessao
  const procurando = andamento != null
  const solto = trecho?.solto ?? null
  // Enquanto a pessoa arrasta, a mesa não muda.
  const marcado = solto && trecho
  const raiz = useRef<HTMLDivElement>(null)
  const tomDe = useTons()

  // Durante a busca o vídeo está parado, e a vez é só de quem a pessoa escolher.
  const atual = useTocador(tocador, (t) => {
    if (solto) return null
    if (procurando) return sons.find((s) => s.id === escolhido)?.id ?? null
    return somDaVez(sons, escolhido, t.tempo)?.id ?? null
  })
  const som = sons.find((s) => s.id === atual)
  useSeguirAtual(raiz, atual, tocador)
  useAtalhos(tocador, procurando, sessao)
  const focarDepois = useFocoDepois(raiz, procurando, marcado?.id ?? null)
  const aoVoltar = useCallback(
    (id: string | undefined) => focarDepois(id ? `[data-som="${id}"]` : DA_VEZ),
    [focarDepois],
  )
  const tomDoSom = (s: SomNaTela) => (s.estado === 'semnome' ? undefined : tomDe(s.pagina))
  const naOnda = useMemo(
    () =>
      sons.map((s) => {
        const { ini, fim } = pedacoDoSom(s)
        const tom = s.estado === 'semnome' ? undefined : tomDe(s.pagina)
        return { instante: ini, dura: fim - ini, tom }
      }),
    [sons, tomDe],
  )

  const origem = marcado ? sons.find((s) => s.id === marcado.de) : undefined
  const tamanho = sons.length <= POUCOS ? ' curta' : sons.length > MUITOS ? ' cheia' : ''
  const classes = [
    'folha',
    procurando && 'procurando',
    solto && 'marcando',
    !sons.length && 'sem-sons',
  ]
  // As marcas sem nome são da pessoa: não entram na conta do que a busca achou.
  const achados = sons.filter((s) => s.estado !== 'semnome').length
  return (
    <div
      ref={raiz}
      className={classes.filter(Boolean).join(' ')}
      style={{ '--proporcao': midia.proporcao }}
    >
      <div className="aparelho">
        <section className="lado" aria-label="Vídeo">
          <Palco midia={midia} aoTocar={procurando ? undefined : alternar} />
          {procurando ? (
            <div className="controles buscando">
              <Andamento nome="Procurando os sons" texto="Procurando" parte={andamento} />
              <Botao onClick={sessao.cancelar}>Cancelar</Botao>
            </div>
          ) : (
            <Controles tocador={tocador} aoTocar={alternar} aoMarcar={marcarAqui} />
          )}
        </section>
        <div className="leitura">
          {som && (
            <PainelDoSom
              rotulo="Som escolhido"
              instante={tempo(som.instante)}
              talvez={som.estado === 'talvez'}
              nome={nomeNaTela(som)}
            >
              <Acoes
                som={som}
                salvos={salvos}
                procurando={procurando}
                parecidos={busca ? 'Ver parecidos' : 'Abrir o trecho'}
                aoVerParecidos={() => sessao.verParecidos(som)}
                aoConfirmar={() => {
                  sessao.confirmar(som, aoVoltar)
                  focarDepois(`[data-som="${som.id}"]`)
                  focarDesfazer()
                }}
                aoApagar={() => {
                  sessao.tirar(som, aoVoltar)
                  if (!focarDesfazer()) focarDepois(DA_VEZ)
                }}
              />
            </PainelDoSom>
          )}
          <Trilha
            midia={midia}
            andamento={andamento}
            trecho={trecho}
            sons={naOnda}
            aoIr={sessao.irParaInstante}
            aoMover={sessao.moverTrecho}
            aoSoltar={sessao.soltarTrecho}
            aoRecomecar={sessao.recomecarTrecho}
          />
        </div>
      </div>
      <section className="tampo" aria-label="Sons">
        {marcado ? (
          <h1 className="so-leitor">{midia.arquivo}</h1>
        ) : (
          <header className="linha-cabeca">
            <div className="cabeca">
              <h1>
                {achados > 0 && `${plural(achados, 'som', 'sons')} em `}
                {midia.arquivo}
              </h1>
              {!busca && sons.length > 0 && <p className="sem-busca">{FRASE_SEM_BUSCA}</p>}
            </div>
            {sons.length > 0 && <Escala />}
          </header>
        )}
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
        ) : sons.length ? (
          <ol className={`mesa${tamanho}`} aria-label="Sons do vídeo" onKeyDown={setasNaMesa}>
            {sons.map((s) => (
              <Bloco
                key={s.id}
                data-som={s.id}
                tom={tomDoSom(s)}
                estado={s.estado}
                atual={s.id === atual}
                onClick={() => tocarSom(s)}
              >
                <span className="nome">
                  {s.estado === 'talvez' && <i>Talvez </i>}
                  {nomeNaTela(s)}
                </span>{' '}
                <span className="instante">{tempo(s.instante)}</span>
              </Bloco>
            ))}
          </ol>
        ) : procurando ? null : falha ? (
          <Falhou falha={falha} aoTentar={tentarDeNovo} />
        ) : (
          <SemSons ligada={!!busca} aoMarcar={marcarAqui} />
        )}
      </section>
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

function SemSons({ ligada, aoMarcar }: { ligada: boolean; aoMarcar: () => void }) {
  return (
    <div className="vazio">
      <h2 className="nome titulo">{ligada ? 'Nenhum som do catálogo aqui' : FRASE_SEM_BUSCA}</h2>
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
    <h2 className="nome titulo">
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

interface PropsDasAcoes {
  som: SomNaTela
  salvos: Salvos
  procurando: boolean
  parecidos: string
  aoVerParecidos: () => void
  aoConfirmar: () => void
  aoApagar: () => void
}
/**
 * O primeiro botão é a ação da vez. Ele é o mesmo em todo som: com o vídeo tocando, o som da vez muda,
 * e quem está no teclado não perde o lugar.
 */
function Acoes(props: PropsDasAcoes) {
  const { som, salvos, procurando, parecidos, aoVerParecidos, aoConfirmar, aoApagar } = props
  const copiar = useCopiarNome()
  if (som.estado === 'semnome')
    return (
      <>
        <Botao key="vez" className="cheio" disabled={procurando} onClick={aoVerParecidos}>
          {parecidos}
        </Botao>
        <BotaoIcone key="apagar" icone="fechar" title="Apagar marca" onClick={aoApagar} />
      </>
    )
  const { nome, pagina } = som
  const certo = som.estado === 'certo'
  const vez = certo
    ? copiar(nome)
    : { 'aria-label': `É este: ${nome}`, onClick: aoConfirmar, children: 'É este' }
  return (
    <>
      <Botao key="vez" className="cheio" {...vez} />
      <Botao
        key="nao"
        className="puro"
        aria-label={`Não é ${nome}, ver parecidos`}
        disabled={procurando}
        onClick={aoVerParecidos}
      >
        Não é
      </Botao>
      <AbrirPagina key="abrir" nome={nome} pagina={pagina} />
      {certo && (
        <Salvar
          key="salvar"
          nome={nome}
          salvo={salvos.tem(pagina)}
          aoMudar={() => salvos.mudar(som)}
        />
      )}
    </>
  )
}

/** O teclado usa o botão de tocar; clicar na imagem é um atalho do mouse. */
function Palco({ midia, aoTocar }: { midia: Midia; aoTocar: (() => void) | undefined }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => midia.montar(ref.current!), [midia])
  return <div ref={ref} className="palco" onClick={aoTocar} />
}

interface PropsDosControles {
  tocador: Tocador
  aoTocar: () => void
  aoMarcar: () => void
}
function Controles({ tocador, aoTocar, aoMarcar }: PropsDosControles) {
  const tocando = useTocador(tocador, (t) => t.tocando)
  const mudo = useTocador(tocador, (t) => t.mudo)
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
      <Botao
        className="marcar"
        data-marcar=""
        title="Faltou algum som? Marque o trecho onde o vídeo está (M)"
        onClick={aoMarcar}
      >
        Marcar trecho
      </Botao>
      <BotaoIcone
        className="mudo"
        icone={mudo ? 'mudo' : 'som'}
        title={mudo ? 'Ligar o som' : 'Tirar o som'}
        onClick={() => tocador.porMudo(!mudo)}
      />
    </div>
  )
}

type Raiz = React.RefObject<HTMLDivElement | null>

/** Enquanto toca, mantém o botão da vez à vista. O que fica preso na tela conta no `scroll-padding`. */
function useSeguirAtual(raiz: Raiz, atual: string | null, tocador: Tocador) {
  useEffect(() => {
    if (!atual || !tocador.tocando) return
    const calmo = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    raiz
      .current!.querySelector(DA_VEZ)
      ?.scrollIntoView({ block: 'nearest', behavior: calmo ? 'auto' : 'smooth' })
  }, [raiz, atual, tocador])
}

function useAtalhos(tocador: Tocador, procurando: boolean, sessao: Sessao) {
  const { fecharTrecho, marcarAqui, alternar } = sessao
  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return fecharTrecho()
      const alvo = e.target as Element
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
      if (alvo.closest('input, textarea')) return
      // Espaço toca e pausa como num editor; na mesa, quem aperta o botão é o Enter.
      const naMesa = alvo.closest('[data-som]')
      if (e.key === ' ' && !procurando && (!alvo.closest('button, a') || naMesa)) {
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
      alvos.find(Boolean)?.focus({ preventScroll: true })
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
/** O vídeo está sendo lido: o aparelho já aparece, ainda sem imagem e sem onda. */
export const Abrindo = ({ arquivo, lido, aoCancelar }: PropsAbrindo) => (
  <div className="folha procurando" aria-busy="true">
    <div className="aparelho">
      <div className="lado">
        <div className="palco" />
        <div className="controles buscando">
          <Andamento nome="Lendo o áudio" texto="Lendo o áudio" parte={lido} />
          <Botao onClick={aoCancelar}>Cancelar</Botao>
        </div>
      </div>
      <div className="leitura">
        <div className="trilha" />
      </div>
    </div>
    <section className="tampo">
      <header className="linha-cabeca">
        <h1 className="cabeca">Abrindo {arquivo}</h1>
      </header>
    </section>
  </div>
)
