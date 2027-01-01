import { expect, test } from '@playwright/test'
import { abrirPainel, PremiereFalso } from '../../apoio/premiere.ts'

test('a prova responde a tudo', async ({ page }) => {
  test.setTimeout(90_000)
  const fora: string[] = []
  page.on('request', (r) => /^https?:/.test(r.url()) && fora.push(r.url()))
  const erros: string[] = []
  page.on('pageerror', (e) => erros.push(String(e)))
  const arquivo = process.env.VIDEO ?? 'testes/videos/sintetico.mp4'
  const premiere = new PremiereFalso({ arquivo, inicio: 10, fim: 30, entrada: 5, saida: 25 })
  await abrirPainel(page, 'dist-premiere/prova/painel', premiere)

  const estado = page.locator('#estado')
  const apertar = (nome: string) => page.getByRole('button', { name: nome }).click()
  const passo = async (n: number) => {
    await apertar(`${n}. `)
    await expect(estado).toContainText(`Passo ${n}: terminou`, { timeout: 60_000 })
  }
  await expect(page.locator('#versao')).toHaveText('Premiere 26.0.0')
  await passo(1)
  await passo(2)
  await apertar('3. ')
  for (const frase of ['UMA vez', 'há 2', 'há 1']) {
    await expect(estado).toContainText(frase)
    premiere.desfazer()
  }
  await expect(estado).toContainText('Passo 3: terminou')
  await passo(4)
  await passo(5)
  await passo(6)
  expect(premiere.marcadores).toHaveLength(60)
  await apertar('Apagar os marcadores')
  await expect(estado).toContainText('Limpeza: terminou')
  expect(premiere.marcadores).toHaveLength(0)
  await passo(7)
  await apertar('Copiar')
  await expect(estado).toContainText('Resultado copiado')

  const copiado = await page.locator('#texto').inputValue()
  if (process.env.MOSTRAR) console.log(copiado)
  expect(erros).toEqual([])
  expect(fora).toEqual([])
  expect(await page.evaluate(() => window.abertos)).toEqual(['https://quale.oliverzyn.com'])
  // No Premiere de mentira cada marcador é um Ctrl+Z, e a prova tem de perceber.
  expect(copiado.match(/^\[NÃO\].*/gm)).toEqual(['[NÃO] Os 3 marcadores somem com 3 Ctrl+Z.'])
  expect(copiado).toContain('acha 3 de 3 sons conhecidos')
  expect(copiado).not.toContain('sintetico')
})
