/** Acima disto, em letras, o nome não cabe numa linha do tamanho grande. */
const COMPRIDO = 24

/** O nome grande do painel. */
export function NomeDoSom({ nome, talvez }: { nome: string; talvez?: boolean }) {
  const letras = nome.length + (talvez ? 7 : 0)
  return (
    <p className={letras > COMPRIDO ? 'nome comprido' : 'nome'}>
      {talvez && <i>Talvez </i>}
      {nome}
    </p>
  )
}
