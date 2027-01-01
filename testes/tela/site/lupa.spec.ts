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
  await expect(horas(page)).toHaveText(['1:42?', '5:30?', '7:35?', '13:54?'])
  await page.getByRole('button', { name: 'É este nas 4 vezes: bonk meme' }).click()
  await expect(bonk).toContainText('4× bonk meme')
  await expect(horas(page)).toHaveText(['1:42', '5:30', '7:35', '13:54'])
  await expect(page.locator('.aviso')).toContainText('Confirmado nas 4 vezes: bonk meme')
  expect(talvez(await lerSons(page))).toBe(0)
  await desfazer(page)
  await expect(bonk).toContainText('4× Talvez bonk meme')
  await expect(page.locator('.item.atual')).toContainText('bonk meme')
  expect(await lerSons(page)).toEqual(antes)

  await bonk.click()
  await page.getByRole('button', { name: 'É este: bonk meme' }).click()
  // As horas dizem quais ainda são "Talvez".
  await expect(horas(page)).toHaveText(['1:42', '5:30?', '7:35?', '13:54?'])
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

test('vídeo deitado em janela estreita: os controles não tapam o vídeo nem a onda', async ({
  page,
}) => {
  test.slow()
  await abrirConhecido(page, QUINZE_MINUTOS)
  // 640 x 400 é a janela de 1280 x 800 com a letra a 200%.
  const janelas = [[640, 400], [700, 700], [760, 640], [760, 900], [390, 844], [360, 740]] as const
  for (const proporcao of [16 / 9, 4 / 3])
    for (const [width, height] of janelas) {
      await page
        .locator('.folha')
        .evaluate((el, p) => (el as HTMLElement).style.setProperty('--proporcao', String(p)), proporcao)
      await mudarTamanho(page, { width, height })
      const [palco, faixa, minutos, lista, controles] = await Promise.all(
        ['.palco', '.faixa', '.minutos', '.indice', '.controles .bt'].map((seletor) =>
          page.locator(seletor).evaluateAll((l) => {
            const r = l.map((el) => el.getBoundingClientRect())
            return {
              topo: Math.min(...r.map((x) => x.top)),
              base: Math.max(...r.map((x) => x.bottom)),
            }
          }),
        ),
      )
      const onde = `${width} x ${height}, ${proporcao.toFixed(2)}`
      expect(controles!.topo, onde).toBeGreaterThanOrEqual(palco!.base - 0.5)
      expect(controles!.base, onde).toBeLessThanOrEqual(minutos!.topo + 0.5)
      expect(lista!.base, onde).toBeLessThanOrEqual(minutos!.topo + 0.5)
      expect(faixa!.topo, onde).toBeGreaterThan(controles!.topo)
    }
})

test('vídeo deitado sem sons, no celular: os controles têm a largura da onda', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await abrirConhecido(page, { ...UM_MINUTO, sons: [] })
  const [regua, faixa] = await Promise.all(
    ['.regua', '.faixa'].map((s) => page.locator(s).boundingBox()),
  )
  expect(regua!.x + regua!.width).toBeCloseTo(faixa!.x + faixa!.width, 0)
})

/** "Mais" diz quantos sons há para baixo. Num vídeo sem som repetido. */
const maisContaCerto = (page: Page) =>
  expect(async () => {
    // O botão e a lista no mesmo instante, porque ela pode estar andando.
    const { diz, certo } = await page.locator(SONS).evaluateAll((l) => {
      const chao = document.querySelector('.rolo')!.getBoundingClientRect().bottom + 8
      const abaixo = l.filter((b) => b.getBoundingClientRect().bottom > chao).length
      return { diz: document.querySelector('.mais')?.textContent, certo: `Mais ${abaixo}` }
    })
    expect(diz).toBe(certo)
  }).toPass({ timeout: 5_000 })

test('"Mais" rola a lista, diz quantos faltam e, no fim, deixa o foco no último som', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await abrirConhecido(page, UM_MINUTO)
  const mais = page.locator('.mais')
  const rolado = () => page.locator('.rolo').evaluate((el) => el.scrollTop)
  await maisContaCerto(page)
  const antes = await rolado()
  await mais.click()
  await expect.poll(rolado).toBeGreaterThan(antes + 50)
  await mais.focus()
  await expect(async () => {
    if (await mais.count()) await mais.press('Enter', { timeout: 500 })
    await expect(mais).toHaveCount(0, { timeout: 500 })
  }).toPass()
  await expect(page.locator(SONS).last()).toBeFocused()
  await expect(page.locator(SONS).last()).toBeInViewport({ ratio: 0.99 })
})

/** Espera a lista parar e diz onde. */
const ondeParou = (page: Page) =>
  page.locator('.rolo').evaluate(async (rolo) => {
    // Meio segundo de quadros: a rolagem suave demora alguns para sair do lugar.
    for (let iguais = 0, antes = -1; iguais < 30;) {
      await new Promise(requestAnimationFrame)
      iguais = rolo.scrollTop === antes ? iguais + 1 : 0
      antes = rolo.scrollTop
    }
    return rolo.scrollTop
  })

