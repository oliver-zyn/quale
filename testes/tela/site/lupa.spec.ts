import type { Page } from '@playwright/test'
import { expect, test } from '@playwright/test'
import type { Caso } from '../../apoio/casos.ts'
import {
  MEIA_HORA,
  OITO_SONS,
  QUINZE_MINUTOS,
  TRES_SONS,
  UM_MINUTO,
} from '../../apoio/casos.ts'
import {
  abrirConhecido,
  conferirTela,
  escolher,
  LARGURAS,
  lerSons,
  mudarTamanho,
  posicao,
  SONS,
} from '../../apoio/tela.ts'

const { duracao: DURACAO } = QUINZE_MINUTOS
const linha = (page: Page, nome: string) => page.locator(SONS, { hasText: nome })
const horas = (page: Page) => page.locator('.horas button')
const desfazer = (page: Page) => page.getByRole('button', { name: 'Desfazer' }).click()

for (const [nome, caso] of Object.entries({
  '3 sons em 35 s': TRES_SONS,
  '8 sons em 35 s': OITO_SONS,
  '25 sons em 60 s': UM_MINUTO,
  '36 sons em 15:56': QUINZE_MINUTOS,
  '60 sons em 30 min': MEIA_HORA,
}) as [string, Caso][])
  test(`${nome}: tudo à vista em toda largura, sem corte`, async ({ page }) => {
    test.slow()
    await abrirConhecido(page, caso)
    await expect(page.locator('.cabeca h1')).toContainText(`${caso.sons.length} sons em `)
    await page.locator(SONS).nth(1).click()
    await page.getByRole('button', { name: 'Pausar' }).click()
    for (const tamanho of LARGURAS) {
      await mudarTamanho(page, tamanho)
      await conferirTela(page)
      const problemas = await page.evaluate(() => {
        const ruins: string[] = []
        const { scrollHeight } = document.documentElement
        if (scrollHeight > innerHeight) ruins.push(`a página rola ${scrollHeight - innerHeight}`)
        for (const el of document.querySelectorAll<HTMLElement>('.nome, .bt, .instante, .resumo')) {
          if (!el.checkVisibility() || el.closest('.horas')) continue
          if (el.scrollWidth > el.clientWidth + 1 && el.clientWidth)
            ruins.push(`${el.textContent} cortado`)
          const { left, right } = el.getBoundingClientRect()
          if (left < 0 || right > innerWidth) ruins.push(`${el.textContent} fora da tela`)
        }
        const lupa = document.querySelector('.lupa')!.getBoundingClientRect()
        for (const el of document.querySelectorAll('.dizeres .acoes .bt, .dizeres > .nome')) {
          const r = el.getBoundingClientRect()
          if (r.bottom > Math.min(lupa.bottom, innerHeight) || r.top < lupa.top)
            ruins.push(`${el.textContent} fora da lupa`)
        }
        return ruins
      })
      expect(problemas, `${tamanho.width} px`).toEqual([])
      // Rolar a lista leva a todo som, e "Mais" acaba.
      await page.locator(SONS).last().scrollIntoViewIfNeeded()
      await expect(page.locator(SONS).last()).toBeInViewport({ ratio: 0.99 })
      await page.locator('.rolo').evaluate((el) => el.scrollTo(0, 1e5))
      await expect(page.locator('.mais')).toHaveCount(0)
      await page.locator('.rolo').evaluate((el) => el.scrollTo(0, 0))
    }
  })

test('um som repetido é uma linha, com todas as horas na lupa, e tirar vale só para uma', async ({
  page,
}) => {
  test.slow()
  await abrirConhecido(page, QUINZE_MINUTOS)
  const antes = await lerSons(page)
  expect(antes).toHaveLength(36)
  const caixa = linha(page, 'Cash Register')
  await expect(caixa).toHaveCount(1)
  await expect(caixa).toContainText('10×')
  await caixa.click()
  await expect(horas(page)).toHaveCount(10)
  await expect(page.locator('.horas [aria-current]')).toHaveText('1:16')

  await horas(page).nth(4).click()
  await expect.poll(() => posicao(page)).toBeGreaterThan(500)
  const hora = await page.locator('.linha-de-cima .instante').innerText()
  await expect(caixa).toHaveAttribute('aria-current', 'true')

  await page.getByRole('button', { name: 'Não é Cash Register, ver parecidos' }).click()
  await page.getByRole('button', { name: 'Tirar da lista' }).click()
  await expect(caixa).toContainText('9×')
  const depois = await lerSons(page)
  expect(depois).toEqual(antes.filter((s) => s.hora !== hora))
  await desfazer(page)
  await expect(caixa).toContainText('10×')
  expect(await lerSons(page)).toEqual(antes)
})

