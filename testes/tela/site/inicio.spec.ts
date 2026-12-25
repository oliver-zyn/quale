import { expect, test } from '@playwright/test'
import { ENDERECO } from '../../../src/site.ts'
import { abrirVideo, conferirLarguras, video } from '../../apoio/tela.ts'

test('a tela inicial cabe em toda largura e não baixa a busca antes do vídeo', async ({ page }) => {
  const pedidos: string[] = []
  page.on('request', (r) => pedidos.push(r.url()))
  await page.goto('/')
  await expect(page.getByText('O vídeo não sai do seu computador.')).toBeVisible()
  await expect(page.getByText('ainda não está ligada')).toHaveCount(0)
  await conferirLarguras(page)
  await page.waitForLoadState('networkidle')
  expect(pedidos.filter((u) => /qcat|wasm|trabalhador/.test(u))).toEqual([])
})

test('recarregar funciona em qualquer tela, sem erro nem arquivo que falta', async ({ page }) => {
  const erros: string[] = []
  page.on('pageerror', (e) => erros.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') erros.push(m.text())
  })
  page.on('response', (r) => {
    if (r.status() >= 400) erros.push(`${r.status()} ${r.url()}`)
  })
  const inicio = page.getByRole('heading', { name: 'Qual é o nome daquele som?' })
  await page.goto('/')
  await page.reload()
  await expect(inicio).toBeVisible()

  await page.getByRole('button', { name: /^Meus sons/ }).click()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Nada salvo ainda' })).toBeVisible()

  // O vídeo não fica guardado: recarregar volta ao começo.
  await page.getByRole('button', { name: 'Escolher um vídeo' }).click()
  await abrirVideo(page, video('com-som.mp4'))
  await expect(page).toHaveURL(/#video$/)
  await expect(page.getByRole('button', { name: 'Tocar', exact: true })).toBeVisible()
  await page.reload()
  await expect(inicio).toBeVisible()
  expect(erros).toEqual([])
})

test('a prévia do link tem endereço absoluto e imagem de 1200 por 630', async ({ page }) => {
  // Sem JavaScript, como os robôs que leem a página.
  const html = await (await page.request.get('/')).text()
  expect(html, 'os buscadores podem mostrar o site').not.toContain('noindex')
  const og = (nome: string) => html.match(`property="og:${nome}"\\s+content="([^"]+)"`)?.[1]
  expect(og('title')).toBeTruthy()
  expect(og('description')).toBeTruthy()
  expect(og('url')).toBe(`${ENDERECO}/`)
  expect(og('image')).toMatch(new RegExp(`^${ENDERECO}/`))
  const imagem = await (await page.request.get(new URL(og('image')!).pathname)).body()
  expect([imagem.readUInt32BE(16), imagem.readUInt32BE(20)]).toEqual([1200, 630])
  expect([og('image:width'), og('image:height')]).toEqual(['1200', '630'])

  const icone = html.match(/rel="icon" href="([^"]+)"/)![1]!
  expect((await page.request.get(icone)).headers()['content-type']).toContain('image/svg+xml')
})
