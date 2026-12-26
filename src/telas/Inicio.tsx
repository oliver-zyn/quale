import './inicio.css'
import { useEffect, useRef, useState } from 'react'
import { SONS_DA_ABERTURA } from '../abertura/sons.ts'
import { Toque } from '../abertura/toque.ts'
import { FRASE_SEM_BUSCA } from '../busca/ligada.ts'
import { LIMITE_INTEIRO_MB, LIMITE_INTEIRO_MINUTOS } from '../midia/leitura.ts'
import type { MotivoDaRecusa } from '../midia/recusa.ts'
import { ACEITOS, LIMITE_GB, LIMITE_MINUTOS } from '../midia/video.ts'
import { Bloco, Escala, setasNaMesa } from '../pecas/Bloco.tsx'
import { DESCRICAO } from '../site.ts'
import { avisar, dizer } from '../util/avisos.ts'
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
    'Este vídeo é longo demais para este navegador',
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
  const [frase, texto] = recusa
    ? RECUSAS[recusa.motivo](recusa.arquivo)
    : ['Qual é o nome daquele som?', DESCRICAO]
  const noToque = window.matchMedia(NO_TOQUE).matches

  return (
    <div className={`abertura${recusa ? ' recusado' : ''}`}>
      <div className="tampa">
        <div className="fala" role={recusa ? 'alert' : undefined}>
          <h1>{frase}</h1>
          <p>{texto}</p>
          {!recusa && !buscaLigada && <p>{FRASE_SEM_BUSCA}</p>}
        </div>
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
          {!noToque && <p className="solte">Solte o vídeo aqui</p>}
          <label className="bt cheio" htmlFor="arquivo">
            {recusa ? 'Escolher outro vídeo' : 'Escolher vídeo'}
          </label>
          <p>O vídeo não sai do seu {noToque ? 'celular' : 'computador'}.</p>
        </section>
      </div>
      {!recusa && <Demonstracao aoVerCreditos={aoVerCreditos} />}
    </div>
  )
}

/** Quanto cada botão fica aceso no passeio da abertura, em milissegundos. */
const PASSEIO = 420
/** Um arquivo que chega antes disto, em milissegundos, não mostra "Carregando". */
const PACIENCIA = 250

/** Uma mesa que toca de verdade, com as gravações da abertura. */
function Demonstracao({ aoVerCreditos }: { aoVerCreditos: () => void }) {
  const [aceso, setAceso] = useState(-1)
  const [esperando, setEsperando] = useState(-1)
  const passeio = useRef(0)
  const toque = useRef<Toque | null>(null)
  /** O último botão apertado. `baixando` até o som começar. */
  const pedido = useRef({ qual: -1, baixando: false, controle: new AbortController() })

  // Ao abrir, os botões acendem um a um, uma vez só, para mostrar que são de apertar.
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let i = 0
    const passo = () => {
      const acabou = i === SONS_DA_ABERTURA.length
      setAceso(acabou ? -1 : i++)
      if (!acabou) passeio.current = window.setTimeout(passo, PASSEIO)
    }
    passeio.current = window.setTimeout(passo, PASSEIO)
    return () => clearTimeout(passeio.current)
  }, [])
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
    setAceso(qual)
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
      await toque.current.tocar(arquivo, sinal, chegou)
    } catch {
      chegou()
      if (!sinal.aborted) avisar(`Não deu para tocar ${nome}. Confira a internet e tente de novo`)
    }
    if (!sinal.aborted) setAceso(-1)
  }

  return (
    <section className="demonstracao" aria-labelledby="sons-de-exemplo">
      <div className="linha-cabeca">
        <h2 id="sons-de-exemplo">Sons de exemplo. Aperte para ouvir.</h2>
        <Escala />
      </div>
      <ol className="mesa" onKeyDown={setasNaMesa}>
        {SONS_DA_ABERTURA.map(({ nome, tom }, i) => (
          <Bloco
            key={nome}
            tom={tom}
            atual={i === aceso}
            aria-current={undefined}
            aria-busy={i === esperando}
            aria-label={`${i === esperando ? 'Carregando' : 'Tocar'} o exemplo ${nome}`}
            onClick={() => void apertar(i)}
          >
            <span className="nome">{nome}</span>
            {i === esperando && <span className="esperando">Carregando</span>}
          </Bloco>
        ))}
      </ol>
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
    </section>
  )
}
