import './inicio.css'
import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { FRASE_SEM_BUSCA } from '../busca/ligada.ts'
import { ACEITOS, LIMITE_MB, LIMITE_MINUTOS, type MotivoDaRecusa } from '../midia/video.ts'
import { Botao } from '../pecas/Botoes.tsx'
import { meioDaBarra, Onda, passoDaOnda } from '../pecas/Onda.tsx'
import { DESCRICAO } from '../site.ts'
import { medida } from '../util/medida.ts'
import { MEIO_DA_LETRA, primeiraLinha } from './medidas.ts'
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

/** Um chiado baixo com um pico na barra `pico`, de onde sai o fio até a pergunta. */
const ondaDeAbertura = (pico: number, n: number) => {
  const passo = passoDaOnda()
  return Float32Array.from({ length: n }, (_, i) => {
    const r = Math.abs((Math.sin(i * 12.9898) * 43758.5453) % 1)
    const d = (i - pico) * passo
    const chiado = 0.08 + 0.16 * r * (0.6 + 0.4 * Math.sin(i * 0.11))
    return Math.max(chiado, d > -passo ? (0.94 - 0.2 * r) * Math.exp(-d / 34) : 0)
  })
}
const ondaMuda = (n: number) => new Float32Array(n)

interface Props {
  recusa: Recusa | null
  /** Se a busca nos vídeos da pessoa já existe. */
  buscaLigada: boolean
  aoEscolher: (arquivo: File) => void
  aoVerExemplo: () => void
}

/** A mesma folha do vídeo, ainda sem nomes: a pergunta sai do pico, e o vídeo entra onde vai ficar. */
export function Inicio({ recusa, buscaLigada, aoEscolher, aoVerExemplo }: Props) {
  const roteiro = useRef<HTMLElement>(null)
  const titulo = useRef<HTMLHeadingElement>(null)
  const [pico, setPico] = useState(0)
  const [largura, setLargura] = useState(0)
  useLayoutEffect(() => {
    const medir = () => {
      const linha = primeiraLinha(titulo.current!)
      const topo = roteiro.current!.getBoundingClientRect().top
      const y = linha.top - topo + linha.height * MEIO_DA_LETRA
      setPico(Math.round(y / passoDaOnda()))
      setLargura(
        titulo.current!.getBoundingClientRect().left -
          roteiro.current!.getBoundingClientRect().left,
      )
    }
    medir()
    const tamanho = new ResizeObserver(medir)
    tamanho.observe(roteiro.current!)
    return () => tamanho.disconnect()
  }, [recusa])
  const picos = useCallback(
    (n: number) => (recusa ? ondaMuda(n) : ondaDeAbertura(pico, n)),
    [recusa, pico],
  )
  const [frase, texto] = recusa
    ? RECUSAS[recusa.motivo](recusa.arquivo)
    : ['Qual é o nome daquele som?', DESCRICAO]

  return (
    <div className={`folha abertura${recusa ? ' erro' : ''}`}>
      <section className="roteiro" ref={roteiro}>
        <div className="margem">
          <Onda picos={picos} />
        </div>
        {!recusa && (
          <svg className="fios" aria-hidden="true">
            <path
              className="atual"
              d={`M0 ${meioDaBarra(pico)}H${Math.max(0, largura - medida('--vao-do-fio'))}`}
            />
          </svg>
        )}
        <div className="fala" role={recusa ? 'alert' : undefined}>
          <h1 ref={titulo}>{frase}</h1>
          <p>{texto}</p>
          {!recusa && !buscaLigada && <p>{FRASE_SEM_BUSCA}</p>}
          {!recusa && <p className="privado">O vídeo não sai do seu computador.</p>}
        </div>
      </section>
      <section className="ao-lado" aria-label="Escolher o vídeo">
        <div className="solta">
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
          <p className="solte">Solte o vídeo aqui</p>
          <label className="bt cheio" htmlFor="arquivo">
            {recusa ? 'Escolher outro vídeo' : 'Escolher vídeo'}
          </label>
          <Botao onClick={aoVerExemplo}>Ver com um exemplo</Botao>
        </div>
      </section>
    </div>
  )
}
