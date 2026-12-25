import { expect, test } from '@playwright/test'
import {
  abrirExemplo,
  arrastar,
  conferirLarguras,
  conferirTela,
  escolher,
  LARGURAS,
  mudarTamanho,
  posicao,
  SONS,
} from '../../apoio/tela.ts'

const DURACAO = 22.5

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
  await expect(page.locator(SONS)).toHaveCount(0)
  await page.evaluate(() => (window as unknown as { passar(ms: number): void }).passar(2500))
  await expect(page.locator(SONS).first()).toBeVisible()
  await expect(page.getByRole('progressbar')).toBeVisible()
  await conferirLarguras(page)
  await page.getByRole('button', { name: 'Cancelar' }).click()
  await expect(page.getByRole('heading', { name: 'Qual é o nome daquele som?' })).toBeVisible()
})

test('tocar, ir até um som, copiar o nome e salvar', async ({ page }) => {
  await abrirExemplo(page)
  await expect(page.locator(SONS)).toHaveCount(10)
  await expect(page.getByRole('button', { name: 'Tocar', exact: true })).toBeFocused()
  await conferirLarguras(page)
  await page.setViewportSize({ width: 1280, height: 800 })

  await page.keyboard.press('Space')
  await expect.poll(() => posicao(page)).toBeGreaterThan(0.2)
  await page.keyboard.press('Space')
  await expect(page.getByRole('button', { name: 'Tocar', exact: true })).toBeVisible()

  await page.locator(SONS, { hasText: 'FAAAH' }).click()
  await expect(page.locator('.bloco.atual')).toHaveText('FAAAH 0:11,5')
  await expect(page.locator('.painel-do-som .nome')).toHaveText('FAAAH')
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

test('abre com o primeiro som escolhido, cada um na cor do tom', async ({ page }) => {
  await abrirExemplo(page)
  const atual = page.locator('.bloco.atual')
  await expect(atual).toHaveText('Metal pipe clang 0:02,0')
  const painel = page.locator('.painel-do-som')
  await expect(painel).toContainText('Metal pipe clang')
  // Do agudo ao grave, com o "Talvez" também na cor dele.
  for (const [nome, tom] of [
    ['Metal pipe clang', 4],
    ['Crowd Cheer', 3],
    ['FAAAH', 2],
    ['Drum Roll', 1],
    ['Vine Boom', 0],
    ['Fast swoosh', 0],
  ] as const)
    await expect(page.locator('.bloco', { hasText: nome })).toHaveClass(new RegExp(`tom-${tom}`))
  const cores = await page
    .locator('.bloco button')
    .evaluateAll((l) => l.map((b) => getComputedStyle(b).borderTopColor))
  expect(new Set(cores).size, 'cinco cores').toBe(5)
  await expect(page.locator('.escala')).toHaveText('GraveAgudo')

  // A onda tem a cor do som onde ele toca, e a neutra onde não há nenhum.
  const naOnda = (t: number) =>
    page.locator('.onda').evaluate((el, parte) => {
      const canvas = el as HTMLCanvasElement
      const barra = Math.floor((canvas.clientWidth * parte) / 5)
      const x = Math.floor(((barra * 5 + 1.5) * canvas.width) / canvas.clientWidth)
      const [r, g, b] = canvas.getContext('2d')!.getImageData(x, canvas.height / 2, 1, 1).data
      return `rgb(${r}, ${g}, ${b})`
    }, t / DURACAO)
  const corDo = (nome: string) =>
    page
      .locator('.bloco button', { hasText: nome })
      .evaluate((b) => getComputedStyle(b).borderTopColor)
  expect(await naOnda(2.3)).toBe(await corDo('Metal pipe clang'))
  expect(await naOnda(11.9)).toBe(await corDo('FAAAH'))
  expect(cores).not.toContain(await naOnda(1))

  // No computador tudo cabe na janela: quem rola é a mesa.
  for (const [width, height] of [[1920, 1080], [1920, 800], [1366, 657], [1024, 768], [1280, 800], [1280, 745]]) {
    await mudarTamanho(page, { width: width!, height: height! })
    const sobra = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)
    expect(sobra, `${width} x ${height}`).toBeLessThanOrEqual(0)
    // Um vídeo mais estreito, como a gravação da tela de um celular.
    const emPe = await page.locator('.folha').evaluate((folha: HTMLElement) => {
      const antes = folha.style.getPropertyValue('--proporcao')
      folha.style.setProperty('--proporcao', '0.45')
      const sobra = document.documentElement.scrollHeight - innerHeight
      folha.style.setProperty('--proporcao', antes)
      return sobra
    })
    expect(emPe, `em pé, ${width} x ${height}`).toBeLessThanOrEqual(0)
  }

  // As ações ficam em cima da mesa; no celular, presas embaixo.
  const lugar = async () => (await painel.boundingBox())!
  const mesa = (await page.locator('.mesa').boundingBox())!
  const emCima = await lugar()
  expect(emCima.y + emCima.height).toBeLessThan(mesa.y)
  await mudarTamanho(page, { width: 390, height: 844 })
  const embaixo = await lugar()
  expect(embaixo.y + embaixo.height).toBeCloseTo(844, 0)
})

test('apertar um som toca só o pedaço dele; tocar o vídeo passa a vez de som em som', async ({
  page,
}) => {
  await abrirExemplo(page)
  const atual = page.locator('.bloco.atual')
  const parado = page.getByRole('button', { name: 'Tocar', exact: true })
  await escolher(page, 'bonk meme')
  await expect(page.getByRole('button', { name: 'Pausar' })).toBeVisible()
  await expect(parado).toBeVisible()
  // O "Cartoon boing" já começou, mas quem a pessoa escolheu continua sendo este.
  expect(await posicao(page)).toBeCloseTo(10.2, 0)
  await expect(atual).toContainText('bonk meme')

  await parado.click()
  await expect(atual).toContainText('Cartoon boing sfx')
  await expect(atual).toContainText('FAAAH')
  await expect(page.locator('.painel-do-som')).toContainText('FAAAH')
})

test('"Talvez" se confirma ou se troca por um parecido', async ({ page }) => {
  await abrirExemplo(page)
  await escolher(page, 'Fast swoosh')
  await page.getByRole('button', { name: 'Não é Fast swoosh, ver parecidos' }).click()
  await expect(page.locator('.cands li')).toHaveCount(4)
  await expect(page.locator('.cands')).not.toContainText('Fast swoosh')
  await page.getByRole('button', { name: 'Voltar aos sons' }).click()
  await page.getByRole('button', { name: 'É este: Fast swoosh' }).click()
  await expect(page.getByRole('button', { name: 'Copiar nome: Fast swoosh' })).toBeVisible()
  await expect(page.locator(SONS, { hasText: 'Fast swoosh' })).toBeFocused()
})

test('marcar um trecho, ouvir só ele, comparar e escolher', async ({ page }) => {
  await abrirExemplo(page)
  await arrastar(page, 13.4, 14.4, DURACAO, false)
  await expect(page.locator(SONS), 'os nomes ficam enquanto arrasta').toHaveCount(10)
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
  await fim.press('ArrowRight')
  await expect(fim).toHaveAttribute('aria-valuenow', String(+(antes + 0.1).toFixed(1)))
  await expect(fim).toBeFocused()

  await page.getByRole('button', { name: 'É este: sonic ring' }).click()
  await expect(page.locator(SONS)).toHaveCount(11)
  await expect(page.locator('.bloco.atual')).toContainText('sonic ring')
})
const segundos = (t: string) => Number(t.split(':')[1]!.replace(',', '.'))

test('arrastar outro trecho com um aberto não tira a onda do lugar', async ({ page }) => {
  await abrirExemplo(page)
  await escolher(page, 'FAAAH')
  await page.getByRole('button', { name: 'Não é FAAAH, ver parecidos' }).click()
  await expect(page.getByRole('button', { name: 'Tirar da lista' })).toBeVisible()
  const lugar = () => page.locator('.trilha').boundingBox()
  const antes = (await lugar())!
  await page.mouse.move(antes.x + 80, antes.y + 20)
  await page.mouse.down()
  await page.mouse.move(antes.x + 160, antes.y + 20)
  await expect(page.locator('.painel')).toBeVisible()
  expect(await lugar()).toEqual(antes)
  await page.mouse.up()
  expect(await lugar()).toEqual(antes)
  // O trecho novo não é mais do FAAAH.
  await expect(page.getByRole('heading', { name: /./ }).nth(1)).toBeFocused()
  await expect(page.getByRole('button', { name: 'Tirar da lista' })).toHaveCount(0)
})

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
  await expect(page.locator(SONS, { hasText: 'Sem nome, pedido copiado' })).toBeVisible()
  const pedido = await page.evaluate(() => navigator.clipboard.readText())
  expect(pedido).toContain('pato-no-palco.mp4')
  expect(pedido).toContain('um sininho')

  await page.getByRole('button', { name: 'Apagar marca' }).click()
  await expect(page.locator(SONS)).toHaveCount(10)
  await page.getByRole('button', { name: 'Desfazer' }).click()
  await expect(page.locator(SONS)).toHaveCount(11)

  await page.getByRole('button', { name: 'Apagar marca' }).press('Enter')
  await expect(page.locator(SONS)).toHaveCount(10)
  await expect(page.getByRole('button', { name: 'Desfazer' })).toBeFocused()
})

