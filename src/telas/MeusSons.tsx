import './meus-sons.css'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { abrirLista, baixarLista } from '../lista/arquivo.ts'
import type { Guarda } from '../lista/guarda.ts'
import type { Leitura, SomSalvo } from '../lista/sons.ts'
import { MAXIMO_DE_SONS } from '../lista/sons.ts'
import { Bloco, Escala, setasNaMesa } from '../pecas/Bloco.tsx'
import { AbrirPagina, Botao, Salvar, useCopiarNome } from '../pecas/Botoes.tsx'
import { PainelDoSom } from '../pecas/PainelDoSom.tsx'
import { useTons } from '../tons/useTons.ts'
import { avisar, focarDesfazer } from '../util/avisos.ts'
import { plural, simples } from '../util/texto.ts'

const RECUSAS: Record<Extract<Leitura, { ok: false }>['motivo'], string> = {
  estragado: 'não é uma lista de sons ou está estragado',
  versao: 'foi salvo por uma versão diferente do site',
  grande: 'é grande demais para uma lista de sons',
}

interface Props {
  guarda: Guarda
  temVideo: boolean
  aoVoltar: () => void
  aoTirar: (som: SomSalvo) => void
}

export function MeusSons({ guarda, temVideo, aoVoltar, aoTirar }: Props) {
  const sons = useSyncExternalStore(guarda.assinar, guarda.sons)
  const [procura, setProcura] = useState('')
  const [recusa, setRecusa] = useState<string | null>(null)
  const [escolha, setEscolha] = useState({ pagina: '', lugar: 0 })
  const tomDe = useTons(sons.length > 0)
  const copiar = useCopiarNome()
  const campo = useRef<HTMLInputElement>(null)
  const titulo = useRef<HTMLHeadingElement>(null)

  const abrir = async (arquivo: File) => {
    setRecusa(null)
    const lida = await abrirLista(arquivo)
    if (!lida.ok) {
      setRecusa(`${arquivo.name} ${RECUSAS[lida.motivo]}. Sua lista continua como estava.`)
      return
    }
    const antes = guarda.sons().length
    const resultado = guarda.juntar(lida.sons)
    if (resultado !== 'guardou') {
      setRecusa(
        resultado === 'cheia'
          ? `Com esse arquivo, a lista passaria de ${MAXIMO_DE_SONS} sons. A sua continua como estava.`
          : 'O navegador não deixou guardar essa lista. A sua continua como estava.',
      )
      return
    }
    const novos = guarda.sons().length - antes
    avisar(
      novos
        ? `${plural(novos, 'som entrou', 'sons entraram')} na lista`
        : 'Você já tinha todos os sons desse arquivo',
    )
  }

  const achados = sons.filter((s) => simples(s.nome).includes(simples(procura.trim())))
  const videos = [...new Set(achados.map((s) => s.video))]
  const naMesa = videos.flatMap((video) => achados.filter((s) => s.video === video))
  // Se o escolhido saiu da lista, a vez é de quem ficou no lugar dele.
  const escolhido =
    naMesa.find((s) => s.pagina === escolha.pagina) ??
    naMesa[Math.min(escolha.lugar, naMesa.length - 1)]
  const mensagem = recusa && (
    <p className="recusa" role="alert">
      {recusa}
    </p>
  )

  if (!sons.length)
    return (
      <div className="salvos">
        <h1 ref={titulo} className="so-leitor" tabIndex={-1}>
          Meus sons
        </h1>
        <div className="vazio">
          <h2 className="nome titulo">Nada salvo ainda</h2>
          <p>Os sons que você salvar ficam guardados neste navegador.</p>
          <Botao className="cheio" onClick={aoVoltar}>
            {temVideo ? 'Voltar ao vídeo' : 'Escolher um vídeo'}
          </Botao>
          <AbrirListaSalva aoEscolher={abrir} />
          {mensagem}
        </div>
      </div>
    )

  return (
    <div className="salvos">
      <header className="cabeca-salvos">
        <h1 ref={titulo} className="nome titulo" tabIndex={-1}>
          Meus sons
        </h1>
        <input
          ref={campo}
          type="search"
          className="procura"
          placeholder="Procurar por nome"
          aria-label="Procurar nos meus sons"
          autoComplete="off"
          value={procura}
          onChange={(e) => setProcura(e.target.value)}
        />
        <div className="ferramentas">
          <Botao className="puro" onClick={() => baixarLista(sons)}>
            Baixar a lista
          </Botao>
          <AbrirListaSalva aoEscolher={abrir} />
        </div>
      </header>
      {mensagem}
      {escolhido && (
        <>
          <PainelDoSom rotulo="Som escolhido" nome={escolhido.nome}>
            <Botao className="cheio" {...copiar(escolhido.nome)} />
            <AbrirPagina {...escolhido} />
            <Salvar
              nome={escolhido.nome}
              salvo
              aoMudar={() => {
                setEscolha({ pagina: escolhido.pagina, lugar: naMesa.indexOf(escolhido) })
                aoTirar(escolhido)
                if (!focarDesfazer()) titulo.current?.focus({ preventScroll: true })
              }}
            />
          </PainelDoSom>
          <Escala />
        </>
      )}
      <div className="grupos">
        {videos.map((video) => (
          <section key={video} className="grupo">
            <h2>{video}</h2>
            <ol className="mesa" onKeyDown={setasNaMesa}>
              {achados
                .filter((s) => s.video === video)
                .map((som) => (
                  <Bloco
                    key={som.pagina}
                    tom={tomDe(som.pagina)}
                    atual={som === escolhido}
                    onClick={() =>
                      setEscolha({ pagina: som.pagina, lugar: naMesa.indexOf(som) })
                    }
                  >
                    <Miniatura imagem={som.miniatura} />
                    <span className="nome">{som.nome}</span>
                  </Bloco>
                ))}
            </ol>
          </section>
        ))}
        {!videos.length && (
          <div className="vazio">
            <h2 className="nome titulo">Nenhum som salvo com esse nome</h2>
            <Botao
              onClick={() => {
                setProcura('')
                campo.current!.focus()
              }}
            >
              Limpar a busca
            </Botao>
          </div>
        )}
      </div>
    </div>
  )
}

function Miniatura({ imagem }: { imagem: string | null }) {
  const [quebrada, setQuebrada] = useState(false)
  useEffect(() => setQuebrada(false), [imagem])
  if (!imagem || quebrada) return <span className="mini" />
  return <img className="mini" src={imagem} alt="" onError={() => setQuebrada(true)} />
}

function AbrirListaSalva({ aoEscolher }: { aoEscolher: (arquivo: File) => void }) {
  const campo = useRef<HTMLInputElement>(null)
  return (
    <>
      <Botao className="puro" onClick={() => campo.current!.click()}>
        Abrir uma lista salva
      </Botao>
      <input
        ref={campo}
        type="file"
        hidden
        data-lista=""
        accept=".json,application/json"
        onChange={(e) => {
          const arquivo = e.target.files?.[0]
          e.target.value = ''
          if (arquivo) aoEscolher(arquivo)
        }}
      />
    </>
  )
}
