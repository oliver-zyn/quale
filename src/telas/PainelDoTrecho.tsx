import type { FormEvent } from 'react'
import { useEffect, useRef, useState } from 'react'
import type { Busca, SomDoCatalogo } from '../busca/contrato.ts'
import { MAXIMO_DE_CANDIDATOS } from '../busca/contrato.ts'
import { somSeguro } from '../lista/sons.ts'
import type { Midia } from '../midia/midia.ts'
import { Botao, BotaoIcone, OuvirNaPagina } from '../pecas/Botoes.tsx'
import { avisar, focarDesfazer } from '../util/avisos.ts'
import { copiar } from '../util/copiar.ts'
import { textoDoPedido } from '../util/pedido.ts'
import { tempo } from '../util/texto.ts'
import { telaPequena } from './medidas.ts'
import type { TrechoMarcado } from './useSessao.ts'

type Candidatos = SomDoCatalogo[] | 'comparando' | 'falhou'

function useCandidatos(busca: Busca | null, midia: Midia, trecho: TrechoMarcado) {
  const [candidatos, setCandidatos] = useState<Candidatos>('comparando')
  const [faltam, setFaltam] = useState(true)
  const { solto } = trecho
  useEffect(() => {
    if (!busca || !solto) return
    const controle = new AbortController()
    const { signal } = controle
    const mostrar = (achados: SomDoCatalogo[], faltam: boolean) => {
      const servem = achados.map(somSeguro).filter((s) => s !== null)
      if (signal.aborted || (faltam && !servem.length)) return
      setCandidatos(servem.slice(0, MAXIMO_DE_CANDIDATOS))
      setFaltam(faltam)
    }
    setFaltam(true)
    busca
      .candidatos(midia.audio, solto, signal, (achados) => mostrar(achados, true))
      .then(
        (achados) => mostrar(achados, false),
        () => {
          if (!signal.aborted) setCandidatos('falhou')
        },
      )
    return () => controle.abort()
  }, [busca, midia, solto])
  return { candidatos, faltam }
}

interface Props {
  midia: Midia
  busca: Busca | null
  trecho: TrechoMarcado
  /** A busca no vídeo ainda corre. */
  procurando: boolean
  /** O nome que a pessoa já disse que não é. */
  recusado: string | undefined
  aoFechar: () => void
  aoEscolher: (som: SomDoCatalogo) => void
  /** Devolve o "Desfazer", quando a marca tomou o lugar de um nome. */
  aoPedir: () => (() => void) | undefined
  /** Só existe quando o painel veio de um som que já estava na lista. */
  aoTirar: (() => void) | undefined
}

