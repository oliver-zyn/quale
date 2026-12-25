import type { ComponentProps } from 'react'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { assinarAvisos, avisoAtual, faladoAtual, fecharAviso } from '../util/avisos.ts'
import { useAltura } from './useAltura.ts'

function Faixa(props: ComponentProps<'div'>) {
  const ref = useRef<HTMLDivElement>(null)
  useAltura(ref, '--alt-aviso')
  return <div ref={ref} className="aviso" role="region" aria-label="Aviso" {...props} />
}

export function Avisos() {
  const aviso = useSyncExternalStore(assinarAvisos, avisoAtual)
  const falado = useSyncExternalStore(assinarAvisos, faladoAtual)
  // Não some debaixo do mouse nem do foco do teclado.
  const [parado, setParado] = useState(false)
  const desfazer = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (aviso?.comFoco) desfazer.current?.focus()
  }, [aviso])
  // O aviso some com o foco dentro: sem isto, o teclado voltaria ao começo da página.
  const fechar = () => {
    if (desfazer.current === document.activeElement)
      document.querySelector('main')?.focus({ preventScroll: true })
    fecharAviso()
  }
  useEffect(() => {
    if (!aviso) return setParado(false)
    if (parado) return
    const relogio = setTimeout(fecharAviso, aviso.desfazer ? 7000 : 4000)
    return () => clearTimeout(relogio)
  }, [aviso, parado])
  return (
    <>
      {aviso && (
        <Faixa
          onPointerEnter={() => setParado(true)}
          onPointerLeave={() => setParado(false)}
          onFocus={() => setParado(true)}
          onBlur={() => setParado(false)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') fechar()
          }}
        >
          <span>{aviso.texto}</span>
          {aviso.desfazer && (
            <button
              ref={desfazer}
              type="button"
              onClick={() => {
                aviso.desfazer?.()
                fechar()
              }}
            >
              Desfazer
            </button>
          )}
        </Faixa>
      )}
      <div className="so-leitor" role="status">
        {falado}
      </div>
    </>
  )
}
