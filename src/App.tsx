import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type { Busca } from './busca/contrato.ts'
import type { Guarda } from './lista/guarda.ts'
import type { SomSalvo } from './lista/sons.ts'
import { Avisos } from './pecas/Avisos.tsx'
import { Botao } from './pecas/Botoes.tsx'
import { NOME } from './site.ts'
import { Inicio } from './telas/Inicio.tsx'
import { MeusSons } from './telas/MeusSons.tsx'
import type { SomComNome } from './telas/sons.ts'
import { Abrindo, TelaDoVideo } from './telas/TelaDoVideo.tsx'
import { useSessao } from './telas/useSessao.ts'
import { avisar, dizer } from './util/avisos.ts'
import { irPara, useRota } from './util/rota.ts'

/** Alguns sons começam um pouco antes de a cena mostrar o que houve. */
const ATRASO_DA_MINIATURA = 0.15
const SEM_ESPACO = 'O navegador não deixou guardar. Os sons somem ao fechar a página'

interface Props {
  /** A busca nos vídeos da pessoa, ou null enquanto ela não existe. */
  busca: Busca | null
  guarda: Guarda
}

export function App({ busca, guarda }: Props) {
  const sessao = useSessao(busca)
  const { abrindo, aberto, recusa, abrirArquivo, esquecerRecusa } = sessao
  const pedida = useRota()
  const temVideo = !!(abrindo || aberto)
  // Recarregar a página perde o vídeo: não há como guardar o arquivo da pessoa.
  const rota = pedida === 'video' && !temVideo ? 'inicio' : pedida
  const procurando = !!abrindo || aberto?.andamento != null
  const sons = useSyncExternalStore(guarda.assinar, guarda.sons)

  useEffect(() => {
    if (rota !== pedida) irPara(rota, true)
  }, [rota, pedida])

  const tela = useRef<HTMLElement>(null)
  const primeira = useRef(true)
  useEffect(() => {
    window.scrollTo(0, 0)
    // Ao abrir o site, o foco fica onde o navegador põe.
    if (primeira.current) primeira.current = false
    else tela.current!.focus({ preventScroll: true })
  }, [rota])

  useEffect(() => {
    const titulos = { inicio: 'Início', video: 'Vídeo', 'meus-sons': 'Meus sons' }
    document.title = `${NOME}: ${titulos[rota]}`
  }, [rota])

  const tirar = useCallback(
    (som: Pick<SomSalvo, 'nome' | 'pagina'>) => {
      const lugar = guarda.sons().findIndex((s) => s.pagina === som.pagina)
      const salvo = guarda.sons()[lugar]
      if (!salvo) return
      const guardou = guarda.tirar(som.pagina)
      avisar(guardou ? `Tirado dos salvos: ${som.nome}` : SEM_ESPACO, () =>
        guarda.devolver(salvo, lugar),
      )
    },
    [guarda],
  )

  const midia = aberto?.midia
  const salvos = useMemo(() => {
    const paginas = new Set(sons.map((s) => s.pagina))
    return {
      tem: (pagina: string) => paginas.has(pagina),
      mudar({ nome, pagina, instante }: SomComNome) {
        if (!midia) return
        if (guarda.tem(pagina)) return tirar({ nome, pagina })
        const video = midia.arquivo.slice(0, 300)
        if (guarda.salvar({ nome, pagina, video, miniatura: null })) dizer(`Salvo: ${nome}`)
        else avisar(SEM_ESPACO)
        void midia.miniatura(instante + ATRASO_DA_MINIATURA).then((imagem) => {
          if (imagem && guarda.tem(pagina)) guarda.porMiniatura(pagina, imagem)
        })
      },
    }
  }, [sons, midia, guarda, tirar])

  const arrastando = useSoltarArquivo(abrirArquivo)
  const irAoInicio = () => {
    if (procurando) sessao.cancelar()
    esquecerRecusa()
    irPara('inicio')
  }

  return (
    <>
      <header className="topo">
        <a
          className="marca"
          href="#inicio"
          onClick={(e) => {
            e.preventDefault()
            irAoInicio()
          }}
        >
          {NOME}
        </a>
        <nav aria-label="Principal">
          {rota === 'meus-sons' && temVideo && (
            <Botao onClick={() => irPara('video')}>Voltar ao vídeo</Botao>
          )}
          {!procurando && (rota === 'video' || (rota === 'meus-sons' && !temVideo)) && (
            <Botao onClick={irAoInicio}>Novo vídeo</Botao>
          )}
          <Botao
            aria-current={rota === 'meus-sons' ? 'page' : undefined}
            onClick={() => irPara('meus-sons')}
          >
            Meus sons <span className="conta">{sons.length}</span>
          </Botao>
        </nav>
      </header>
      <main ref={tela} tabIndex={-1} className={arrastando ? 'arrastando' : undefined}>
        {rota === 'meus-sons' && (
          <MeusSons
            guarda={guarda}
            temVideo={temVideo}
            aoVoltar={() => irPara(temVideo ? 'video' : 'inicio')}
            aoTirar={tirar}
          />
        )}
        {rota === 'inicio' && (
          <Inicio recusa={recusa} aoEscolher={abrirArquivo} aoVerExemplo={sessao.abrirExemplo} />
        )}
        {rota === 'video' && abrindo && <Abrindo arquivo={abrindo} aoCancelar={sessao.cancelar} />}
        {rota === 'video' && !abrindo && aberto && (
          <TelaDoVideo video={aberto} sessao={sessao} salvos={salvos} />
        )}
      </main>
      <Avisos />
    </>
  )
}

/** Um vídeo pode ser solto em qualquer tela. Devolve se há um arquivo sendo arrastado. */
function useSoltarArquivo(aoSoltar: (arquivo: File) => void) {
  const [arrastando, setArrastando] = useState(false)
  useEffect(() => {
    const ouvintes = new AbortController()
    const { signal } = ouvintes
    const temArquivo = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files')
    const aoPassar = (e: DragEvent) => {
      if (!temArquivo(e)) return
      e.preventDefault()
      setArrastando(true)
    }
    const aoSair = (e: DragEvent) => {
      if (!e.relatedTarget) setArrastando(false)
    }
    const aoCair = (e: DragEvent) => {
      if (!temArquivo(e)) return
      e.preventDefault()
      setArrastando(false)
      const arquivo = e.dataTransfer?.files[0]
      if (arquivo) aoSoltar(arquivo)
    }
    document.addEventListener('dragover', aoPassar, { signal })
    document.addEventListener('dragleave', aoSair, { signal })
    document.addEventListener('drop', aoCair, { signal })
    return () => ouvintes.abort()
  }, [aoSoltar])
  return arrastando
}
