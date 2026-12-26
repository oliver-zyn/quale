import type { ReactNode } from 'react'
import { useEffect, useRef } from 'react'
import { FRASE_SEM_BUSCA } from '../busca/ligada.ts'
import type { Tocador } from '../midia/tocador.ts'
import { useTocador } from '../midia/useTocador.ts'
import { AbrirPagina, Botao, BotaoIcone, Salvar, useCopiarNome } from '../pecas/Botoes.tsx'
import { NomeDoSom } from '../pecas/NomeDoSom.tsx'
import { tempo, tempoCurto } from '../util/texto.ts'
import type { SomComNome, SomNaTela } from './sons.ts'
import { JUNTA, nomeNaTela, vezesDe } from './sons.ts'

export interface Salvos {
  tem: (pagina: string) => boolean
  mudar: (som: SomComNome) => void
}

interface Props {
  tocador: Tocador
  sons: SomNaTela[]
  /** O som de que a lupa fala, ou nenhum: ali só há a onda. */
  som: SomNaTela | undefined
  salvos: Salvos
  procurando: boolean
  /** Sem a busca, não há parecidos para ver. */
  parecidos: string
  aoIrPara: (som: SomNaTela) => void
  aoMarcar: () => void
  aoVerParecidos: (som: SomNaTela) => void
  aoConfirmar: (som: SomNaTela) => void
  aoConfirmarTodas: (som: SomNaTela) => void
  aoApagar: (som: SomNaTela) => void
}

/** O nome do som de agora e o que fazer com ele. */
export function Dizeres(props: Props) {
  const { tocador, sons, som, aoIrPara } = props
  const antes = useTocador(tocador, (t) => {
    if (som) return sons[sons.indexOf(som) - 1]?.id ?? null
    return sons.findLast((s) => s.instante < t.tempo)?.id ?? null
  })
  const depois = useTocador(tocador, (t) => {
    if (som) return sons[sons.indexOf(som) + 1]?.id ?? null
    return sons.find((s) => s.instante > t.tempo)?.id ?? null
  })
  // As marcas sem nome são da pessoa: não entram na conta do que a busca achou.
  const achados = sons.filter((s) => s.estado !== 'semnome')
  const vezes = som ? vezesDe(sons, som) : []
  const outras = vezes.length < JUNTA ? vezes.filter((s) => s !== som) : []
  const pular = (id: string | null) => ({
    // Desligado de verdade, o botão perderia o foco de quem está no teclado.
    'aria-disabled': id === null,
    onClick: () => {
      const alvo = sons.find((s) => s.id === id)
      if (alvo) aoIrPara(alvo)
    },
  })
  return (
    <>
      <div className="linha-de-cima">
        <span className="instante">{som ? tempo(som.instante) : <Agora tocador={tocador} />}</span>
        <span className="qual">
          {som?.estado === 'semnome'
            ? 'Marcado por você'
            : som && `${achados.indexOf(som) + 1} de ${achados.length}`}
        </span>
        <BotaoIcone icone="antes" title="Som anterior" {...pular(antes)} />
        <BotaoIcone icone="depois" title="Próximo som" {...pular(depois)} />
      </div>
      {som ? (
        <NomeDoSom nome={nomeNaTela(som)} talvez={som.estado === 'talvez'} />
      ) : (
        <p className="nome ninguem">Nenhum som do catálogo aqui</p>
      )}
      {som && vezes.length >= JUNTA && <Vezes vezes={vezes} som={som} aoIrPara={aoIrPara} />}
      <div className="embaixo">
        <Acoes {...props} vezes={vezes} />
        {outras.length > 0 && (
          <p className="tambem">
            Também em
            {outras.map((s) => (
              <Botao
                key={s.id}
                className="puro"
                aria-label={irPara(s)}
                onClick={() => aoIrPara(s)}
              >
                {tempo(s.instante)}
              </Botao>
            ))}
          </p>
        )}
      </div>
    </>
  )
}

const irPara = (som: SomNaTela) =>
  `Ir para ${nomeNaTela(som)}, em ${tempo(som.instante)}${som.estado === 'talvez' ? ', talvez' : ''}`

const Agora = ({ tocador }: { tocador: Tocador }) => useTocador(tocador, (t) => tempo(t.tempo))

interface PropsDasVezes {
  vezes: SomNaTela[]
  som: SomNaTela
  aoIrPara: (som: SomNaTela) => void
}
/** As horas de um som repetido, que na lista ocupa uma linha só. */
function Vezes({ vezes, som, aoIrPara }: PropsDasVezes) {
  const horas = useRef<HTMLDivElement>(null)
  // No celular as horas correm de lado: a de agora fica no meio.
  useEffect(() => {
    const lugar = horas.current!
    const esta = lugar.querySelector<HTMLElement>('[aria-current]')
    if (esta) lugar.scrollLeft = esta.offsetLeft - (lugar.clientWidth - esta.offsetWidth) / 2
  }, [som.id])
  return (
    <div className="vezes" role="group" aria-label={`Todas as vezes de ${nomeNaTela(som)}`}>
      <span>{vezes.length} vezes</span>
      <div ref={horas} className="horas">
        {vezes.map((s) => (
          <Botao
            key={s.id}
            className="puro"
            aria-current={s === som || undefined}
            aria-label={irPara(s)}
            onClick={() => aoIrPara(s)}
          >
            {tempoCurto(s.instante)}
            {s.estado === 'talvez' && '?'}
          </Botao>
        ))}
      </div>
    </div>
  )
}

