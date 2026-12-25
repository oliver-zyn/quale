import { AxeBuilder } from '@axe-core/playwright'
import type { Locator, Page } from '@playwright/test'
import { expect } from '@playwright/test'

export const video = (nome: string) => `testes/videos/${nome}`

export async function abrirVideo(page: Page, arquivo: Parameters<Page['setInputFiles']>[1]) {
  await page.locator('#arquivo').setInputFiles(arquivo)
}

/** Abre o exemplo e espera a busca terminar. */
export async function abrirExemplo(page: Page) {
  await page.goto('/')
  await page.getByRole('button', { name: 'Ver com um exemplo' }).click()
  await expect(page.getByRole('button', { name: 'Tocar', exact: true })).toBeVisible({
    timeout: 12_000,
  })
}

export const posicao = (page: Page) =>
  page
    .getByRole('slider', { name: 'Posição no vídeo', includeHidden: true })
    .getAttribute('aria-valuenow')
    .then(Number)

/** Arrasta na onda de um instante a outro. */
export async function arrastar(page: Page, de: number, ate: number, duracao: number, solta = true) {
  await page.evaluate(() => scrollTo(0, 0))
  const r = (await page.locator('.margem').boundingBox())!
  const y = (t: number) => r.y + (r.height * t) / duracao
  await page.mouse.move(r.x + 30, y(de))
  await page.mouse.down()
  await page.mouse.move(r.x + 30, y((de + ate) / 2))
  await page.mouse.move(r.x + 30, y(ate))
  if (solta) await page.mouse.up()
}

/** O tamanho de cada barra da onda na tela, de 0 a 1, lido dos pixels. */
export const lerOnda = (onda: Locator) =>
  onda.evaluate((el) => {
    const canvas = el as HTMLCanvasElement
    const { width, height } = canvas
    const { data } = canvas.getContext('2d')!.getImageData(0, 0, width, height)
    const passo = (4 * height) / canvas.clientHeight
    return Array.from({ length: Math.floor(height / passo) }, (_, i) => {
      let x = 0
      const linha = Math.floor(i * passo) * width
      while (x < width && data[(linha + x) * 4 + 3]! > 60) x++
      return x / width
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
    if (el.closest(':disabled')) continue
    const texto = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim())
    const campo = el.matches('textarea, input:not([type=file])')
    if (!texto && !campo && !el.matches('svg.ic')) continue
    const estilo = getComputedStyle(el)
    const a = brilho(cor(campo ? estilo.borderBottomColor : estilo.color))
    const b = brilho(fundo(el))
    const razao = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
    if (razao < (texto ? 4.5 : 3)) ruins.push(`${el.textContent || el.tagName} ${razao.toFixed(2)}`)
  }
  return ruins
}

/** O que toda tela precisa cumprir, em qualquer largura. */
export async function conferirTela(page: Page) {
  const sobra = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  expect(sobra, 'estouro de largura').toBeLessThanOrEqual(0)

  const celular = page.viewportSize()!.width <= 700
  const pequenos = await page.evaluate(
    (minimo) =>
      [...document.querySelectorAll('button, a:not(.marca), label.bt')]
        .filter((el) => el.checkVisibility({ visibilityProperty: true }))
        .map((el) => ({ nome: el.textContent || el.ariaLabel, r: el.getBoundingClientRect() }))
        .filter(({ r }) => r.height < minimo || r.width < 24)
        .map(({ nome, r }) => `${nome} ${r.width}x${r.height}`),
    celular ? 40 : 24,
  )
  expect(pequenos, 'alvo de clique pequeno').toEqual([])

  const cobertos = await page.evaluate(() =>
    [...document.querySelectorAll('.linha, .cands li, .grupo li')]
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
  { width: 390, height: 844 },
]
/** Muda a janela e espera as linhas pararem no lugar novo. */
export async function mudarTamanho(page: Page, tamanho: { width: number; height: number }) {
  await page.setViewportSize(tamanho)
  await page.evaluate(async () => {
    const lugares = () =>
      [...document.querySelectorAll('.linha')]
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

/** Confere a tela de agora nas três larguras. */
export async function conferirLarguras(page: Page) {
  for (const tamanho of LARGURAS) {
    await mudarTamanho(page, tamanho)
    await conferirTela(page)
  }
}
