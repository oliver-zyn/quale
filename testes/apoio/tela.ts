import { readFileSync } from 'node:fs'
import { AxeBuilder } from '@axe-core/playwright'
import type { Locator, Page } from '@playwright/test'
import { expect } from '@playwright/test'
import { DEZ_SONS, paraOTrabalhador } from './casos.ts'

/** Os botões dos sons do vídeo. */
export const SONS = '[data-som]'

export const video = (nome: string) => `testes/videos/${nome}`

export async function abrirVideo(page: Page, arquivo: Parameters<Page['setInputFiles']>[1]) {
  await page.locator('#arquivo').setInputFiles(arquivo)
}

/**
 * Faz a busca responder o que está no caso. O site é o mesmo que vai ao ar: só o arquivo do Web Worker
 * é trocado, na rede. Com `param`, a busca para depois de tantos sons.
 */
export const trocarBusca = (page: Page, caso = DEZ_SONS, param = 0) =>
  page.route(/\/trabalhador(-[\w-]+\.js|\.ts\?)/, (rota) =>
    rota.fulfill({
      contentType: 'text/javascript',
      body: [
        `const CASO = ${JSON.stringify(paraOTrabalhador(caso, param))}`,
        readFileSync('testes/apoio/trabalhador-falso.js', 'utf8'),
      ].join('\n'),
    }),
  )

/** Um navegador que não decodifica o áudio aos poucos: o Web Worker do site é o mesmo, sem isso. */
export const semLerAosPoucos = (page: Page) =>
  page.route(/\/leitor(-[\w-]+\.js|\.ts\?)/, async (rota) => {
    const resposta = await rota.fetch()
    await rota.fulfill({
      response: resposta,
      body: `delete self.AudioDecoder;${await resposta.text()}`,
    })
  })

/** O Web Worker que lê o áudio, se estiver aberto. */
export const leitor = (page: Page) => page.workers().find((w) => /\/leitor[-.]/.test(w.url()))

/** Abre um vídeo de sons conhecidos e espera a busca terminar. */
export async function abrirConhecido(page: Page, caso = DEZ_SONS) {
  await trocarBusca(page, caso)
  await page.goto('/')
  await abrirVideo(page, video(caso.video))
  // Ler o áudio de um vídeo longo leva alguns segundos, e mais com vários testes ao mesmo tempo.
  await expect(page.getByRole('button', { name: 'Tocar', exact: true })).toBeVisible({
    timeout: 50_000,
  })
}

/** Aperta o som, que passa a ser o da lupa. */
export const escolher = (page: Page, nome: string) =>
  page.locator(SONS, { hasText: nome }).first().click()

/** Todos os sons do vídeo, um a um, como a lupa os mostra: o nome e a hora com décimos. */
export async function lerSons(page: Page) {
  const total = await page
    .locator(SONS)
    .evaluateAll((l) => l.reduce((n, b) => n + Number((b as HTMLElement).dataset.vezes), 0))
  await page.locator(SONS).first().click()
  // Tudo numa ida só ao navegador: são dezenas de sons.
  return page.evaluate(async (total) => {
    const texto = (seletor: string) => document.querySelector<HTMLElement>(seletor)!.innerText
    const lidos: { nome: string; hora: string }[] = []
    while (lidos.length < total) {
      if (lidos.length) document.querySelector<HTMLElement>('[title="Próximo som"]')!.click()
      await new Promise(requestAnimationFrame)
      lidos.push({ nome: texto('.dizeres > .nome'), hora: texto('.linha-de-cima .instante') })
    }
    return lidos
  }, total)
}

export const posicao = (page: Page) =>
  page
    .getByRole('slider', { name: 'Posição no vídeo', includeHidden: true })
    .getAttribute('aria-valuenow')
    .then(Number)

/** Arrasta na onda do vídeo inteiro, de um instante a outro. */
export async function arrastar(page: Page, de: number, ate: number, duracao: number, solta = true) {
  const r = (await page.locator('.trilha.faixa').boundingBox())!
  const x = (t: number) => r.x + (r.width * t) / duracao
  await page.mouse.move(x(de), r.y + 20)
  await page.mouse.down()
  await page.mouse.move(x((de + ate) / 2), r.y + 20)
  await page.mouse.move(x(ate), r.y + 20)
  if (solta) await page.mouse.up()
}

/** O tamanho de cada barra da onda na tela, de 0 a 1, lido dos pixels. */
export const lerOnda = (onda: Locator) =>
  onda.evaluate((el) => {
    const canvas = el as HTMLCanvasElement
    const { width, height } = canvas
    const { data } = canvas.getContext('2d')!.getImageData(0, 0, width, height)
    const densidade = width / canvas.clientWidth
    return Array.from({ length: Math.floor(canvas.clientWidth / 5) }, (_, i) => {
      const x = Math.floor((i * 5 + 1.5) * densidade)
      let cheios = 0
      for (let y = 0; y < height; y++) if (data[(y * width + x) * 4 + 3]! > 60) cheios++
      return cheios / height
    })
  })

