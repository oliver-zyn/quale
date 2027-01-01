import './inicio.css'
import type { RefObject } from 'react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { SONS_DA_ABERTURA } from '../abertura/sons.ts'
import { Toque } from '../abertura/toque.ts'
import { FRASE_SEM_BUSCA } from '../busca/ligada.ts'
import { LIMITE_INTEIRO_MB, LIMITE_INTEIRO_MINUTOS } from '../midia/leitura.ts'
import type { MotivoDaRecusa } from '../midia/recusa.ts'
import { LIMITE_GB, LIMITE_MINUTOS } from '../midia/limites.ts'
import { ACEITOS } from '../midia/video.ts'
import { Contorno } from '../pecas/Contorno.tsx'
import { setasNaLista } from '../pecas/Item.tsx'
import { barra, useDesenho } from '../pecas/useDesenho.ts'
import { DESCRICAO } from '../site.ts'
import { avisar, dizer } from '../util/avisos.ts'
import { cor, medida } from '../util/medida.ts'
import { calmo } from '../util/movimento.ts'
import { prende } from '../util/numeros.ts'
import type { Recusa } from './useSessao.ts'

const RECUSAS: Record<MotivoDaRecusa, (arquivo: string) => [titulo: string, texto: string]> = {
  formato: (a) => [
    'Não dá para abrir este formato',
    `${a} não é MP4, MOV nem WebM. Exporte de novo em MP4.`,
  ],
  ilegivel: (a) => [
    'Não dá para abrir este vídeo',
    `O navegador não conseguiu ler ${a}. Exporte de novo em MP4.`,
  ],
  'sem-audio': (a) => [
    'Este vídeo não tem áudio',
    `${a} está sem faixa de som. Confira se o áudio foi exportado junto.`,
  ],
  'audio-ilegivel': (a) => [
    'Não dá para ler o som deste vídeo',
    `O navegador não conhece o formato do áudio de ${a}. Exporte de novo em MP4.`,
  ],
  tamanho: (a) => [
    'Este vídeo é grande demais',
    `${a} passa de ${LIMITE_GB} GB. Exporte um arquivo menor ou só a parte que interessa.`,
  ],
  duracao: (a) => [
    'Este vídeo é longo demais',
    `${a} passa de ${LIMITE_MINUTOS} minutos. Exporte só a parte que interessa.`,
  ],
  'so-curto': (a) => [
    'Este vídeo passa do limite deste navegador',
    `Aqui o limite é de ${LIMITE_INTEIRO_MINUTOS} minutos e ${LIMITE_INTEIRO_MB} MB, e ${a} passa disso. Tente no Chrome do computador, exporte de novo em MP4 ou só a parte que interessa.`,
  ],
  leitura: (a) => [
    'A leitura do áudio parou',
    `Não deu para ler o som de ${a}. Confira a internet, recarregue a página e tente de novo.`,
  ],
}

/** No celular e no tablet não há arquivo para arrastar, e o vídeo está no aparelho da mão. */
const NO_TOQUE = '(hover: none) and (pointer: coarse)'

interface Props {
  recusa: Recusa | null
  /** Se a busca nos vídeos da pessoa já existe. */
  buscaLigada: boolean
  aoEscolher: (arquivo: File) => void
  aoVerCreditos: () => void
}

export function Inicio({ recusa, buscaLigada, aoEscolher, aoVerCreditos }: Props) {
  if (!recusa)
    return (
      <Abertura buscaLigada={buscaLigada} aoEscolher={aoEscolher} aoVerCreditos={aoVerCreditos} />
    )
  const [titulo, texto] = RECUSAS[recusa.motivo](recusa.arquivo)
  return (
    <div className="abertura recusado">
      <section className="lupa solta">
        <div className="fala" role="alert">
          <h1>{titulo}</h1>
          <p>{texto}</p>
        </div>
        <Escolha rotulo="Escolher outro vídeo" aoEscolher={aoEscolher} />
      </section>
    </div>
  )
}

