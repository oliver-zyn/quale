import type { Page } from '@playwright/test'
import { expect, test } from '@playwright/test'
import { abrirConhecido, escolher } from '../../apoio/tela.ts'

const regua = (page: Page) => page.getByRole('slider', { name: 'Volume' })
const guardado = (page: Page) => page.evaluate(() => localStorage.getItem('volume'))

/**
 * Põe um medidor na saída de todo som do site, o vídeo e as gravações da abertura, e outro em cada
 * gravação, antes do volume.
 */
const medirSaida = (page: Page) =>
  page.addInitScript(() => {
    const medidores: AnalyserNode[] = []
    let gravacao: AnalyserNode | undefined
    const ler = (medidor: AnalyserNode) => {
      const dados = new Float32Array(medidor.fftSize)
      medidor.getFloatTimeDomainData(dados)
      return dados
    }
    const rms = (dados: Float32Array) =>
      Math.sqrt(dados.reduce((s, v) => s + v * v, 0) / dados.length)
    const { connect } = AudioNode.prototype
    const ligar = connect as (this: AudioNode, ...args: unknown[]) => AudioNode
    AudioNode.prototype.connect = function (this: AudioNode, ...args: unknown[]) {
      const naSaida = args[0] instanceof AudioDestinationNode
      if (naSaida || this instanceof AudioBufferSourceNode) {
        const medidor = this.context.createAnalyser()
        medidor.fftSize = 8192
        if (naSaida) medidores.push(medidor)
        else gravacao = medidor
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
          for (const medidor of medidores) maior = Math.max(maior, rms(ler(medidor)))
          await new Promise(requestAnimationFrame)
        }
        return maior
      },
      // O volume (RMS) quando a janela inteira do medidor tem o mesmo: o som demora a sair depois
      // do clique, e a janela ainda guarda o que veio antes. De uma gravação, que varia sozinha, é a
      // parte dela que sai. NaN se não firmar.
      volumeFirme: async () => {
        const QUARTO = 2048
        const fim = performance.now() + 4000
        while (performance.now() < fim) {
          const saida = ler(medidores.at(-1)!)
          const entrada = gravacao && ler(gravacao)
          const quartos = [0, 1, 2, 3].map((i) => {
            const parte = (dados: Float32Array) => rms(dados.subarray(i * QUARTO, (i + 1) * QUARTO))
            const sai = parte(saida)
            if (!entrada) return sai > 0.0005 ? sai : NaN
            const entra = parte(entrada)
            return entra > 0.001 ? sai / entra : NaN
          })
          const maior = Math.max(...quartos)
          if (maior - Math.min(...quartos) <= maior * 0.15)
            return entrada ? rms(saida) / rms(entrada) : rms(saida)
          await new Promise(requestAnimationFrame)
        }
        return NaN
      },
    })
  })
const chamar = <T>(page: Page, nome: string) =>
  page.evaluate((n) => (window as unknown as Record<string, () => Promise<T>>)[n]!(), nome)
const saida = (page: Page) => chamar<number>(page, 'volumeDaSaida')
const firme = (page: Page) => chamar<number>(page, 'volumeFirme')
const silencio = (page: Page, quando: string) => expect.poll(() => saida(page), quando).toBe(0)

/** Abre o vídeo, que chia igual do começo ao fim, com o medidor nele. */
async function abrirComMedidor(page: Page) {
  await abrirConhecido(page)
  await page.locator('.linha-de-cima').click()
  await chamar(page, 'ouvirOVideo')
}

test('o volume muda o som do vídeo, do som escolhido e do trecho, e fica ao recarregar', async ({
  page,
}) => {
  // Abre o vídeo duas vezes.
  test.slow()
  await medirSaida(page)
  await abrirComMedidor(page)
  const tocar = page.getByRole('button', { name: 'Tocar', exact: true })
  const pausar = page.getByRole('button', { name: 'Pausar' })
  await tocar.click()
  const cheio = await firme(page)
  expect(cheio).toBeGreaterThan(0.001)

  await regua(page).focus()
  for (let i = 0; i < 10; i++) await page.keyboard.press('ArrowLeft')
  await expect(regua(page)).toHaveAttribute('aria-valuetext', '50%')
  const metade = () => firme(page).then((v) => v / cheio)
  await expect.poll(metade, 'o vídeo').toBeCloseTo(0.5, 1)
  await pausar.click()
  await silencio(page, 'em pausa')

  // O medidor espera o som desde antes do clique: o pedaço que toca é curto.
  const [escolhido] = await Promise.all([metade(), escolher(page, 'Drum Roll')])
  expect(escolhido, 'o som escolhido').toBeCloseTo(0.5, 1)
  await page.getByRole('button', { name: /^Não é/ }).click()
  await page.getByRole('slider', { name: 'Fim do trecho' }).press('Shift+ArrowRight')
  await silencio(page, 'antes do trecho')
  const ouvir = page.getByRole('button', { name: 'Ouvir o trecho' })
  const [trecho] = await Promise.all([metade(), ouvir.click()])
  expect(trecho, 'o trecho').toBeCloseTo(0.5, 1)

  expect(JSON.parse((await guardado(page))!)).toEqual({ nivel: 50, mudo: false })
  await page.reload()
  await abrirComMedidor(page)
  await expect(regua(page)).toHaveAttribute('aria-valuetext', '50%')
  await tocar.click()
  expect(await metade(), 'depois de recarregar').toBeCloseTo(0.5, 1)

  await page.getByRole('button', { name: 'Tirar o som' }).click()
  await silencio(page, 'mudo')
  await page.getByRole('button', { name: 'Ligar o som' }).click()
  expect(await metade(), 'ligado de novo').toBeCloseTo(0.5, 1)
})

test('os sons da abertura seguem o mesmo volume', async ({ page }) => {
  await medirSaida(page)
  await page.goto('/')
  const grilos = page.getByRole('button', { name: /o exemplo Crickets$/ })
  await grilos.click()
  expect(await firme(page), 'cheio').toBeCloseTo(1, 1)
  await regua(page).press('Home')
  await expect(page.getByRole('button', { name: 'Ligar o som' })).toBeVisible()
  await expect.poll(() => firme(page), 'mudo no meio do som').toBeLessThan(0.001)

  // Ligar o som volta ao nível de antes do zero.
  await page.getByRole('button', { name: 'Ligar o som' }).click()
  await expect(regua(page)).toHaveAttribute('aria-valuetext', '100%')
  const r = (await page.locator('.regua').boundingBox())!
  await page.mouse.click(r.x + r.width * 0.3, r.y + r.height / 2)
  await expect(regua(page)).toHaveAttribute('aria-valuetext', '30%')
  await grilos.click()
  await expect.poll(() => firme(page), 'a 30%').toBeCloseTo(0.3, 1)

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