/** Contraste medido na tela: cada texto e ícone contra o primeiro fundo opaco atrás dele. */
const semContraste = () => {
  const cor = (c: string) => (c.match(/[\d.]+/g) ?? []).map(Number)
  const brilho = (c: number[]) =>
    c
      .slice(0, 3)
      .map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4))
      .reduce((soma, v, i) => soma + v * [0.2126, 0.7152, 0.0722][i]!, 0)
  const fundo = (el: Element | null) => {
    for (; el; el = el.parentElement) {
      const c = cor(getComputedStyle(el).backgroundColor)
      if (c.length === 3 || c[3] === 1) return c
    }
    return [0, 0, 0]
  }
  const ruins: string[] = []
  for (const el of document.querySelectorAll('#app *')) {
    if (!el.checkVisibility({ visibilityProperty: true }) || el.closest('.so-leitor')) continue
    if (el.closest(':disabled, [aria-disabled=true]')) continue
    const texto = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim())
    const campo = el.matches('textarea, input:not([type=file])')
    if (!texto && !campo && !el.matches('svg.ic')) continue
    const estilo = getComputedStyle(el)
    const a = brilho(cor(campo ? estilo.borderBottomColor : estilo.color))
    const b = brilho(fundo(el))
    const razao = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
    if (razao < (texto ? 4.5 : 3)) ruins.push(`${el.textContent || el.tagName} ${razao.toFixed(2)}`)
  }
  // O contorno de cada botão e do som escolhido contra o que há em volta.
  for (const el of document.querySelectorAll('.bt:not(:disabled), .item.atual button')) {
    const contorno = cor(getComputedStyle(el).borderBottomColor)
    if (contorno[3] === 0 || !el.checkVisibility({ visibilityProperty: true })) continue
    const a = brilho(contorno)
    const b = brilho(fundo(el.parentElement))
    if ((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) < 3)
      ruins.push(`contorno ${el.textContent}`)
  }
  return ruins
}

/** O que toda tela precisa cumprir, em qualquer largura. */
export async function conferirTela(page: Page) {
  const sobra = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  expect(sobra, 'estouro de largura').toBeLessThanOrEqual(0)

  const celular = page.viewportSize()!.width <= 760
  const pequenos = await page.evaluate(
    (minimo) =>
      [...document.querySelectorAll('button, a:not(.marca), label.bt')]
        .filter((el) => el.checkVisibility({ visibilityProperty: true }))
        .map((el) => ({ nome: el.textContent || el.ariaLabel, r: el.getBoundingClientRect() }))
        .filter(({ r }) => r.height < minimo || r.width < 24)
        .map(({ nome, r }) => `${nome} ${r.width}x${r.height}`),
    celular ? 44 : 24,
  )
  expect(pequenos, 'alvo de clique pequeno').toEqual([])

  const cobertos = await page.evaluate(() =>
    [...document.querySelectorAll('.dizeres, .cands li')]
      .filter((li) => {
        const a = li.querySelector('.nome')?.getBoundingClientRect()
        const b = li.querySelector('.acoes')?.getBoundingClientRect()
        return a && b && a.right > b.left + 1 && a.bottom > b.top + 3 && a.top < b.top
      })
      .map((li) => li.textContent),
  )
  expect(cobertos, 'nome por cima dos botões').toEqual([])

  expect(await page.evaluate(semContraste), 'contraste').toEqual([])
  const { violations } = await new AxeBuilder({ page }).analyze()
  expect(
    violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`),
    'axe',
  ).toEqual([])
}

export const LARGURAS = [
  { width: 1920, height: 1080 },
  { width: 1280, height: 800 },
  { width: 768, height: 1024 },
  { width: 390, height: 844 },
  { width: 360, height: 740 },
]
/** Muda a janela e espera a tela parar no lugar novo. */
export async function mudarTamanho(page: Page, tamanho: { width: number; height: number }) {
  await page.setViewportSize(tamanho)
  await page.evaluate(async () => {
    const lugares = () =>
      [...document.querySelectorAll('.item, .lupa, .exemplo')]
        .map((l) => Object.values(l.getBoundingClientRect().toJSON()).join())
        .join(';')
    for (let iguais = 0, antes = ''; iguais < 5;) {
      await new Promise(requestAnimationFrame)
      const agora = lugares()
      iguais = agora === antes ? iguais + 1 : 0
      antes = agora
    }
  })
}

/** Confere a tela de agora em todas as larguras. */
export async function conferirLarguras(page: Page) {
  for (const tamanho of LARGURAS) {
    await mudarTamanho(page, tamanho)
    await conferirTela(page)
  }
}