interface PropsDaEscolha {
  rotulo: string
  aoEscolher: (arquivo: File) => void
}
function Escolha({ rotulo, aoEscolher }: PropsDaEscolha) {
  const noToque = window.matchMedia(NO_TOQUE).matches
  return (
    <section className="escolha" aria-label="Escolher o vídeo">
      <input
        type="file"
        id="arquivo"
        className="so-leitor"
        accept={ACEITOS}
        onChange={(e) => {
          const arquivo = e.target.files?.[0]
          // Sem limpar, escolher o mesmo arquivo de novo não avisa.
          e.target.value = ''
          if (arquivo) aoEscolher(arquivo)
        }}
      />
      <label className="bt cheio" htmlFor="arquivo">
        {rotulo}
        {!noToque && <small>ou solte o arquivo aqui</small>}
      </label>
      <p>O vídeo não sai do seu {noToque ? 'celular' : 'computador'}.</p>
    </section>
  )
}

/** Quanto a lupa fica em cada som no passeio da abertura, em milissegundos. */
const PASSEIO = 420
/** Um arquivo que chega antes disto, em milissegundos, não mostra "Carregando". */
const PACIENCIA = 250
/** O som em que a lupa descansa. No celular, um dos que aparecem sem rolar. */
const descanso = () => (window.matchMedia('(max-width: 760px)').matches ? 1 : 5)

/** Uma lupa que toca de verdade, com as gravações da abertura. */
function Abertura({ buscaLigada, aoEscolher, aoVerCreditos }: Omit<Props, 'recusa'>) {
  const fila = useRef<HTMLOListElement>(null)
  const painel = useRef<HTMLElement>(null)
  const { apontado, tocando, dura, esperando, apertar } = useExemplos(fila)
  return (
    <div className="abertura">
      <h2 className="so-leitor">Sons de exemplo</h2>
      <ol ref={fila} className="exemplos" onKeyDown={setasNaLista}>
        {SONS_DA_ABERTURA.map(({ nome, forma }, i) => (
          <li
            key={nome}
            className={`exemplo${i === apontado ? ' atual' : ''}${i === tocando ? ' tocando' : ''}`}
          >
            <button
              type="button"
              aria-busy={i === esperando}
              aria-label={`${i === esperando ? 'Carregando' : 'Tocar'} o exemplo ${nome}`}
              onClick={() => void apertar(i)}
            >
              <Forma
                forma={forma}
                atual={i === apontado}
                dura={i === tocando && !calmo() ? dura : 0}
              />
              <span className="rotulo">
                <span className="nome">{nome}</span>
                {i === esperando && <span className="esperando">Carregando</span>}
              </span>
            </button>
          </li>
        ))}
      </ol>
      <section ref={painel} className="lupa">
        <div className="fala">
          <h1>Qual é o nome daquele som?</h1>
          <p>{DESCRICAO}</p>
          {!buscaLigada && <p>{FRASE_SEM_BUSCA}</p>}
          <p className="resposta">
            Este se chama <b>{SONS_DA_ABERTURA[apontado]!.nome}</b>
          </p>
        </div>
        <Escolha rotulo="Escolher vídeo" aoEscolher={aoEscolher} />
      </section>
      <p className="rodape">
        Aperte um som para ouvir.{' '}
        <a
          className="link-dos-creditos"
          href="#creditos"
          onClick={(e) => {
            e.preventDefault()
            aoVerCreditos()
          }}
        >
          Créditos dos sons
        </a>
      </p>
      <Contorno
        onda={fila}
        painel={painel}
        pedaco={String(apontado)}
        pontas={(onda) => {
          // Rolada para fora da tela, a onda de agora fica apontada pela borda.
          const r = onda.children[apontado]!.getBoundingClientRect()
          const { left, width } = onda.getBoundingClientRect()
          return [prende(r.left - left, 0, width), prende(r.right - left, 0, width)]
        }}
      />
    </div>
  )
}