/** A pergunta sobre o trecho marcado. Fica no lugar da lista de nomes. */
export function PainelDoTrecho(props: Props) {
  const { midia, busca, trecho, procurando, recusado, aoFechar, aoEscolher, aoPedir, aoTirar } =
    props
  const [pedindo, setPedindo] = useState(false)
  const titulo = useRef<HTMLHeadingElement>(null)
  const secao = useRef<HTMLElement>(null)
  const { candidatos, faltam } = useCandidatos(busca, midia, trecho)
  const lista = Array.isArray(candidatos) ? candidatos.filter((c) => c.nome !== recusado) : []
  const nada = Array.isArray(candidatos) && !lista.length

  useEffect(() => {
    titulo.current!.focus({ preventScroll: true })
    // Só no quadro seguinte o painel já está na altura do trecho.
    const quadro = requestAnimationFrame(() =>
      secao.current?.scrollIntoView({ block: telaPequena() ? 'start' : 'nearest' }),
    )
    return () => cancelAnimationFrame(quadro)
  }, [])

  const pergunta = pedindo
    ? 'Como é este som?'
    : !busca
      ? 'Trecho marcado'
      : nada
        ? 'Nada parecido no catálogo'
        : 'Que som é este?'
  const ouvirPrimeiro = !pedindo && (!busca || !nada)

  return (
    <section ref={secao} className="painel" aria-label="Trecho marcado">
      <header>
        <h2 ref={titulo} className="nome" tabIndex={-1}>
          {pergunta}
        </h2>
        <BotaoIcone
          icone="fechar"
          title={busca ? 'Voltar aos sons' : 'Fechar'}
          onClick={aoFechar}
        />
      </header>
      <p className="faixa">
        <Botao
          className={ouvirPrimeiro ? 'cheio' : 'puro'}
          onClick={() => midia.tocador.tocarTrecho(trecho)}
        >
          Ouvir o trecho
        </Botao>
        <span>
          {tempo(trecho.ini)} a {tempo(trecho.fim)}
        </span>
      </p>
      {pedindo ? (
        <Pedido
          midia={midia}
          trecho={trecho}
          voltar={busca ? 'Ver parecidos' : 'Voltar'}
          aoVoltar={() => {
            setPedindo(false)
            titulo.current!.focus()
          }}
          aoPedir={aoPedir}
        />
      ) : (
        <>
          {procurando && faltam && candidatos !== 'falhou' && (
            <p>A busca ainda corre. No fim dela, a lista fica completa.</p>
          )}
          {candidatos === 'falhou' && <p>Não deu para comparar. Mexa nas pontas para repetir.</p>}
          {nada && <p>Ajuste as pontas para pegar só o som, ou peça para incluir.</p>}
          {lista.length > 0 && (
            <ol className="cands">
              {lista.map((som) => (
                <li key={som.pagina}>
                  <span className="nome">{som.nome}</span>
                  <div className="acoes">
                    <OuvirNaPagina {...som} />
                    <Botao
                      className="principal"
                      aria-label={`É este: ${som.nome}`}
                      onClick={() => aoEscolher(som)}
                    >
                      É este
                    </Botao>
                  </div>
                </li>
              ))}
            </ol>
          )}
          <p className="fim">
            {lista.length > 0 && 'Nenhum destes?'}
            <Botao className={nada ? 'cheio' : 'principal'} onClick={() => setPedindo(true)}>
              Pedir para incluir
            </Botao>
          </p>
          {aoTirar && (
            <p>
              <Botao className="puro" onClick={aoTirar}>
                Tirar da lista
              </Botao>
            </p>
          )}
        </>
      )}
    </section>
  )
}

interface PropsDoPedido {
  midia: Midia
  trecho: TrechoMarcado
  voltar: string
  aoVoltar: () => void
  aoPedir: Props['aoPedir']
}

/** Nada é enviado: o pedido vai para a área de transferência, e a pessoa manda por onde quiser. */
function Pedido({ midia, trecho, voltar, aoVoltar, aoPedir }: PropsDoPedido) {
  const campo = useRef<HTMLTextAreaElement>(null)
  const [falta, setFalta] = useState(false)
  const [paraCopiar, setParaCopiar] = useState<string | null>(null)

  useEffect(() => campo.current!.focus(), [])

  const aoEnviar = async (e: FormEvent) => {
    e.preventDefault()
    const descricao = campo.current!.value
    if (!descricao.trim()) {
      setFalta(true)
      campo.current!.focus()
      return
    }
    setFalta(false)
    const texto = textoDoPedido(midia.arquivo, trecho, descricao)
    if (await copiar(texto)) {
      avisar('Pedido copiado. Cole numa mensagem para quem cuida do site', aoPedir())
      focarDesfazer()
    } else setParaCopiar(texto)
  }

  return (
    <form onSubmit={aoEnviar} noValidate>
      <textarea
        ref={campo}
        rows={3}
        maxLength={500}
        aria-label="Como é este som?"
        aria-invalid={falta || undefined}
        aria-describedby={falta ? 'falta' : undefined}
        placeholder="Um sininho agudo, logo depois do grito"
      />
      {falta && (
        <p id="falta" className="falta">
          Escreva como é o som para copiar o pedido.
        </p>
      )}
      {paraCopiar === null ? (
        <p>O pedido é copiado para você mandar a quem cuida do site. Nada sai daqui sozinho.</p>
      ) : (
        <>
          <p role="alert" className="falta">
            O navegador não deixou copiar. Selecione o texto e use Ctrl+C.
          </p>
          <textarea
            readOnly
            rows={4}
            aria-label="Texto do pedido"
            value={paraCopiar}
            onFocus={(e) => e.target.select()}
          />
        </>
      )}
      <div className="fim">
        <button className="bt cheio" type="submit">
          Copiar pedido
        </button>
        <Botao onClick={aoVoltar}>{voltar}</Botao>
      </div>
    </form>
  )
}
