import { readdirSync, readFileSync, statSync } from 'node:fs'
import { expect, test } from 'vitest'
import { SONS_DA_ABERTURA } from '../../src/abertura/sons.ts'
import { lerCatalogo } from '../../src/busca/catalogo.ts'

const ler = (arquivo: string) => new Uint8Array(readFileSync(arquivo)).buffer

test('os sons da abertura têm o nome do catálogo e a onda desenhada', async () => {
  const { sons } = await lerCatalogo(ler('src/busca/catalogo.qcat'))
  expect(SONS_DA_ABERTURA).toHaveLength(10)
  for (const { nome, forma, pagina } of SONS_DA_ABERTURA) {
    expect(sons.find((s) => s.pagina === pagina)?.nome).toBe(nome)
    expect(forma, nome).toMatch(/^[0-9a-z]{48}$/)
  }
})

test('só as gravações com crédito estão no site, com no máximo 80 kB cada', () => {
  const arquivos = ['src', 'public']
    .flatMap((pasta) =>
      readdirSync(pasta, { recursive: true, encoding: 'utf8' }).map((a) => `${pasta}/${a}`),
    )
    .filter((a) => /\.(mp3|m4a|aac|ogg|opus|wav|flac)$/.test(a))
    .map((a) => a.replaceAll('\\', '/'))
  const comCredito = SONS_DA_ABERTURA.map((s) => `src/abertura/sons/${s.arquivo}.mp3`)
  expect(arquivos.toSorted()).toEqual(comCredito.toSorted())
  for (const a of arquivos) expect(statSync(a).size, a).toBeLessThanOrEqual(80_000)
})
