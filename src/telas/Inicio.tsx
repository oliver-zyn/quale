import './inicio.css'
import { useEffect, useRef, useState } from 'react'
import { FRASE_SEM_BUSCA } from '../busca/ligada.ts'
import { MESA_DE_EXEMPLO } from '../exemplo/mesa.ts'
import { SomGerado } from '../exemplo/som.ts'
import { ACEITOS, LIMITE_MB, LIMITE_MINUTOS, type MotivoDaRecusa } from '../midia/video.ts'
import { Bloco, Escala, setasNaMesa } from '../pecas/Bloco.tsx'
import { Botao } from '../pecas/Botoes.tsx'
import { DESCRICAO } from '../site.ts'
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
    `${a} passa de ${LIMITE_MB} MB. Exporte um arquivo menor ou só a parte que interessa.`,
  ],
  duracao: (a) => [
    'Este vídeo é longo demais',
    `${a} passa de ${LIMITE_MINUTOS} minutos. Exporte só a parte que interessa.`,
  ],
}

/** No celular e no tablet não há arquivo para arrastar, e o vídeo está no aparelho da mão. */
const NO_TOQUE = '(hover: none) and (pointer: coarse)'

interface Props {
  recusa: Recusa | null
  /** Se a busca nos vídeos da pessoa já existe. */
  buscaLigada: boolean
  aoEscolher: (arquivo: File) => void
  aoVerExemplo: () => void
}

export function Inicio({ recusa, buscaLigada, aoEscolher, aoVerExemplo }: Props) {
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
          <Botao className="exemplo" onClick={aoVerExemplo}>
            Ver com um exemplo
          </Botao>
          <p>O vídeo não sai do seu {noToque ? 'celular' : 'computador'}.</p>
        </section>
      </div>
      {!recusa && <Demonstracao />}
    </div>
  )
}

/** Quanto cada botão fica aceso, em milissegundos: ao abrir a página e quando a pessoa aperta. */
const PASSEIO = 420
const APERTADO = 900

/** Uma mesa que toca de verdade, com sons gerados na hora. Nenhum áudio do catálogo está no site. */
function Demonstracao() {
  const [aceso, setAceso] = useState(-1)
  const relogio = useRef(0)
  const som = useRef<SomGerado | null>(null)

  // Ao abrir, os botões acendem um a um, uma vez só, para mostrar que são de apertar.
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let i = 0
    const passo = () => {
      const acabou = i === MESA_DE_EXEMPLO.length
      setAceso(acabou ? -1 : i++)
      if (!acabou) relogio.current = window.setTimeout(passo, PASSEIO)
    }
    relogio.current = window.setTimeout(passo, PASSEIO)
    return () => clearTimeout(relogio.current)
  }, [])
  useEffect(
    () => () => {
      som.current?.fechar()
      som.current = null
    },
    [],
  )

  const apertar = (i: number) => {
    som.current ??= new SomGerado()
    som.current.ligar()
    som.current.tocar(MESA_DE_EXEMPLO[i]!.tipo)
    setAceso(i)
    clearTimeout(relogio.current)
    relogio.current = window.setTimeout(() => setAceso(-1), APERTADO)
  }

  return (
    <section className="demonstracao" aria-labelledby="sons-de-exemplo">
      <div className="linha-cabeca">
        <h2 id="sons-de-exemplo">Sons de exemplo. Aperte para ouvir.</h2>
        <Escala />
      </div>
      <ol className="mesa" onKeyDown={setasNaMesa}>
        {MESA_DE_EXEMPLO.map(({ nome, tom }, i) => (
          <Bloco
            key={nome}
            tom={tom}
            atual={i === aceso}
            aria-current={undefined}
            aria-label={`Tocar o exemplo ${nome}`}
            onClick={() => apertar(i)}
          >
            <span className="nome">{nome}</span>
          </Bloco>
        ))}
      </ol>
    </section>
  )
}
