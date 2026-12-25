import type { KeyboardEvent, PointerEvent, ReactNode } from 'react'
import { useRef } from 'react'
import type { Trecho } from '../busca/contrato.ts'
import type { Midia } from '../midia/midia.ts'
import { useTocador } from '../midia/useTocador.ts'
import type { SomNaOnda } from '../pecas/Onda.tsx'
import { Onda } from '../pecas/Onda.tsx'
import { prende } from '../util/numeros.ts'
import { tempo } from '../util/texto.ts'
import type { TrechoMarcado } from './useSessao.ts'

/** Antes de andar isto, em px, o arrasto ainda é um clique. */
const FOLGA = 5
const MINIMO = 0.3

const doTeclado = (e: KeyboardEvent, passo: number, comShift: number) => {
  const sentido = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key] ?? 0
  return sentido * (e.shiftKey ? comShift : passo)
}

/** Segue o ponteiro até ele soltar, ou até o navegador ficar com o toque para rolar a página. */
function seguir(
  e: PointerEvent,
  mover: (e: globalThis.PointerEvent) => void,
  soltar: (desistiu: boolean) => void,
  andou: () => boolean = () => true,
) {
  const el = e.currentTarget as HTMLElement
  const ouvintes = new AbortController()
  const { signal } = ouvintes
  const fim = ({ type }: Event) => {
    ouvintes.abort()
    soltar(type === 'pointercancel')
  }
  el.setPointerCapture(e.pointerId)
  el.addEventListener('pointermove', mover, { signal })
  el.addEventListener('pointerup', fim, { signal })
  el.addEventListener('pointercancel', fim, { signal })
  // Sem isto, o Chrome toma o arrasto por um empurrão na página e ignora o próximo toque.
  const segurar = (t: TouchEvent) => andou() && t.cancelable && t.preventDefault()
  el.addEventListener('touchmove', segurar, { signal, passive: false })
}

interface PropsDaAlca {
  classe: string
  nome: string
  valor: number
  duracao: number
  noTempo: (x: number) => number
  aoTeclar: (e: KeyboardEvent) => number
  aoMudar: (t: number) => void
  aoSoltar?: () => void
}
function Alca({ classe, nome, valor, duracao, noTempo, aoTeclar, aoMudar, aoSoltar }: PropsDaAlca) {
  return (
    <div
      className={classe}
      role="slider"
      tabIndex={0}
      aria-label={nome}
      aria-orientation="horizontal"
      aria-valuemin={0}
      aria-valuemax={duracao}
      aria-valuenow={Number(valor.toFixed(1))}
      aria-valuetext={tempo(valor)}
      onKeyDown={(e) => {
        const d = aoTeclar(e)
        if (!d) return
        e.preventDefault()
        aoMudar(valor + d)
        aoSoltar?.()
      }}
      onPointerDown={(e) => {
        if (e.button) return
        e.preventDefault()
        e.stopPropagation()
        e.currentTarget.focus()
        seguir(
          e,
          (m) => aoMudar(noTempo(m.clientX)),
          () => aoSoltar?.(),
        )
      }}
    />
  )
}

interface Props {
  midia: Midia
  /** Durante a busca, a agulha mostra até onde ela chegou e não se mexe com o mouse. */
  andamento: number | null
  /** Nem marcar um trecho dá. */
  presa: boolean
  trecho: TrechoMarcado | null
  sons: SomNaOnda[]
  aoIr: (t: number) => void
  aoMover: (a: number, b: number) => void
  aoSoltar: () => void
  aoRecomecar: () => void
}

/**
 * A linha do tempo: clicar leva o vídeo, arrastar marca um trecho. No toque, arrastar anda no vídeo,
 * e o trecho se marca pelo botão e se ajusta pelas pontas.
 */
