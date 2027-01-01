import { readFileSync } from 'node:fs'

// O que vai no site e no painel do Premiere e pede que a licença o acompanhe.
const LICENCAS = [
  ['Familjen Grotesk', 'https://github.com/Familjen-Sthlm/Familjen-Grotesk', 'src/fontes/OFL.txt'],
  ['Mediabunny', 'https://github.com/Vanilagy/mediabunny', 'node_modules/mediabunny/LICENSE'],
  ['React', 'https://github.com/facebook/react', 'node_modules/react/LICENSE'],
] as const

const catalogo = (quem: string) => `Catálogo de sons
Os nomes e os endereços são das páginas de https://www.myinstants.com e https://soundbible.com, onde
cada som pode ser ouvido. Desses sons o ${quem} leva só medidas do espectro, e não o áudio. Os sons são
de quem os fez.
`

/** O `licencas.txt` de quem o leva: o site ou o painel. */
export function textoDasLicencas(quem: 'site' | 'painel', ...outras: string[]) {
  const partes = LICENCAS.map(
    ([nome, codigo, licenca]) =>
      `${nome}\nCódigo-fonte: ${codigo}\n\n${readFileSync(licenca, 'utf8').trim()}\n`,
  )
  return [...partes, ...outras, catalogo(quem)].join(`\n${'='.repeat(72)}\n\n`)
}