test('"É este" vale para uma vez ou para todas, e "Desfazer" devolve todas', async ({ page }) => {
  test.slow()
  await abrirConhecido(page, QUINZE_MINUTOS)
  const antes = await lerSons(page)
  const talvez = (sons: typeof antes) => sons.filter((s) => s.nome === 'Talvez bonk meme').length
  expect(talvez(antes)).toBe(4)
  const bonk = linha(page, 'bonk meme')

  await bonk.click()
  await page.getByRole('button', { name: 'É este nas 4 vezes: bonk meme' }).click()
  await expect(bonk).toContainText('4× bonk meme')
  await expect(page.locator('.aviso')).toContainText('Confirmado nas 4 vezes: bonk meme')
  expect(talvez(await lerSons(page))).toBe(0)
  await desfazer(page)
  await expect(bonk).toContainText('4× Talvez bonk meme')
  await expect(page.locator('.item.atual')).toContainText('bonk meme')
  expect(await lerSons(page)).toEqual(antes)

  await bonk.click()
  await page.getByRole('button', { name: 'É este: bonk meme' }).click()
  expect(talvez(await lerSons(page))).toBe(3)
  await desfazer(page)
  expect(await lerSons(page)).toEqual(antes)
})

test('som anterior e próximo passam por todos, e não perdem o foco no fim', async ({ page }) => {
  await abrirConhecido(page, TRES_SONS)
  const proximo = page.getByRole('button', { name: 'Próximo som' })
  await page.getByRole('button', { name: 'Som anterior' }).press('Enter')
  await expect(page.locator('.qual')).toHaveText('1 de 3')
  await proximo.press('Enter')
  await proximo.press('Enter')
  await expect(page.locator('.qual')).toHaveText('3 de 3')
  await expect(proximo).toHaveAttribute('aria-disabled', 'true')
  await expect(proximo).toBeFocused()
})

test('só o vídeo longo tem marcas de minuto', async ({ page }) => {
  test.slow()
  await abrirConhecido(page, OITO_SONS)
  await expect(page.locator('.faixa')).toBeVisible()
  await expect(page.locator('.minutos')).toHaveCount(0)
  await abrirConhecido(page, QUINZE_MINUTOS)
  await expect(page.locator('.minutos span')).toHaveCount(15)
  await expect(page.locator('.minutos .com-hora')).toHaveText(['5:00', '10:00', '15:00'])
  for (const tamanho of LARGURAS) {
    await mudarTamanho(page, tamanho)
    const faixa = (await page.locator('.faixa').boundingBox())!
    const lugares = await page
      .locator('.minutos .com-hora')
      .evaluateAll((l) => l.map((e) => e.getBoundingClientRect()).map((r) => [r.left, r.right]))
    lugares.forEach(([esq, dir], i) => {
      expect(dir).toBeLessThanOrEqual(faixa.x + faixa.width)
      if (i) expect(esq, `${tamanho.width} px`).toBeGreaterThan(lugares[i - 1]![1]!)
    })
  }
})

test('num vídeo longo, um toque abre 1 minuto na lupa, e outro acerta o ponto', async ({
  browser,
}) => {
  test.slow()
  const contexto = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  })
  const page = await contexto.newPage()
  await abrirConhecido(page, QUINZE_MINUTOS)
  const tocar = async (onda: string, parte: number) => {
    const r = (await page.locator(onda).boundingBox())!
    await page.touchscreen.tap(r.x + r.width * parte, r.y + r.height / 2)
  }
  // Aos 478 s, no minuto que vai de 7:00 a 8:00.
  await tocar('.faixa', 0.5)
  expect(await posicao(page)).toBeCloseTo(DURACAO / 2, -1)
  await tocar('.lente', 0.25)
  const perto = await posicao(page)
  expect(Math.abs(perto - 435)).toBeLessThan(0.3)
  // Mais um toque na mesma lupa continua no mesmo minuto.
  await tocar('.lente', 0.6)
  expect(Math.abs((await posicao(page)) - 456)).toBeLessThan(0.3)
  await contexto.close()
})

test('a onda de 30 minutos se desenha sem travar a tela', async ({ page }) => {
  test.slow()
  await abrirConhecido(page, MEIA_HORA)
  await escolher(page, 'Vine Boom')
  const pior = await page.evaluate(async () => {
    let maior = 0
    let antes = performance.now()
    const fim = antes + 1500
    while (antes < fim) {
      await new Promise(requestAnimationFrame)
      const agora = performance.now()
      maior = Math.max(maior, agora - antes)
      antes = agora
    }
    return maior
  })
  expect(pior, 'milissegundos entre dois quadros').toBeLessThan(200)
})
