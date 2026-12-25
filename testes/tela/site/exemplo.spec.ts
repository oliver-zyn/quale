import { expect, test } from '@playwright/test'
import {
  abrirExemplo,
  arrastar,
  conferirLarguras,
  mudarTamanho,
  posicao,
} from '../../apoio/tela.ts'

const DURACAO = 22.5
const linhas = '.linhas .vai'

test('os sons surgem durante a busca, e cancelar volta ao início', async ({ page }) => {
  await page.goto('/')
  // O relógio só anda quando o teste manda: numa máquina lenta, a busca acabaria antes da conferência.
  await page.evaluate(() => {
    let agora = performance.now()
    performance.now = () => agora
    Object.assign(window, { passar: (ms: number) => (agora += ms) })
  })
  await page.getByRole('button', { name: 'Ver com um exemplo' }).click()
  await expect(page.getByRole('progressbar')).toBeVisible()
  await expect(page.locator(linhas)).toHaveCount(0)
  await page.evaluate(() => (window as unknown as { passar(ms: number): void }).passar(2500))
  await expect(page.locator(linhas).first()).toBeVisible()
  await expect(page.getByRole('progressbar')).toBeVisible()
  await conferirLarguras(page)
  await page.getByRole('button', { name: 'Cancelar' }).click()
  await expect(page.getByRole('heading', { name: 'Qual é o nome daquele som?' })).toBeVisible()
})

test('tocar, ir até um som, copiar o nome e salvar', async ({ page }) => {
  await abrirExemplo(page)
  await expect(page.locator(linhas)).toHaveCount(10)
  await expect(page.getByRole('button', { name: 'Tocar', exact: true })).toBeFocused()
  await conferirLarguras(page)
  await page.setViewportSize({ width: 1280, height: 800 })

  await page.keyboard.press('Space')
  await expect.poll(() => posicao(page)).toBeGreaterThan(0.2)
  await page.keyboard.press('Space')
  await expect(page.getByRole('button', { name: 'Tocar', exact: true })).toBeVisible()

  await page.locator(linhas, { hasText: 'FAAAH' }).click()
  await expect(page.locator('.linha.atual')).toContainText('FAAAH')
  await expect(page.locator('.fios .atual')).toHaveCount(1)
  // Espaço em cima de um nome pausa, sem voltar ao começo do som.
  await page.keyboard.press('Space')
  await expect(page.getByRole('button', { name: 'Tocar', exact: true })).toBeVisible()
  expect(await posicao(page)).toBeGreaterThanOrEqual(11.5)

  const copiar = page.getByRole('button', { name: 'Copiar nome: FAAAH' })
  await copiar.click()
  await expect(copiar).toHaveText('Copiado')
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('FAAAH')

  const salvar = page.getByRole('button', { name: 'Salvar FAAAH' })
  await salvar.click()
  await expect(salvar).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('button', { name: /^Meus sons/ })).toHaveText('Meus sons 1')
})

test('"Talvez" se confirma ou se troca por um parecido', async ({ page }) => {
  await abrirExemplo(page)
  await page.getByRole('button', { name: 'Não é Fast swoosh, ver parecidos' }).click()
  await expect(page.locator('.cands li')).toHaveCount(4)
  await expect(page.locator('.cands')).not.toContainText('Fast swoosh')
  await page.getByRole('button', { name: 'Voltar aos sons' }).click()
  await page.getByRole('button', { name: 'É este: Fast swoosh' }).click()
  await expect(page.getByRole('button', { name: 'Copiar nome: Fast swoosh' })).toBeVisible()
  await expect(page.locator(linhas, { hasText: 'Fast swoosh' })).toBeFocused()
})

