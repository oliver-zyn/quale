import type { PointerEvent } from 'react'
import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react'
import {
  assinarVolume,
  conferirVolume,
  PASSO,
  porVolume,
  silenciar,
  volumeAtual,
} from '../midia/volume.ts'
import { cor, medida } from '../util/medida.ts'
import { seguir } from '../util/seguir.ts'
import { BotaoIcone } from './Botoes.tsx'
import { barra, useDesenho } from './useDesenho.ts'

/** O volume de tudo o que o site toca, sempre à vista. */
export function Volume() {
  const { nivel, mudo, fixo } = useSyncExternalStore(assinarVolume, volumeAtual)
  useEffect(conferirVolume, [])
  const icone = mudo ? 'mudo' : nivel <= 33 ? 'baixo' : nivel <= 66 ? 'medio' : 'alto'
  return (
    <div className="volume" role="group" aria-label="Volume do site">
      <BotaoIcone
        className="mudo"
        icone={icone}
        title={mudo ? 'Ligar o som' : 'Tirar o som'}
        onClick={silenciar}
      />
      {!fixo && <Regua agora={mudo ? 0 : nivel} />}
    </div>
  )
}

/** O teclado e o leitor de tela usam o campo escondido; o mouse e o dedo, a régua inteira. */
function Regua({ agora }: { agora: number }) {
  const campo = useRef<HTMLInputElement>(null)
  const regua = useDesenho(
    useCallback(
      (c, l, a) => {
        const passo = medida('--passo-da-regua')
        const grossura = medida('--barra-da-onda')
        const menor = medida('--menor-da-regua')
        const [acesa, apagada] = [cor('--cor-texto'), cor('--cor-contorno')]
        const n = Math.floor(l / passo)
        for (let i = 0; i < n; i++) {
          const altura = menor + ((a - menor) * i) / Math.max(1, n - 1)
          barra(c, i * passo, altura, a, grossura, i / n < agora / 100 ? acesa : apagada)
        }
      },
      [agora],
    ),
  )

  const aoApertar = (e: PointerEvent) => {
    if (e.button) return
    e.preventDefault()
    campo.current!.focus({ preventScroll: true, focusVisible: false })
    // Quem arrasta até o zero e liga o som de novo volta ao nível de antes do gesto.
    const volta = volumeAtual().nivel
    const por = ({ clientX }: { clientX: number }) => {
      const r = regua.current!.getBoundingClientRect()
      porVolume(((clientX - r.left) / r.width) * 100, volta)
    }
    por(e)
    seguir(e, por, () => {})
  }

  return (
    <div className="regua" onPointerDown={aoApertar}>
      <canvas ref={regua} aria-hidden="true" />
      <input
        ref={campo}
        type="range"
        min={0}
        max={100}
        step={PASSO}
        aria-label="Volume"
        aria-valuetext={agora ? `${agora}%` : 'Sem som'}
        value={agora}
        onChange={(e) => porVolume(Number(e.target.value))}
      />
    </div>
  )
}
