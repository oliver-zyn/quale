import { useEffect, useState, useSyncExternalStore } from 'react'
import { assinarAvisos, avisoAtual, faladoAtual, fecharAviso } from '../util/avisos.ts'

export function Avisos() {
  const aviso = useSyncExternalStore(assinarAvisos, avisoAtual)
  const falado = useSyncExternalStore(assinarAvisos, faladoAtual)
  // Não some debaixo do mouse nem do foco do teclado.
  const [parado, setParado] = useState(false)
  useEffect(() => {
    if (!aviso) return setParado(false)
    if (parado) return
    const relogio = setTimeout(fecharAviso, aviso.desfazer ? 7000 : 4000)
    return () => clearTimeout(relogio)
  }, [aviso, parado])
  return (
    <>
      {aviso && (
        <div
          className="aviso"
          onPointerEnter={() => setParado(true)}
          onPointerLeave={() => setParado(false)}
          onFocus={() => setParado(true)}
          onBlur={() => setParado(false)}
        >
          <span>{aviso.texto}</span>
          {aviso.desfazer && (
            <button
              type="button"
              onClick={() => {
                aviso.desfazer?.()
                fecharAviso()
              }}
            >
              Desfazer
            </button>
          )}
        </div>
      )}
      <div className="so-leitor" role="status">
        {falado}
      </div>
    </>
  )
}