for (const [width, height] of [[390, 844], [1280, 800]] as const)
  test(`em ${width} px, a busca acaba com a lista indo até o último som, e ela fica no primeiro`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height })
    // A resposta final da busca chega assim que a lista começa a deslizar.
    await page.addInitScript(() => {
      // Um Web Worker só.
      Object.defineProperty(navigator, 'hardwareConcurrency', { value: 2 })
      let acabar: (() => void) | undefined
      const { set } = Object.getOwnPropertyDescriptor(Worker.prototype, 'onmessage')!
      Object.defineProperty(Worker.prototype, 'onmessage', {
        set(this: Worker, ouvir: (e: { data: unknown }) => void) {
          let busca = 0
          set!.call(this, (e: MessageEvent) => {
            const { tipo, id, andamento } = e.data
            if (tipo === 'pronto' && id === busca) return
            if (andamento?.achados.length) {
              busca = id
              acabar = () => ouvir({ data: { tipo: 'pronto', id } })
            }
            ouvir(e)
          })
        },
      })
      const { scrollBy } = Element.prototype
      Element.prototype.scrollBy = function (this: Element, ...args: unknown[]) {
        ;(scrollBy as (...a: unknown[]) => void).apply(this, args)
        if (acabar) queueMicrotask(acabar)
        acabar = undefined
      } as typeof scrollBy
    })
    await abrirConhecido(page, UM_MINUTO)
    expect(await ondeParou(page)).toBe(0)
    await expect(page.locator('.item.atual')).toHaveText('0:00 Duck toy sound')
    await expect(page.locator('.item.atual')).toBeInViewport({ ratio: 1 })
    await maisContaCerto(page)
  })

for (const [como, evento] of [
  ['pelo "Mais"', null],
  ['com a roda do mouse', 'wheel'],
  ['com o dedo', 'touchmove'],
  ['pelo teclado, com a lista já parada', 'parada'],
] as const)
  test(`a vez que muda não para a lista que a pessoa rola ${como}`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await abrirConhecido(page, UM_MINUTO)
    expect(await ondeParou(page)).toBe(0)
    if (evento === 'parada') {
      await page.locator(SONS).last().evaluate((b: HTMLElement) => b.click())
      expect(await ondeParou(page)).toBeGreaterThan(900)
    }
    // Sem nenhum quadro no meio: a lista mal saiu do lugar, e o segundo som está à vista.
    await page.evaluate(
      async ({ sons, evento }) => {
        const rolo = document.querySelector('.rolo')!
        const botoes = document.querySelectorAll<HTMLElement>(sons)
        const oReactDesenhar = async () => {
          for (let i = 0; i < 10; i++) await null
        }
        if (evento === 'parada') rolo.scrollTo({ top: 0, behavior: 'instant' })
        // A lista começa a ir sozinha até o último som.
        else [...botoes].at(-1)!.click()
        await oReactDesenhar()
        if (!evento) document.querySelector<HTMLElement>('.mais')!.click()
        else {
          if (evento !== 'parada') rolo.dispatchEvent(new Event(evento))
          rolo.scrollBy({ top: 200, behavior: 'smooth' })
        }
        await oReactDesenhar()
        botoes[1]!.click()
      },
      { sons: SONS, evento },
    )
    await expect(page.locator('.qual')).toHaveText('2 de 25')
    expect(await ondeParou(page)).toBeGreaterThan(50)
  })

test('com o dedo na lupa, ela mostra o mesmo pedaço até soltar', async ({ browser }) => {
  const contexto = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  })
  const page = await contexto.newPage()
  await abrirConhecido(page, OITO_SONS)
  await escolher(page, 'Vine Boom')
  await page.getByRole('button', { name: 'Pausar' }).click()
  const aro = () => page.locator('.contorno path').getAttribute('d')
  // O aro desliza até o som.
  await expect(async () => {
    const d = await aro()
    await page.waitForTimeout(100)
    expect(await aro()).toBe(d)
  }).toPass()
  const antes = await aro()
  const r = (await page.locator('.lente').boundingBox())!
  const toque = await contexto.newCDPSession(page)
  const dedo = (type: 'touchStart' | 'touchMove' | 'touchEnd', parte?: number) =>
    toque.send('Input.dispatchTouchEvent', {
      type,
      touchPoints:
        parte === undefined ? [] : [{ x: r.x + r.width * parte, y: r.y + r.height / 2 }],
    })
  const comeco = await posicao(page)
  await dedo('touchStart', 0.5)
  for (const parte of [0.4, 0.3, 0.2, 0.1, 0.02]) await dedo('touchMove', parte)
  await expect.poll(() => posicao(page)).toBeLessThan(comeco)
  await page.waitForTimeout(400)
  expect(await aro()).toBe(antes)
  await dedo('touchEnd')
  await expect.poll(aro).not.toBe(antes)
  await contexto.close()
})
