import type { Page } from '@playwright/test'
import { expect, test } from '@playwright/test'
import { abrirConhecido, escolher } from '../../apoio/tela.ts'

const regua = (page: Page) => page.getByRole('slider', { name: 'Volume' })
const guardado = (page: Page) => page.evaluate(() => localStorage.getItem('volume'))

/** Põe um medidor na saída de todo som do site: o vídeo e as gravações da abertura. */
const medirSaida = (page: Page) =>
  page.addInitScript(() => {
    const medidores: AnalyserNode[] = []
    const { connect } = AudioNode.prototype
    const ligar = connect as (this: AudioNode, ...args: unknown[]) => AudioNode
    AudioNode.prototype.connect = function (this: AudioNode, ...args: unknown[]) {
      if (args[0] instanceof AudioDestinationNode) {
        const medidor = this.context.createAnalyser()
        medidor.fftSize = 8192
        medidores.push(medidor)
        ligar.call(this, medidor)
      }
      return ligar.apply(this, args)
    } as typeof connect
    let ctx: AudioContext | undefined
    let ligado: HTMLVideoElement | undefined
    Object.assign(window, {
      ouvirOVideo: async () => {
        const video = document.querySelector('video')!
        if (video === ligado) return
        ligado = video
        ctx ??= new AudioContext()
        ctx.createMediaElementSource(video).connect(ctx.destination)
        await ctx.resume()
      },
      // O maior volume (RMS) em meio segundo.
      volumeDaSaida: async () => {
        let maior = 0
        const fim = performance.now() + 500
        while (performance.now() < fim) {
          for (const medidor of medidores) {
            const dados = new Float32Array(medidor.fftSize)
            medidor.getFloatTimeDomainData(dados)
            maior = Math.max(maior, Math.sqrt(dados.reduce((s, v) => s + v * v, 0) / dados.length))
          }
          await new Promise(requestAnimationFrame)
        }
        return maior
      },
    })
  })
const chamar = <T>(page: Page, nome: string) =>
  page.evaluate((n) => (window as unknown as Record<string, () => Promise<T>>)[n]!(), nome)
const saida = (page: Page) => chamar<number>(page, 'volumeDaSaida')

/** Abre o vídeo, que chia igual do começo ao fim, com o medidor nele. */
async function abrirComMedidor(page: Page) {
  await abrirConhecido(page)
  await page.locator('.linha-de-cima').click()
  await chamar(page, 'ouvirOVideo')
}

test('o volume muda o som do vídeo, do som escolhido e do trecho, e fica ao recarregar', async ({
  page,
}) => {
  await medirSaida(page)
  await abrirComMedidor(page)
  const tocar = page.getByRole('button', { name: 'Tocar', exact: true })
  const pausar = page.getByRole('button', { name: 'Pausar' })
  await tocar.click()
  await expect.poll(() => saida(page)).toBeGreaterThan(0.001)
  const cheio = await saida(page)

  await regua(page).focus()
  for (let i = 0; i < 10; i++) await page.keyboard.press('ArrowLeft')
  await expect(regua(page)).toHaveAttribute('aria-valuetext', '50%')
  const metade = () => saida(page).then((v) => v / cheio)
  await page.waitForTimeout(200)
  expect(await metade(), 'o vídeo').toBeCloseTo(0.5, 1)
  await pausar.click()

  await escolher(page, 'Drum Roll')
  await expect(pausar).toBeVisible()
  expect(await metade(), 'o som escolhido').toBeCloseTo(0.5, 1)
  await page.getByRole('button', { name: /^Não é/ }).click()
  await page.getByRole('slider', { name: 'Fim do trecho' }).press('Shift+ArrowRight')
  await page.getByRole('button', { name: 'Ouvir o trecho' }).click()
  await expect(pausar).toBeVisible()
  expect(await metade(), 'o trecho').toBeCloseTo(0.5, 1)

  expect(JSON.parse((await guardado(page))!)).toEqual({ nivel: 50, mudo: false })
  await page.reload()
  await abrirComMedidor(page)
  await expect(regua(page)).toHaveAttribute('aria-valuetext', '50%')
  await tocar.click()
  await expect.poll(() => saida(page)).toBeGreaterThan(0.001)
  await page.waitForTimeout(600)
  expect(await metade(), 'depois de recarregar').toBeCloseTo(0.5, 1)

  await page.getByRole('button', { name: 'Tirar o som' }).click()
  await page.waitForTimeout(300)
  expect(await saida(page), 'mudo').toBe(0)
  await page.getByRole('button', { name: 'Ligar o som' }).click()
  await page.waitForTimeout(300)
  expect(await metade(), 'ligado de novo').toBeCloseTo(0.5, 1)
})