/** Os sons de exemplo: qual está na lupa, qual toca e qual ainda baixa. -1 é nenhum. */
function useExemplos(fila: RefObject<HTMLOListElement | null>) {
  const [apontado, setApontado] = useState(descanso)
  const [{ tocando, dura }, setTocando] = useState({ tocando: -1, dura: 0 })
  const [esperando, setEsperando] = useState(-1)
  const passeio = useRef(0)
  const toque = useRef<Toque | null>(null)
  /** O último som apertado. `baixando` até ele começar. */
  const pedido = useRef({ qual: -1, baixando: false, controle: new AbortController() })

  // Ao abrir, a lupa passa uma vez só pelos sons à vista, para mostrar que são de apertar.
  useEffect(() => {
    if (calmo()) return
    const lugar = fila.current!
    const { right } = lugar.getBoundingClientRect()
    const cabem = [...lugar.children].filter((el) => el.getBoundingClientRect().right <= right + 1)
    let i = 0
    const passo = () => {
      const acabou = i >= cabem.length
      setApontado(acabou ? descanso() : i++)
      if (!acabou) passeio.current = window.setTimeout(passo, PASSEIO)
    }
    passeio.current = window.setTimeout(passo, PASSEIO)
    return () => clearTimeout(passeio.current)
  }, [fila])
  useEffect(
    () => () => {
      pedido.current.controle.abort()
      toque.current?.fechar()
      toque.current = null
    },
    [],
  )

  const apertar = async (qual: number) => {
    const antes = pedido.current
    // Apertar de novo enquanto baixa não pode recomeçar o arquivo do zero.
    if (antes.baixando && antes.qual === qual) return
    antes.controle.abort()
    const este = { qual, baixando: true, controle: new AbortController() }
    pedido.current = este
    const { signal: sinal } = este.controle
    const { nome, arquivo } = SONS_DA_ABERTURA[qual]!
    clearTimeout(passeio.current)
    setApontado(qual)
    fila.current!.children[qual]!.scrollIntoView({
      block: 'nearest',
      inline: 'nearest',
      behavior: calmo() ? 'auto' : 'smooth',
    })
    // Aceso desde já: se o arquivo demorar, a pessoa vê que o toque valeu.
    setTocando({ tocando: qual, dura: 0 })
    setEsperando(-1)
    const demora = setTimeout(() => {
      setEsperando(qual)
      dizer(`Carregando ${nome}`)
    }, PACIENCIA)
    const chegou = () => {
      este.baixando = false
      clearTimeout(demora)
      if (!sinal.aborted) setEsperando(-1)
    }
    try {
      toque.current ??= new Toque()
      await toque.current.tocar(arquivo, sinal, (dura) => {
        chegou()
        if (!sinal.aborted) setTocando({ tocando: qual, dura })
      })
    } catch {
      chegou()
      if (!sinal.aborted) avisar(`Não deu para tocar ${nome}. Confira a internet e tente de novo`)
    }
    if (!sinal.aborted) setTocando({ tocando: -1, dura: 0 })
  }
  return { apontado, tocando, dura, esperando, apertar }
}

interface PropsDaForma {
  forma: string
  atual: boolean
  /** Quantos segundos a onda leva para acender, ou 0 para ficar parada. */
  dura: number
}
/** A onda de um som de exemplo. Enquanto ele toca, ela acende da esquerda para a direita. */
function Forma({ forma, atual, dura }: PropsDaForma) {
  const comeco = useRef(0)
  useEffect(() => {
    comeco.current = performance.now()
  }, [dura])
  const ref = useDesenho(
    useCallback(
      (c, l, a) => {
        const passo = medida('--passo-da-onda')
        const grossura = medida('--barra-da-onda')
        const [longe, perto, viva] = [cor('--cor-onda'), cor('--cor-lente'), cor('--cor-lente-som')]
        const n = Math.floor(l / passo)
        const tocou = dura ? (performance.now() - comeco.current) / 1000 / dura : 1
        for (let i = 0; i < n; i++) {
          const de = Math.floor((i * forma.length) / n)
          const ate = Math.max(de + 1, Math.floor(((i + 1) * forma.length) / n))
          const pico = Math.max(...[...forma.slice(de, ate)].map((v) => parseInt(v, 36))) / 35
          const tinta = !atual ? longe : i / n <= tocou ? viva : perto
          barra(c, i * passo, Math.max(grossura, pico * a), a, grossura, tinta)
        }
      },
      [forma, atual, dura],
    ),
    dura > 0,
  )
  return <canvas ref={ref} aria-hidden="true" />
}
