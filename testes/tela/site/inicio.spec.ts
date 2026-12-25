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
  expect(pedidos.filter((u) => /qcat|wasm|trabalhador|tons/.test(u))).toEqual([])
})

test('os botões da abertura tocam sons gerados na hora, sem pedir nada', async ({ page }) => {
  // Conta quem liga som, e não o que ele toca: cada som é uma receita diferente.
  await page.addInitScript(() => {
    const w = window as unknown as { ligados: number }
    w.ligados = 0
    const ligar = AudioScheduledSourceNode.prototype.start
    for (const no of [OscillatorNode, AudioBufferSourceNode])
      no.prototype.start = function (...args: []) {
        w.ligados++
        return ligar.apply(this, args)
      }
  })
  const ligados = () => page.evaluate(() => (window as unknown as { ligados: number }).ligados)
  await page.goto('/')
  await page.waitForLoadState('networkidle')
  const pedidos: string[] = []
  // O Chrome pode pedir o ícone do site a qualquer hora.
  page.on('request', (r) => r.url().endsWith('/icone.svg') || pedidos.push(r.url()))
  await expect(page.getByRole('heading', { name: 'Sons de exemplo' })).toBeVisible()
  const botoes = page.getByRole('button', { name: /^Tocar o exemplo / })
  await expect(botoes).toHaveCount(10)
  for (const botao of await botoes.all()) {
    const antes = await ligados()
    await botao.click()
    expect(await ligados(), 'tocou').toBeGreaterThan(antes)
  }
  await expect(page.locator('.demonstracao .atual')).toHaveCount(1)
  await expect(page.locator('.demonstracao .atual')).toHaveCount(0)
  await botoes.first().press('ArrowRight')
  await expect(botoes.nth(1)).toBeFocused()
  expect(pedidos).toEqual([])
})

test('ao abrir, os botões acendem um a um uma vez só; com movimento reduzido, nenhum', async ({
  page,
}) => {
  await page.clock.install()
  // Conta os passos marcados: depois do último botão, não pode sobrar nenhum.
  await page.addInitScript(() => {
    const w = window as unknown as { passos: number }
    w.passos = 0
    const marcar = window.setTimeout
    window.setTimeout = ((fazer: TimerHandler, espera?: number, ...resto: unknown[]) => {
      if (espera === 420) w.passos++
      return marcar(fazer, espera, ...resto)
    }) as typeof window.setTimeout
  })
  const passos = () => page.evaluate(() => (window as unknown as { passos: number }).passos)
  await page.goto('/')
  const aceso = page.locator('.demonstracao .atual')
  const nomes = await page.locator('.demonstracao .nome').allTextContents()
  await expect(aceso).toHaveCount(0)
  for (const nome of nomes) {
    await page.clock.runFor(420)
    await expect(aceso).toHaveText(nome)
  }
  await page.clock.runFor(420)
  await expect(aceso).toHaveCount(0)
  const dados = await passos()
  expect(dados).toBeGreaterThanOrEqual(nomes.length)
  await page.clock.runFor(4200)
  await expect(aceso).toHaveCount(0)
  expect(await passos(), 'o passeio acabou').toBe(dados)

  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.reload()
  await expect(page.locator('.demonstracao')).toBeVisible()
  await page.clock.runFor(420)
  await expect(aceso).toHaveCount(0)
})

test('no celular, a frase fala do celular, e não há onde soltar', async ({ browser }) => {
  const contexto = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  })
  const page = await contexto.newPage()
  await page.goto('/')
  await expect(page.getByText('O vídeo não sai do seu celular.')).toBeVisible()
  await expect(page.getByText('Solte o vídeo aqui')).toHaveCount(0)
  await contexto.close()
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
