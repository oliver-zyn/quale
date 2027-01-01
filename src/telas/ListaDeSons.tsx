import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { FRASE_SEM_BUSCA } from '../busca/ligada.ts'
import { Botao } from '../pecas/Botoes.tsx'
import { Icone } from '../pecas/Icone.tsx'
import { Item, setasNaLista } from '../pecas/Item.tsx'
import { medida } from '../util/medida.ts'
import { calmo } from '../util/movimento.ts'
import { plural, tempo, tempoCurto } from '../util/texto.ts'
import type { SomNaTela } from './sons.ts'
import { emLinhas, nomeNaTela } from './sons.ts'

/** Com poucas linhas os nomes crescem; com muitas, encolhem. */
const POUCAS = 4
const MUITAS = 14

interface Props {
  arquivo: string
  sons: SomNaTela[]
  /** O som da vez, mesmo longe dele. */
  vez: SomNaTela | undefined
  /** A lupa está nele. */
  aqui: boolean
  procurando: boolean
  ligada: boolean
  aoIrPara: (som: SomNaTela) => void
  aoMarcar: () => void
}

export function ListaDeSons(props: Props) {
  const { arquivo, sons, vez, aqui, procurando, ligada, aoIrPara, aoMarcar } = props
  const linhas = emLinhas(sons)
  const rolo = useRef<HTMLDivElement>(null)
  const { faltam, passaram } = useQuantosFaltam(rolo, sons)
  const soltarDeslize = useVezAVista(rolo, vez?.id)

  const n = linhas.length
  const tamanho = n <= POUCAS && !procurando ? ' curta' : n > MUITAS ? ' cheia' : ''
  const achados = sons.filter((s) => s.estado !== 'semnome').length
  const descer = () => {
    const lugar = rolo.current!
    soltarDeslize()
    lugar.scrollBy({ top: lugar.clientHeight * 0.8, behavior: calmo() ? 'auto' : 'smooth' })
  }
  return (
    <section className={`indice${tamanho}`} aria-label="Sons">
      <header className="cabeca">
        <div className="resumo">
          <h1>
            {achados > 0 && `${plural(achados, 'som', 'sons')} em `}
            {arquivo}
          </h1>
          {!ligada && sons.length > 0 && <p className="sem-busca">{FRASE_SEM_BUSCA}</p>}
        </div>
        {faltam > 0 && (
          <Botao
            className="puro mais"
            aria-label={`Mais ${plural(faltam, 'som', 'sons')} para baixo`}
            onClick={descer}
          >
            Mais {faltam}
            <Icone nome="descer" />
          </Botao>
        )}
        {!procurando && (
          <Botao
            className="marcar"
            data-marcar=""
            title="Faltou algum som? Marque o trecho onde o vídeo está (M)"
            onClick={aoMarcar}
          >
            Marcar trecho
          </Botao>
        )}
      </header>
      <div
        ref={rolo}
        className={`rolo${passaram ? ' tem-antes' : ''}${faltam ? ' tem-mais' : ''}`}
      >
        <ol className="itens" aria-label="Sons do vídeo" onKeyDown={setasNaLista}>
          {linhas.map((vezes) => {
            const daVez = vezes.find((s) => s === vez)
            const primeira = vezes[0]!
            const talvez = vezes.every((s) => s.estado === 'talvez')
            const junto = vezes.length > 1
            return (
              <Item
                key={primeira.id}
                data-som={vezes.map((s) => s.id).join(' ')}
                data-vezes={vezes.length}
                data-vez={daVez && ''}
                atual={!!daVez && aqui}
                onClick={() => aoIrPara(daVez ?? primeira)}
              >
                <span className="instante">
                  {junto ? `${vezes.length}×` : tempoCurto(primeira.instante)}
                </span>{' '}
                <span className="nome">
                  {talvez && <i>Talvez </i>}
                  {nomeNaTela(primeira)}
                </span>
                {junto && (
                  <span className="so-leitor">, a primeira em {tempo(primeira.instante)}</span>
                )}
              </Item>
            )
          })}
        </ol>
      </div>
    </section>
  )
}

type Rolo = React.RefObject<HTMLDivElement | null>

/** Quantos sons a lista ainda tem para baixo, e se já passou algum para cima. */
function useQuantosFaltam(rolo: Rolo, sons: SomNaTela[]) {
  const [conta, setConta] = useState({ faltam: 0, passaram: false })
  const contar = useCallback(() => {
    const lugar = rolo.current!
    // Sem rolagem própria, a página inteira é que rola.
    const rola = getComputedStyle(lugar).overflowY === 'auto'
    const folga = medida('--esp-2')
    const chao = lugar.getBoundingClientRect().bottom + folga
    const faltam = rola
      ? [...lugar.querySelectorAll<HTMLElement>('[data-som]')]
          .filter((b) => b.getBoundingClientRect().bottom > chao)
          .reduce((n, b) => n + Number(b.dataset.vezes), 0)
      : 0
    const passaram = rola && lugar.scrollTop > folga
    setConta((c) => (c.faltam === faltam && c.passaram === passaram ? c : { faltam, passaram }))
  }, [rolo])
  useLayoutEffect(contar, [contar, sons])
  useEffect(() => {
    const lugar = rolo.current!
    const tamanho = new ResizeObserver(contar)
    tamanho.observe(lugar)
    tamanho.observe(lugar.firstElementChild!)
    lugar.addEventListener('scroll', contar, { passive: true })
    return () => {
      tamanho.disconnect()
      lugar.removeEventListener('scroll', contar)
    }
  }, [rolo, contar])

  // No fim da lista, "Mais" some: quem estava nele pelo teclado segue no último som.
  const havia = useRef(false)
  useLayoutEffect(() => {
    const sumiu = havia.current && !conta.faltam
    havia.current = conta.faltam > 0
    if (sumiu && document.activeElement === document.body)
      [...rolo.current!.querySelectorAll<HTMLElement>('[data-som]')]
        .at(-1)
        ?.focus({ preventScroll: true })
  }, [rolo, conta.faltam])
  return conta
}

/**
 * Mantém o som da vez à vista, rolando só a lista, e nunca a página. Devolve o que chamar antes de
 * rolar a lista a pedido da pessoa.
 */
function useVezAVista(rolo: Rolo, vez: string | undefined) {
  /** A lista está indo sozinha até um som, e não pela mão da pessoa. */
  const deslizando = useRef(false)
  const soltar = useCallback(() => {
    deslizando.current = false
  }, [])
  useEffect(() => {
    const lugar = rolo.current!
    const eventos = ['scrollend', 'wheel', 'touchmove']
    for (const e of eventos) lugar.addEventListener(e, soltar, { passive: true })
    return () => {
      for (const e of eventos) lugar.removeEventListener(e, soltar)
    }
  }, [rolo, soltar])
  useEffect(() => {
    const lugar = rolo.current!
    const botao = lugar.querySelector('[data-vez]')
    if (!botao) return
    const [b, l] = [botao.getBoundingClientRect(), lugar.getBoundingClientRect()]
    const sombra = medida('--alt-da-sombra')
    if (b.top >= l.top && b.bottom <= l.bottom - sombra) {
      // À vista agora, mas a lista ainda ia para o som de antes e o levaria embora.
      if (deslizando.current) lugar.scrollTo({ top: lugar.scrollTop, behavior: 'instant' })
      deslizando.current = false
      return
    }
    deslizando.current = !calmo()
    lugar.scrollBy({
      top: b.top - l.top - (l.height - b.height) / 2,
      behavior: calmo() ? 'auto' : 'smooth',
    })
  }, [rolo, vez])
  return soltar
}