/**
 * O primeiro botão é a ação da vez. Ele é o mesmo em todo som: com o vídeo tocando, o som da vez muda,
 * e quem está no teclado não perde o lugar.
 */
function Acoes(props: Props & { vezes: SomNaTela[] }) {
  const { som, vezes, salvos, procurando, parecidos } = props
  const copiar = useCopiarNome()
  if (!som)
    return (
      <div className="acoes">
        <Botao key="vez" className="cheio" onClick={props.aoMarcar}>
          Marcar trecho
        </Botao>
      </div>
    )
  if (som.estado === 'semnome')
    return (
      <div className="acoes">
        <Botao
          key="vez"
          className="cheio"
          disabled={procurando}
          onClick={() => props.aoVerParecidos(som)}
        >
          {parecidos}
        </Botao>
        <BotaoIcone
          key="apagar"
          icone="fechar"
          title="Apagar marca"
          onClick={() => props.aoApagar(som)}
        />
      </div>
    )
  const { nome, pagina } = som
  const certo = som.estado === 'certo'
  const vez = certo
    ? copiar(nome)
    : {
        'aria-label': `É este: ${nome}`,
        onClick: () => props.aoConfirmar(som),
        children: 'É este',
      }
  const incertas = vezes.filter((s) => s.estado === 'talvez').length
  return (
    <div className="acoes">
      <Botao key="vez" className="cheio" {...vez} />
      {!certo && incertas > 1 && (
        <Botao
          key="todas"
          aria-label={`É este nas ${vezes.length} vezes: ${nome}`}
          onClick={() => props.aoConfirmarTodas(som)}
        >
          Nas {vezes.length} vezes
        </Botao>
      )}
      <Botao
        key="nao"
        className="puro"
        aria-label={`Não é ${nome}, ver parecidos`}
        disabled={procurando}
        onClick={() => props.aoVerParecidos(som)}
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
    </div>
  )
}

/** Durante a busca, sem nenhum escolhido: o último som achado, sem botão que troque debaixo do mouse. */
export const Achando = ({ som }: { som: SomNaTela | undefined }) => (
  <>
    <div className="linha-de-cima">
      <span className="instante">
        {som ? `Achado em ${tempo(som.instante)}` : 'Ouvindo o vídeo'}
      </span>
    </div>
    {som ? (
      <NomeDoSom nome={nomeNaTela(som)} talvez={som.estado === 'talvez'} />
    ) : (
      <p className="nome">Procurando os sons</p>
    )}
  </>
)

interface PropsDoVazio {
  arquivo: string
  titulo: string
  texto: string
  children: ReactNode
}
const Vazio = ({ arquivo, titulo, texto, children }: PropsDoVazio) => (
  <>
    <div className="linha-de-cima">
      <h1 className="instante">{arquivo}</h1>
    </div>
    <div className="vazio">
      <h2 className="nome titulo">{titulo}</h2>
      <p>{texto}</p>
      {children}
    </div>
  </>
)

interface PropsDeSemSons {
  arquivo: string
  ligada: boolean
  aoMarcar: () => void
}
export const SemSons = ({ arquivo, ligada, aoMarcar }: PropsDeSemSons) => (
  <Vazio
    arquivo={arquivo}
    titulo={ligada ? 'Nenhum som do catálogo aqui' : FRASE_SEM_BUSCA}
    texto={
      ligada
        ? 'Ouviu algum? Marque o trecho e compare com os mais parecidos.'
        : 'Por enquanto dá para tocar o vídeo, marcar um trecho e ouvir só ele.'
    }
  >
    <Botao className="cheio" data-marcar="" onClick={aoMarcar}>
      Marcar trecho
    </Botao>
  </Vazio>
)

interface PropsDaFalha {
  arquivo: string
  falha: 'baixar' | 'parou'
  aoTentar: () => void
}
export const Falhou = ({ arquivo, falha, aoTentar }: PropsDaFalha) => (
  <Vazio
    arquivo={arquivo}
    titulo={
      falha === 'baixar' ? 'Não deu para baixar a lista de sons' : 'A busca parou antes do fim'
    }
    texto={
      falha === 'baixar'
        ? 'Confira a internet e tente de novo. Se não der, recarregue a página e abra o vídeo.'
        : 'O vídeo continua aberto: dá para procurar de novo.'
    }
  >
    <Botao className="cheio" onClick={aoTentar}>
      Tentar de novo
    </Botao>
  </Vazio>
)