test('marcar um trecho, ouvir só ele, comparar e escolher', async ({ page }) => {
  await abrirExemplo(page)
  await arrastar(page, 13.4, 14.4, DURACAO, false)
  await expect(page.locator(linhas), 'os nomes ficam enquanto arrasta').toHaveCount(10)
  await page.mouse.up()
  await expect(page.getByRole('heading', { name: 'Que som é este?' })).toBeFocused()
  await expect(page.locator('.cands li')).toHaveCount(5)
  await conferirLarguras(page)
  await page.setViewportSize({ width: 1280, height: 800 })

  await page.getByRole('button', { name: 'Ouvir o trecho' }).click()
  await expect(page.getByRole('button', { name: 'Pausar' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Tocar', exact: true })).toBeVisible()
  expect(Math.abs((await page.locator('.agora').innerText().then(segundos)) - 14.4)).toBeLessThan(
    0.15,
  )

  const fim = page.getByRole('slider', { name: 'Fim do trecho' })
  const antes = Number(await fim.getAttribute('aria-valuenow'))
  await fim.press('ArrowDown')
  await expect(fim).toHaveAttribute('aria-valuenow', String(+(antes + 0.1).toFixed(1)))
  await expect(fim).toBeFocused()

  await page.getByRole('button', { name: 'É este: sonic ring' }).click()
  await expect(page.locator(linhas)).toHaveCount(11)
  await expect(page.locator('.linha.atual')).toContainText('sonic ring')
})
const segundos = (t: string) => Number(t.split(':')[1]!.replace(',', '.'))

test('pedir para incluir copia um texto, e a marca pode ser apagada e desfeita', async ({
  page,
}) => {
  await abrirExemplo(page)
  await page.keyboard.press('m')
  await page.getByRole('button', { name: 'Pedir para incluir' }).click()
  await expect(page.getByRole('textbox', { name: 'Como é este som?' })).toBeFocused()
  await page.getByRole('button', { name: 'Copiar pedido' }).click()
  await expect(page.getByText('Escreva como é o som')).toBeVisible()
  await conferirLarguras(page)
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.getByRole('textbox').fill('um sininho')
  await page.getByRole('button', { name: 'Copiar pedido' }).click()
  await expect(page.getByText('Sem nome, pedido copiado')).toBeVisible()
  const pedido = await page.evaluate(() => navigator.clipboard.readText())
  expect(pedido).toContain('pato-no-palco.mp4')
  expect(pedido).toContain('um sininho')

  await page.getByRole('button', { name: 'Apagar marca' }).click()
  await expect(page.locator(linhas)).toHaveCount(10)
  await page.getByRole('button', { name: 'Desfazer' }).click()
  await expect(page.locator(linhas)).toHaveCount(11)

  await page.getByRole('button', { name: 'Apagar marca' }).press('Enter')
  await expect(page.locator(linhas)).toHaveCount(10)
  await expect(page.getByRole('button', { name: 'Desfazer' })).toBeFocused()
})

test('escolher, confirmar e trocar um nome podem ser desfeitos', async ({ page }) => {
  await abrirExemplo(page)
  const nomes = page.locator(linhas)
  const antes = await nomes.allTextContents()
  const desfazer = page.getByRole('button', { name: 'Desfazer' })

  await arrastar(page, 13.4, 14.4, DURACAO)
  await page.getByRole('button', { name: 'É este: sonic ring' }).click()
  await expect(nomes).toHaveCount(11)
  await desfazer.click()
  await expect(nomes).toHaveText(antes)
  await expect(page.locator('.vai:focus, [data-marcar]:focus')).toHaveCount(1)

  await page.getByRole('button', { name: 'É este: Fast swoosh' }).click()
  await desfazer.click()
  await expect(nomes).toHaveText(antes)
  await expect(nomes.filter({ hasText: 'Fast swoosh' })).toBeFocused()

  await page.getByRole('button', { name: 'Não é FAAAH, ver parecidos' }).click()
  await page.getByRole('button', { name: 'É este: Original fah' }).click()
  await expect(nomes.filter({ hasText: 'Original fah' })).toHaveCount(1)
  await desfazer.click()
  await expect(nomes).toHaveText(antes)
  await expect(nomes.filter({ hasText: 'FAAAH' })).toBeFocused()

  // Pedir para incluir também tira o nome que estava.
  await page.getByRole('button', { name: 'Não é FAAAH, ver parecidos' }).click()
  await page.getByRole('button', { name: 'Pedir para incluir' }).click()
  await page.getByRole('textbox').fill('um grito')
  await page.getByRole('button', { name: 'Copiar pedido' }).click()
  await expect(page.getByText('Sem nome, pedido copiado')).toBeVisible()
  await desfazer.click()
  await expect(nomes).toHaveText(antes)
})

test('o painel de um som da lista deixa tirar, com desfazer, e fechar não muda nada', async ({
  page,
}) => {
  await abrirExemplo(page)
  const nomes = page.locator(linhas)
  const antes = await nomes.allTextContents()
  const tirar = page.getByRole('button', { name: 'Tirar da lista' })

  await page.keyboard.press('m')
  await expect(page.locator('.painel')).toBeVisible()
  await expect(tirar).toHaveCount(0)
  await page.keyboard.press('Escape')

  await page.getByRole('button', { name: 'Salvar FAAAH' }).click()
  await page.getByRole('button', { name: 'Não é FAAAH, ver parecidos' }).click()
  await page.getByRole('button', { name: 'Voltar aos sons' }).click()
  await expect(nomes).toHaveText(antes)

  await page.getByRole('button', { name: 'Não é FAAAH, ver parecidos' }).press('Enter')
  await conferirLarguras(page)
  await page.setViewportSize({ width: 1280, height: 800 })
  await tirar.press('Enter')
  await expect(nomes).toHaveCount(9)
  await expect(page.getByRole('button', { name: /^Meus sons/ })).toHaveText('Meus sons 1')
  const desfazer = page.getByRole('button', { name: 'Desfazer' })
  await expect(desfazer).toBeFocused()
  await desfazer.press('Enter')
  await expect(nomes).toHaveText(antes)
  await expect(nomes.filter({ hasText: 'FAAAH' })).toBeFocused()

  // No teclado, confirmar, escolher e pedir para incluir levam ao "Desfazer".
  await page.getByRole('button', { name: 'É este: Fast swoosh' }).press('Enter')
  await expect(desfazer).toBeFocused()
  // O contorno de foco fica dentro da faixa: fora dela, some no fundo escuro.
  const sobra = await desfazer.evaluate((botao) => {
    const { outlineOffset, outlineWidth } = getComputedStyle(botao)
    const fora = parseFloat(outlineOffset) + parseFloat(outlineWidth)
    const b = botao.getBoundingClientRect()
    const faixa = botao.closest('.aviso')!.getBoundingClientRect()
    return Math.max(faixa.top - (b.top - fora), b.bottom + fora - faixa.bottom)
  })
  expect(sobra).toBeLessThanOrEqual(0)

  await page.getByRole('button', { name: 'Não é FAAAH, ver parecidos' }).press('Enter')
  await page.getByRole('button', { name: 'É este: Original fah' }).press('Enter')
  await expect(page.getByText('Marcado como Original fah').first()).toBeVisible()
  await expect(desfazer).toBeFocused()

  await page.getByRole('button', { name: 'Não é Original fah, ver parecidos' }).press('Enter')
  await page.getByRole('button', { name: 'Pedir para incluir' }).press('Enter')
  await page.getByRole('textbox').fill('um grito')
  await page.getByRole('button', { name: 'Copiar pedido' }).press('Enter')
  await expect(page.locator('.aviso')).toContainText('Pedido copiado')
  await expect(desfazer).toBeFocused()
})

test('as ações cabem na linha, com nome comprido, do celular ao computador', async ({
  page,
}) => {
  await abrirExemplo(page)
  await page.locator('.nome', { hasText: 'Crowd Cheer' }).evaluate((el) => {
    el.textContent = 'Umsomdenomeenormesemnenhumespaco ' + 'muito comprido '.repeat(4)
  })
  for (const width of [360, 390, 701, 768, 1021, 1280]) {
    await mudarTamanho(page, { width, height: 844 })
    const problemas = await page.evaluate(() => {
      const ruins = [...document.querySelectorAll('.linha')].flatMap((linha) => {
        const nome = linha.querySelector('.vai')!.getBoundingClientRect()
        const botoes = [...linha.querySelectorAll('.acoes > .bt')].map((b) =>
          b.getBoundingClientRect(),
        )
        const fora = botoes.some((b) => b.right > innerWidth)
        const emDuas = new Set(botoes.map((b) => Math.round(b.top))).size > 1
        return fora || emDuas || nome.width < 150 ? [linha.textContent] : []
      })
      if (document.documentElement.scrollWidth > innerWidth) ruins.push('rola de lado')
      return ruins
    })
    expect(problemas, `${width} px`).toEqual([])
  }

  // No celular, todo alvo da linha e o do aviso têm 44 px.
  await page.getByRole('button', { name: 'É este: Fast swoosh' }).click()
  for (const width of [360, 390]) {
    await mudarTamanho(page, { width, height: 844 })
    const pequenos = await page.evaluate(() =>
      [...document.querySelectorAll('.linha .acoes > .bt, .aviso button')]
        .map((b) => b.getBoundingClientRect())
        .filter((r) => r.width < 44 || r.height < 44)
        .map((r) => `${r.width}x${r.height}`),
    )
    expect(pequenos, `${width} px`).toEqual([])
    await expect(page.getByRole('region', { name: 'Aviso' })).toBeVisible()
  }
})

test('se o navegador não deixar copiar, a tela diz e mostra o texto', async ({ page }) => {
  await page.addInitScript(() => {
    navigator.clipboard.writeText = () => Promise.reject(new Error('não'))
    document.execCommand = () => false
  })
  await abrirExemplo(page)
  const copiar = page.getByRole('button', { name: 'Copiar nome: FAAAH' })
  await copiar.click()
  await expect(page.locator('.aviso')).toContainText('Não deu para copiar')
  await expect(copiar).toHaveText('Copiar nome')
  await page.keyboard.press('m')
  await page.getByRole('button', { name: 'Pedir para incluir' }).click()
  await page.getByRole('textbox').fill('um sininho')
  await page.getByRole('button', { name: 'Copiar pedido' }).click()
  await expect(page.getByRole('textbox', { name: 'Texto do pedido' })).toHaveValue(/um sininho/)
})

test('teclado: Esc, setas entre nomes, agulha e foco visível em tudo', async ({ page }) => {
  await abrirExemplo(page)
  await page.keyboard.press('m')
  await expect(page.locator('.painel')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('.painel')).toHaveCount(0)

  await page.locator(linhas).first().focus()
  await page.keyboard.press('ArrowDown')
  await expect(page.locator(linhas).nth(1)).toBeFocused()

  const agulha = page.getByRole('slider', { name: 'Posição no vídeo' })
  const antes = await posicao(page)
  await agulha.press('ArrowDown')
  expect(await posicao(page)).toBeCloseTo(antes + 1, 1)
  await agulha.press('End')
  expect(await posicao(page)).toBe(DURACAO)

  await page.reload()
  await abrirExemplo(page)
  const semFoco: string[] = []
  let paradas = 0
  for (let i = 0; i < 60; i++) {
    await page.keyboard.press('Tab')
    const parada = await page.evaluate(() => {
      const el = document.activeElement!
      if (!el.closest('#app')) return null
      const { outlineStyle, outlineWidth } = getComputedStyle(el)
      const visivel = outlineStyle !== 'none' && parseFloat(outlineWidth) >= 2
      return { visivel, nome: el.ariaLabel ?? el.textContent }
    })
    if (!parada) continue
    paradas++
    if (!parada.visivel) semFoco.push(parada.nome)
  }
  expect(semFoco).toEqual([])
  expect(paradas).toBeGreaterThan(40)
})

test('com a aba escondida, pausa', async ({ page }) => {
  await abrirExemplo(page)
  await page.keyboard.press('Space')
  await expect(page.getByRole('button', { name: 'Pausar' })).toBeVisible()
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await expect(page.getByRole('button', { name: 'Tocar', exact: true })).toBeVisible()
})

test('com movimento reduzido nada desliza', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await abrirExemplo(page)
  const duracoes = await page.evaluate(() =>
    [...document.querySelectorAll('*')].map((el) => getComputedStyle(el).transitionDuration),
  )
  expect(new Set(duracoes)).toEqual(new Set(['0s']))
})

test('no toque, um toque na onda leva o vídeo e não marca trecho', async ({ browser }) => {
  const contexto = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  })
  const page = await contexto.newPage()
  await abrirExemplo(page)
  const r = (await page.locator('.margem').boundingBox())!
  await page.touchscreen.tap(r.x + 20, r.y + r.height * 0.3)
  expect(await posicao(page)).toBeCloseTo(DURACAO * 0.3, 0)
  await expect(page.locator('.painel')).toHaveCount(0)

  // O painel abre longe do topo, ao lado do trecho: a página precisa ir até ele.
  await page.getByRole('slider', { name: 'Posição no vídeo' }).press('End')
  await page.evaluate(() => scrollTo(0, 0))
  await page.getByRole('button', { name: 'Marcar trecho' }).tap()
  await expect(page.locator('.painel h2')).toBeInViewport()
  await expect(page.getByRole('button', { name: 'Ouvir o trecho' })).toBeInViewport()
  await contexto.close()
})