test('escolher, confirmar e trocar um nome podem ser desfeitos', async ({ page }) => {
  await abrirExemplo(page)
  const nomes = page.locator(SONS)
  const antes = await nomes.allTextContents()
  const desfazer = page.getByRole('button', { name: 'Desfazer' })

  await arrastar(page, 13.4, 14.4, DURACAO)
  await page.getByRole('button', { name: 'É este: sonic ring' }).click()
  await expect(nomes).toHaveCount(11)
  await desfazer.click()
  await expect(nomes).toHaveText(antes)
  await expect(page.locator(`${SONS}:focus, [data-marcar]:focus`)).toHaveCount(1)

  await escolher(page, 'Fast swoosh')
  await page.getByRole('button', { name: 'É este: Fast swoosh' }).click()
  await desfazer.click()
  await expect(nomes).toHaveText(antes)
  await expect(nomes.filter({ hasText: 'Fast swoosh' })).toBeFocused()

  await escolher(page, 'FAAAH')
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
  await expect(page.locator(SONS, { hasText: 'Sem nome, pedido copiado' })).toBeVisible()
  await desfazer.click()
  await expect(nomes).toHaveText(antes)
})

test('o painel de um som da lista deixa tirar, com desfazer, e fechar não muda nada', async ({
  page,
}) => {
  await abrirExemplo(page)
  const nomes = page.locator(SONS)
  const antes = await nomes.allTextContents()
  const tirar = page.getByRole('button', { name: 'Tirar da lista' })

  await page.keyboard.press('m')
  await expect(page.locator('.painel')).toBeVisible()
  await expect(tirar).toHaveCount(0)
  await page.keyboard.press('Escape')

  await escolher(page, 'FAAAH')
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
  await escolher(page, 'Fast swoosh')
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

  await escolher(page, 'FAAAH')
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

test('nome comprido cabe no botão e no painel, em toda largura', async ({ page }) => {
  const nome = 'Umsomdenomeenormesemnenhumespaco com um nome bem comprido'
  await abrirExemplo(page)
  await escolher(page, 'FAAAH')
  await page.evaluate((nome) => {
    for (const el of document.querySelectorAll('.bloco.atual .nome, .painel-do-som .nome'))
      el.textContent = nome
  }, nome)
  // A última é o computador de 1280 com o zoom em 200%.
  for (const tamanho of [...LARGURAS, { width: 640, height: 400 }]) {
    await mudarTamanho(page, tamanho)
    const problemas = await page.evaluate(() => {
      const ruins: string[] = []
      if (document.documentElement.scrollWidth > innerWidth) ruins.push('rola de lado')
      for (const [de, dentro] of [
        ['.bloco.atual .nome', '.bloco.atual button'],
        ['.painel-do-som .nome', '.painel-do-som'],
      ] as const) {
        const n = document.querySelector(de)!
        const a = n.getBoundingClientRect()
        const b = document.querySelector(dentro)!.getBoundingClientRect()
        const sai = a.left < b.left || a.right > b.right || a.top < b.top || a.bottom > b.bottom
        if (sai || n.scrollWidth > n.clientWidth + 1) ruins.push(`${de} cortado`)
      }
      const topos = [...document.querySelectorAll('.painel-do-som .bt')].map((b) =>
        Math.round(b.getBoundingClientRect().top),
      )
      if (new Set(topos).size > 1) ruins.push('ações em duas linhas')
      return ruins
    })
    expect(problemas, `${tamanho.width} px`).toEqual([])
    await conferirTela(page)
  }
})

test('se o navegador não deixar copiar, a tela diz e mostra o texto', async ({ page }) => {
  await page.addInitScript(() => {
    navigator.clipboard.writeText = () => Promise.reject(new Error('não'))
    document.execCommand = () => false
  })
  await abrirExemplo(page)
  await escolher(page, 'FAAAH')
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

  await page.locator(SONS).first().focus()
  await page.keyboard.press('ArrowDown')
  await expect(page.locator(SONS).nth(1)).toBeFocused()

  const agulha = page.getByRole('slider', { name: 'Posição no vídeo' })
  const antes = await posicao(page)
  await agulha.press('ArrowRight')
  expect(await posicao(page)).toBeCloseTo(antes + 1, 1)
  await agulha.press('End')
  expect(await posicao(page)).toBe(DURACAO)

  await page.reload()
  await abrirExemplo(page)
  const semFoco: string[] = []
  const paradas = new Set<string>()
  for (let i = 0; i < 30; i++) {
    await page.keyboard.press('Tab')
    const parada = await page.evaluate(() => {
      const el = document.activeElement!
      if (!el.closest('#app')) return null
      const { outlineStyle, outlineWidth } = getComputedStyle(el)
      const visivel = outlineStyle !== 'none' && parseFloat(outlineWidth) >= 2
      return { visivel, nome: el.ariaLabel ?? el.textContent! }
    })
    if (!parada) continue
    paradas.add(parada.nome)
    if (!parada.visivel) semFoco.push(parada.nome)
  }
  expect(semFoco).toEqual([])
  // Topo, vídeo, painel do som escolhido, onda e os dez sons.
  expect(paradas.size).toBe(3 + 3 + 4 + 1 + 10)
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
  const r = (await page.locator('.trilha').boundingBox())!
  const [x, y] = [(parte: number) => r.x + r.width * parte, r.y + 20]
  await page.touchscreen.tap(x(0.3), y)
  expect(await posicao(page)).toBeCloseTo(DURACAO * 0.3, 0)
  await expect(page.locator('.painel')).toHaveCount(0)

  // Arrastar de lado também anda no vídeo.
  const toque = await contexto.newCDPSession(page)
  const dedo = (type: 'touchStart' | 'touchMove' | 'touchEnd', parte?: number) =>
    toque.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: parte === undefined ? [] : [{ x: x(parte), y }],
    })
  await dedo('touchStart', 0.5)
  for (const parte of [0.55, 0.6, 0.7, 0.8]) await dedo('touchMove', parte)
  await dedo('touchEnd')
  expect(await posicao(page)).toBeCloseTo(DURACAO * 0.8, 0)
  await expect(page.locator('.painel')).toHaveCount(0)

  // O painel abre no lugar da mesa, mesmo com a página rolada até o fim dela.
  await page.evaluate(() => scrollTo(0, 1e5))
  await page.getByRole('button', { name: 'Marcar trecho' }).tap()
  await expect(page.locator('.painel h2')).toBeInViewport()
  await expect(page.getByRole('button', { name: 'Ouvir o trecho' })).toBeInViewport()
  await contexto.close()
})
