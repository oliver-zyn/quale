const DESENHOS = {
  tocar: <path d="M7 4.5v15l12-7.500z" fill="currentColor" strokeLinejoin="round" />,
  pausar: <path d="M8.500 5v14M15.500 5v14" strokeWidth="4" />,
  abrir: <path d="M8 5h11v11M19 5 5.500 18.500" />,
  salvar: <path d="M6.500 4h11v16l-5.500-4.300L6.500 20z" strokeLinejoin="round" />,
  salvo: (
    <path d="M6.500 4h11v16l-5.500-4.300L6.500 20z" fill="currentColor" strokeLinejoin="round" />
  ),
  fechar: <path d="M5.500 5.500l13 13M18.500 5.500l-13 13" />,
  baixo: (
    <>
      <path d="M2.500 9.500v5H6l5 4v-13l-5 4z" strokeLinejoin="round" />
      <path d="M14 9.800a4 4 0 0 1 0 4.400" />
    </>
  ),
  medio: (
    <>
      <path d="M2.500 9.500v5H6l5 4v-13l-5 4z" strokeLinejoin="round" />
      <path d="M14 9.800a4 4 0 0 1 0 4.400M16.800 7.300a8 8 0 0 1 0 9.400" />
    </>
  ),
  alto: (
    <>
      <path d="M2.500 9.500v5H6l5 4v-13l-5 4z" strokeLinejoin="round" />
      <path d="M14 9.800a4 4 0 0 1 0 4.400M16.800 7.300a8 8 0 0 1 0 9.400M19.600 4.800a12 12 0 0 1 0 14.400" />
    </>
  ),
  mudo: (
    <>
      <path d="M2.500 9.500v5H6l5 4v-13l-5 4z" strokeLinejoin="round" />
      <path d="m15.500 9 6 6M21.500 9l-6 6" />
    </>
  ),
  antes: <path d="M14.500 5.500 8 12l6.500 6.500" />,
  depois: <path d="M9.500 5.500 16 12l-6.500 6.500" />,
  descer: <path d="M5.500 9.500 12 16l6.500-6.500" />,
}
export type NomeDoIcone = keyof typeof DESENHOS

export const Icone = ({ nome }: { nome: NomeDoIcone }) => (
  <svg
    className="ic"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    aria-hidden="true"
  >
    {DESENHOS[nome]}
  </svg>
)
