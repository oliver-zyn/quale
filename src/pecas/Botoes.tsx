import type { ComponentProps } from 'react'
import { useCallback, useEffect, useState } from 'react'
import { avisar, dizer } from '../util/avisos.ts'
import { copiar } from '../util/copiar.ts'
import type { NomeDoIcone } from './Icone.tsx'
import { Icone } from './Icone.tsx'

const classes = (...c: (string | undefined)[]) => c.filter(Boolean).join(' ')

export const Botao = ({ className, ...resto }: ComponentProps<'button'>) => (
  <button type="button" className={classes('bt', className)} {...resto} />
)

interface PropsDoIcone extends ComponentProps<'button'> {
  icone: NomeDoIcone
  /** Aparece com o mouse em cima e, sem `aria-label`, é o nome lido. */
  title: string
}
export const BotaoIcone = ({ icone, className, ...resto }: PropsDoIcone) => (
  <Botao aria-label={resto.title} className={classes('icone', className)} {...resto}>
    <Icone nome={icone} />
  </Botao>
)

export const NOVA_ABA = { target: '_blank', rel: 'noopener noreferrer' } as const

export const AbrirPagina = ({ nome, pagina }: { nome: string; pagina: string }) => (
  <a
    className="bt icone"
    href={pagina}
    {...NOVA_ABA}
    title="Abrir a página do som"
    aria-label={`Abrir a página de ${nome} (outra aba)`}
  >
    <Icone nome="abrir" />
  </a>
)

export const OuvirNaPagina = ({ nome, pagina }: { nome: string; pagina: string }) => (
  <a className="bt puro" href={pagina} {...NOVA_ABA} aria-label={`Ouvir na página: ${nome} (outra aba)`}>
    Ouvir na página
  </a>
)

/** O que faz de um botão o de copiar aquele nome. */
export function useCopiarNome() {
  const [copiado, setCopiado] = useState<{ nome: string } | null>(null)
  useEffect(() => {
    if (!copiado) return
    const relogio = setTimeout(() => setCopiado(null), 1800)
    return () => clearTimeout(relogio)
  }, [copiado])
  const aoCopiar = useCallback(async (nome: string) => {
    if (!(await copiar(nome))) {
      avisar('Não deu para copiar. Selecione o nome e use Ctrl+C')
      return
    }
    setCopiado({ nome })
    dizer(`Nome copiado: ${nome}`)
  }, [])
  return (nome: string) => ({
    'aria-label': `Copiar nome: ${nome}`,
    onClick: () => void aoCopiar(nome),
    children: copiado?.nome === nome ? 'Copiado' : 'Copiar nome',
  })
}

interface PropsDoSalvar {
  nome: string
  salvo: boolean
  aoMudar: () => void
}
export const Salvar = ({ nome, salvo, aoMudar }: PropsDoSalvar) => (
  <BotaoIcone
    icone={salvo ? 'salvo' : 'salvar'}
    title={salvo ? 'Tirar dos salvos' : 'Salvar'}
    aria-label={`Salvar ${nome}`}
    aria-pressed={salvo}
    onClick={aoMudar}
  />
)