export function Trilha(props: Props) {
  const { midia, andamento, presa, trecho, sons, aoIr, aoMover, aoSoltar, aoRecomecar } = props
  const ref = useRef<HTMLDivElement>(null)
  const { tocador } = midia
  const { duracao } = tocador
  const procurando = andamento != null
  const janela = trecho?.janela ?? { ini: 0, fim: duracao }
  const larga = janela.fim - janela.ini
  const noTempo = (x: number) => {
    const r = ref.current!.getBoundingClientRect()
    return janela.ini + prende((x - r.left) / r.width) * larga
  }
  const naTela = (t: number) => (t - janela.ini) / larga

  const aoApertar = (e: PointerEvent) => {
    if (e.button || presa) return
    const toque = e.pointerType === 'touch'
    if (toque && procurando) return
    const x0 = e.clientX
    const t0 = noTempo(x0)
    let andou = false
    let t1 = t0
    const passou = (m: globalThis.PointerEvent) => {
      t1 = noTempo(m.clientX)
      return (andou ||= Math.abs(m.clientX - x0) > FOLGA)
    }
    if (toque) {
      seguir(
        e,
        (m) => passou(m) && aoIr(t1),
        (desistiu) => andou || desistiu || aoIr(t0),
        () => andou,
      )
      return
    }
    e.preventDefault()
    seguir(
      e,
      (m) => {
        const antes = andou
        if (!passou(m)) return
        if (!antes) aoRecomecar()
        aoMover(t0, t1)
      },
      () => {
        if (andou || !procurando) aoIr(Math.min(t0, andou ? t1 : t0))
        if (andou) aoSoltar()
      },
    )
  }

  let pontas: ReactNode = null
  if (trecho) {
    const { ini, fim } = trecho
    const comum = {
      duracao,
      noTempo,
      aoSoltar,
      aoTeclar: (e: KeyboardEvent) => doTeclado(e, 0.1, 1),
    }
    pontas = (
      <div className="trecho" style={{ '--i': naTela(ini), '--f': naTela(fim) }}>
        <Alca
          {...comum}
          classe="ponta ini"
          nome="Começo do trecho"
          valor={ini}
          aoMudar={(t) => aoMover(Math.min(t, fim - MINIMO), fim)}
        />
        <Alca
          {...comum}
          classe="ponta fim"
          nome="Fim do trecho"
          valor={fim}
          aoMudar={(t) => aoMover(ini, Math.max(t, ini + MINIMO))}
        />
      </div>
    )
  }

  return (
    <div
      ref={ref}
      className="trilha"
      role="group"
      aria-label="Linha do tempo"
      onPointerDown={aoApertar}
    >
      <Onda picos={midia.picos} janela={janela} sons={sons} />
      <Agulha
        midia={midia}
        andamento={andamento}
        janela={janela}
        noTempo={noTempo}
        aoMudar={(t) => !procurando && aoIr(t)}
      />
      {pontas}
    </div>
  )
}

interface PropsDaAgulha {
  midia: Midia
  andamento: number | null
  janela: Trecho
  noTempo: (x: number) => number
  aoMudar: (t: number) => void
}
function Agulha({ midia, andamento, janela, noTempo, aoMudar }: PropsDaAgulha) {
  const { tocador } = midia
  const { duracao } = tocador
  const tocando = useTocador(tocador, (t) => t.tempo)
  const t = andamento == null ? tocando : andamento * duracao
  const saltos: Record<string, number> = { PageDown: 5, PageUp: -5, Home: -duracao, End: duracao }
  const p = (t - janela.ini) / (janela.fim - janela.ini)
  return (
    <div style={{ '--p': prende(p) }}>
      <Alca
        classe={p < 0 || p > 1 ? 'agulha fora' : 'agulha'}
        nome="Posição no vídeo"
        valor={t}
        duracao={duracao}
        noTempo={noTempo}
        aoTeclar={(e) => saltos[e.key] ?? doTeclado(e, 1, 0.1)}
        aoMudar={aoMudar}
      />
    </div>
  )
}
