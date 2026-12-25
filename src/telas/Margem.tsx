import type { KeyboardEvent, PointerEvent, ReactNode } from 'react'
import { useRef } from 'react'
import type { Midia } from '../midia/midia.ts'
import { useTocador } from '../midia/useTocador.ts'
import { Onda } from '../pecas/Onda.tsx'
import { prende } from '../util/numeros.ts'
import { tempo } from '../util/texto.ts'
import type { TrechoMarcado } from './useSessao.ts'

/** Antes de andar isto, em px, o arrasto ainda é um clique. */
const FOLGA = 5
const MINIMO = 0.3

const doTeclado = (e: KeyboardEvent, passo: number, comShift: number) => {
  const sentido = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key] ?? 0
  return sentido * (e.shiftKey ? comShift : passo)
}

/** Segue o ponteiro até ele soltar. */
function seguir(e: PointerEvent, mover: (e: globalThis.PointerEvent) => void, soltar: () => void) {
  const el = e.currentTarget as HTMLElement
  const ouvintes = new AbortController()
  const { signal } = ouvintes
  const fim = () => {
    ouvintes.abort()
    soltar()
  }
  el.setPointerCapture(e.pointerId)
  el.addEventListener('pointermove', mover, { signal })
  el.addEventListener('pointerup', fim, { signal })
  el.addEventListener('pointercancel', fim, { signal })
}

interface PropsDaAlca {
  classe: string
  nome: string
  valor: number
  duracao: number
  noTempo: (y: number) => number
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
      aria-orientation="vertical"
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
          (m) => aoMudar(noTempo(m.clientY)),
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
  aoMover: (a: number, b: number) => void
  aoSoltar: () => void
  aoRecomecar: () => void
}

/**
 * A linha do tempo: clicar leva o vídeo, arrastar marca um trecho. No toque, arrastar rola a página,
 * e o trecho se marca pelo botão e se ajusta pelas pontas.
 */
export function Margem(props: Props) {
  const { midia, andamento, presa, trecho, aoMover, aoSoltar, aoRecomecar } = props
  const ref = useRef<HTMLDivElement>(null)
  const { tocador } = midia
  const { duracao } = tocador
  const procurando = andamento != null
  const noTempo = (y: number) => {
    const r = ref.current!.getBoundingClientRect()
    return prende((y - r.top) / r.height) * duracao
  }

  const aoApertar = (e: PointerEvent) => {
    if (e.button || presa) return
    const t0 = noTempo(e.clientY)
    if (e.pointerType === 'touch') return
    e.preventDefault()
    const y0 = e.clientY
    let marcando = false
    let t1 = t0
    seguir(
      e,
      (m) => {
        if (!marcando && Math.abs(m.clientY - y0) > FOLGA) {
          marcando = true
          aoRecomecar()
        }
        t1 = noTempo(m.clientY)
        if (marcando) aoMover(t0, t1)
      },
      () => {
        if (marcando || !procurando) tocador.ir(Math.min(t0, marcando ? t1 : t0))
        if (marcando) aoSoltar()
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
      <div className="trecho" style={{ '--i': ini / duracao, '--f': fim / duracao }}>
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
      className="margem"
      role="group"
      aria-label="Linha do tempo"
      onPointerDown={aoApertar}
      onClick={(e) => {
        // O toque chega aqui já sem ser rolagem; o mouse foi resolvido ao soltar.
        if ((e.target as Element).closest('[role=slider]')) return
        const { pointerType } = e.nativeEvent as globalThis.PointerEvent
        if (pointerType === 'touch' && !procurando) tocador.ir(noTempo(e.clientY))
      }}
    >
      <Onda picos={midia.picos} />
      <Agulha
        midia={midia}
        andamento={andamento}
        noTempo={noTempo}
        aoMudar={(t) => !procurando && tocador.ir(t)}
      />
      {pontas}
    </div>
  )
}

interface PropsDaAgulha {
  midia: Midia
  andamento: number | null
  noTempo: (y: number) => number
  aoMudar: (t: number) => void
}
function Agulha({ midia, andamento, noTempo, aoMudar }: PropsDaAgulha) {
  const { tocador } = midia
  const { duracao } = tocador
  const tocando = useTocador(tocador, (t) => t.tempo)
  const t = andamento == null ? tocando : andamento * duracao
  const saltos: Record<string, number> = { PageDown: 5, PageUp: -5, Home: -duracao, End: duracao }
  return (
    <div className="agulha-lugar" style={{ '--p': t / duracao }}>
      <Alca
        classe="agulha"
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
