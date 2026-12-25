const DESENHOS = {
  tocar: <path d="M7 4.5v15l12-7.500z" fill="currentColor" strokeLinejoin="round" />,
  pausar: <path d="M8.500 5v14M15.500 5v14" strokeWidth="4" />,
  abrir: <path d="M8 5h11v11M19 5 5.500 18.500" />,
  salvar: <path d="M6.500 4h11v16l-5.500-4.300L6.500 20z" strokeLinejoin="round" />,
  salvo: (
    <path d="M6.500 4h11v16l-5.500-4.300L6.500 20z" fill="currentColor" strokeLinejoin="round" />
  ),
  fechar: <path d="M5.500 5.500l13 13M18.500 5.500l-13 13" />,
  som: (
    <>
      <path d="M4 9.500v5h3.500L13 19V5L7.500 9.500z" strokeLinejoin="round" />
      <path d="M16.500 9a4.500 4.500 0 0 1 0 6M19 6.500a8 8 0 0 1 0 11" />
    </>
  ),
  mudo: (
    <>
      <path d="M4 9.500v5h3.500L13 19V5L7.500 9.500z" strokeLinejoin="round" />
      <path d="m16.500 9.500 5 5M21.500 9.500l-5 5" />
    </>
  ),
}
export type NomeDoIcone = keyof typeof DESENHOS

export const Icone = ({ nome }: { nome: NomeDoIcone }) => (
  <svg
    className="ic"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    aria-hidden="true"
  >
    {DESENHOS[nome]}
  </svg>
)