test('os sons da abertura seguem o mesmo volume', async ({ page }) => {
  await medirSaida(page)
  await page.goto('/')
  const grilos = page.getByRole('button', { name: /o exemplo Crickets$/ })
  const tocar = async () => {
    await grilos.click()
    await expect.poll(() => saida(page)).toBeGreaterThan(0.001)
    // O som começa mais baixo do que segue.
    await page.waitForTimeout(400)
    return saida(page)
  }
  const cheio = await tocar()
  await regua(page).press('Home')
  await expect(page.getByRole('button', { name: 'Ligar o som' })).toBeVisible()
  await page.waitForTimeout(300)
  expect(await saida(page), 'mudo no meio do som').toBeLessThan(cheio / 1000)

  // Ligar o som volta ao nível de antes do zero.
  await page.getByRole('button', { name: 'Ligar o som' }).click()
  await expect(regua(page)).toHaveAttribute('aria-valuetext', '100%')
  const r = (await page.locator('.regua').boundingBox())!
  await page.mouse.click(r.x + r.width * 0.3, r.y + r.height / 2)
  await expect(regua(page)).toHaveAttribute('aria-valuetext', '30%')
  expect((await tocar()) / cheio).toBeCloseTo(0.3, 1)

  // Do início para o vídeo, é o mesmo.
  await abrirConhecido(page)
  await expect(regua(page)).toHaveAttribute('aria-valuetext', '30%')
})

test('arrastar a régua muda o volume, e o zero de um gesto não apaga o nível de antes', async ({
  page,
}) => {
  await page.goto('/')
  const r = (await page.locator('.regua').boundingBox())!
  const [x, y] = [(parte: number) => r.x + r.width * parte, r.y + r.height / 2]
  await page.mouse.click(x(0.8), y)
  // O contorno de foco é só para quem está no teclado.
  await expect(page.locator('.regua')).toHaveCSS('outline-style', 'none')
  await page.mouse.move(x(0.8), y)
  await page.mouse.down()
  for (const parte of [0.6, 0.4, 0.2, -0.1]) await page.mouse.move(x(parte), y)
  await page.mouse.up()
  await expect(regua(page)).toHaveAttribute('aria-valuetext', 'Sem som')
  await page.getByRole('button', { name: 'Ligar o som' }).click()
  await expect(regua(page)).toHaveAttribute('aria-valuetext', '80%')
})

test('no iPhone, que não obedece ao nível, fica só o botão de silenciar', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('volume', '{"nivel":40,"mudo":false}')
    Object.defineProperty(HTMLMediaElement.prototype, 'volume', { get: () => 1, set: () => {} })
  })
  await page.goto('/')
  await expect(page.locator('.regua')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Tirar o som' })).toBeVisible()
  await abrirConhecido(page)
  await expect(page.locator('.regua')).toHaveCount(0)
  const mudo = () => page.locator('video').evaluate((v: HTMLVideoElement) => v.muted)
  expect(await mudo()).toBe(false)
  await page.getByRole('button', { name: 'Tirar o som' }).click()
  expect(await mudo()).toBe(true)
})
