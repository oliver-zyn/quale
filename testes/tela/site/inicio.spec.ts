import { readFileSync } from 'node:fs'
import type { Page, Route } from '@playwright/test'
import { expect, test } from '@playwright/test'
import { LICENCA, MUDANCAS, SONS_DA_ABERTURA } from '../../../src/abertura/sons.ts'
import { ENDERECO } from '../../../src/site.ts'
import { abrirVideo, conferirLarguras, LARGURAS, mudarTamanho, video } from '../../apoio/tela.ts'

test('a tela inicial cabe em toda largura e não baixa a busca nem áudio', async ({ page }) => {
  const pedidos: string[] = []
  page.on('request', (r) => pedidos.push(r.url()))
  await page.goto('/')
  await expect(page.getByText('O vídeo não sai do seu computador.')).toBeVisible()
  await expect(page.getByText('ainda não está ligada')).toHaveCount(0)
  await conferirLarguras(page)
  await page.waitForLoadState('networkidle')
  expect(pedidos.filter((u) => /qcat|wasm|trabalhador|mp3/.test(u))).toEqual([])
})

test('numa janela larga e baixa, a tela inicial cabe sem rolar', async ({ page }) => {
  await page.setViewportSize({ width: 1536, height: 730 })
  await page.goto('/')
  await expect(page.getByRole('link', { name: 'Créditos dos sons' })).toBeInViewport({ ratio: 1 })
  const sobra = () => page.evaluate(() => document.documentElement.scrollHeight - innerHeight)
  await expect.poll(sobra).toBe(0)
})

/** Segundos de cada gravação: dois arquivos trocados entre si aparecem aqui. */
const DURACOES: Record<string, number> = {
  'Air Horn': 2.09,
  'Sad Trombone': 3.89,
  'Cha Ching Register': 2.05,
  Crickets: 4.8,
  'Drum Roll': 1.72,
  '5 Sec Crowd Cheer': 5,
  'Rewind Time Sound': 4.29,
  'Ta Da': 1.64,
  'Dun Dun Dun': 2.39,
  'Camera Shutter Click': 0.37,
}
/** São só estalos: com a medida dos outros, os picos deles passariam muito dos demais. */
const DE_ESTALOS = ['Camera Shutter Click', 'Rewind Time Sound']

/** A duração e o volume em LUFS: o maior trecho de 400 ms com o filtro K da ITU-R BS.1770. */
const medir = (page: Page, mp3: string) =>
  page.evaluate(async (base64) => {
    // Os números do filtro K só valem a 48 kHz.
    const TAXA = 48_000
    const JANELA = 0.4 * TAXA
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
    const som = await new OfflineAudioContext(2, 1, TAXA).decodeAudioData(bytes.buffer)
    const ctx = new OfflineAudioContext(2, som.length + 2 * JANELA, TAXA)
    const fonte = ctx.createBufferSource()
    fonte.buffer = som
    fonte
      .connect(
        ctx.createIIRFilter(
          [1.53512485958697, -2.69169618940638, 1.19839281085285],
          [1, -1.69065929318241, 0.73248077421585],
        ),
      )
      .connect(ctx.createIIRFilter([1, -2, 1], [1, -1.99004745483398, 0.99007225036621]))
      .connect(ctx.destination)
    fonte.start(JANELA / TAXA)
    const filtrado = await ctx.startRendering()
    const [a, b] = [filtrado.getChannelData(0), filtrado.getChannelData(1)]
    let soma = 0
    let maior = 0
    for (let i = 0; i < a.length; i++) {
      soma += a[i]! ** 2 + b[i]! ** 2
      if (i >= JANELA) soma -= a[i - JANELA]! ** 2 + b[i - JANELA]! ** 2
      maior = Math.max(maior, soma)
    }
    return { dura: som.duration, volume: 10 * Math.log10(maior / JANELA) - 0.691 }
  }, mp3)

test('cada gravação é a do seu som, e o volume é parecido entre elas', async ({ page }) => {
  await page.goto('/')
  for (const { nome, arquivo } of SONS_DA_ABERTURA) {
    const mp3 = readFileSync(`src/abertura/sons/${arquivo}.mp3`, 'base64')
    const { dura, volume } = await medir(page, mp3)
    expect(Math.abs(dura - DURACOES[nome]!), `${nome} dura ${dura} s`).toBeLessThan(0.015)
    const alvo = DE_ESTALOS.includes(nome) ? -21 : -18
    expect(Math.abs(volume - alvo), `${nome} tem ${volume} LUFS`).toBeLessThan(0.5)
  }
})

test('a onda desenhada de cada som é a da gravação', async ({ page }) => {
  await page.goto('/')
  for (const { nome, arquivo, forma } of SONS_DA_ABERTURA) {
    const picos = await page.evaluate(
      async ([base64, n]) => {
        const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
        const som = await new OfflineAudioContext(1, 1, 48_000).decodeAudioData(bytes.buffer)
        const canais = Array.from({ length: som.numberOfChannels }, (_, c) => som.getChannelData(c))
        const picos = Array<number>(n).fill(0)
        for (let i = 0; i < som.length; i++) {
          const v = Math.abs(canais.reduce((s, c) => s + c[i]!, 0) / canais.length)
          const k = Math.floor((i * n) / som.length)
          picos[k] = Math.max(picos[k]!, v)
        }
        const maior = Math.max(...picos)
        return picos.map((v) => (v / maior) * 35)
      },
      [readFileSync(`src/abertura/sons/${arquivo}.mp3`, 'base64'), forma.length] as const,
    )
    const erros = picos.map((v, i) => Math.abs(v - parseInt(forma[i]!, 36)))
    // Cada navegador corta as pontas do MP3 de um jeito: um pico pode cair no pedaço vizinho.
    const medio = erros.reduce((a, b) => a + b) / erros.length
    expect(medio, nome).toBeLessThan(1.5)
  }
})

test('num celular pequeno, "Escolher vídeo" aparece sem rolar', async ({ page }) => {
  for (const [width, height] of [[375, 667], [360, 640]]) {
    await mudarTamanho(page, { width: width!, height: height! })
    await page.goto('/')
    await expect(page.locator('label', { hasText: 'Escolher vídeo' })).toBeInViewport({ ratio: 1 })
  }
})

interface Tocada {
  dura: number
  pico: number
  /** A maior amostra nos dois primeiros e nos dois últimos milissegundos: alta, o som estala. */
  borda: number
  parada: boolean
  /** Parou aos poucos: o volume desce antes de a fonte parar. */
  sumiu: boolean
}
/** Anota cada gravação que o navegador começa a tocar. */
const anotarTocadas = (page: Page) =>
  page.addInitScript(() => {
    const tocadas: Tocada[] = []
    Object.assign(window, { tocadas, fechados: 0 })
    const { close } = AudioContext.prototype
    AudioContext.prototype.close = function () {
      ;(window as unknown as { fechados: number }).fechados++
      return close.call(this)
    }
    let descendo = false
    const { setTargetAtTime } = AudioParam.prototype
    AudioParam.prototype.setTargetAtTime = function (alvo, ...resto) {
      descendo = alvo === 0
      return setTargetAtTime.call(this, alvo, ...resto)
    }
    const { start, stop } = AudioBufferSourceNode.prototype
    const qual = new WeakMap<AudioBufferSourceNode, Tocada>()
    AudioBufferSourceNode.prototype.start = function (...args) {
      const maior = (amostras: Float32Array) =>
        amostras.reduce((m, v) => Math.max(m, Math.abs(v)), 0)
      const canal = this.buffer!.getChannelData(0)
      const pouco = Math.round(this.buffer!.sampleRate * 0.002)
      const esta = {
        dura: this.buffer!.duration,
        pico: maior(canal),
        borda: Math.max(maior(canal.slice(0, pouco)), maior(canal.slice(-pouco))),
        parada: false,
        sumiu: false,
      }
      qual.set(this, esta)
      tocadas.push(esta)
      return start.apply(this, args)
    }
    AudioBufferSourceNode.prototype.stop = function (...args) {
      const esta = qual.get(this)!
      esta.parada = true
      esta.sumiu = descendo && (args[0] ?? 0) > this.context.currentTime
      descendo = false
      return stop.apply(this, args)
    }
  })
const tocadas = (page: Page) =>
  page.evaluate(() => (window as unknown as { tocadas: Tocada[] }).tocadas)
const botaoDe = (page: Page, nome: string) =>
  page.getByRole('button', { name: new RegExp(`^(Tocar|Carregando) o exemplo ${nome}$`) })
/** O exemplo que toca, e o que está na lupa. */
const aceso = (page: Page) => page.locator('.exemplo.tocando')
const apontado = (page: Page) => page.locator('.exemplo.atual')

test('cada botão da abertura baixa a gravação dele ao ser apertado, uma vez só, e a toca', async ({
  page,
}) => {
  await anotarTocadas(page)
  await page.goto('/')
  await page.waitForLoadState('networkidle')
  const pedidos: string[] = []
  // O Chrome pode pedir o ícone do site a qualquer hora.
  page.on('request', (r) => r.url().endsWith('/icone.svg') || pedidos.push(r.url()))
  await expect(page.getByRole('heading', { name: 'Sons de exemplo' })).toBeVisible()
  await expect(page.getByRole('button', { name: /^Tocar o exemplo / })).toHaveCount(10)
  for (const [i, { nome, arquivo }] of SONS_DA_ABERTURA.entries()) {
    await botaoDe(page, nome).click()
    await expect.poll(() => tocadas(page).then((t) => t.length)).toBe(i + 1)
    expect(pedidos).toHaveLength(i + 1)
    expect(pedidos[i]).toMatch(
      new RegExp(`^${new URL(page.url()).origin}/assets/${arquivo}-.+\\.mp3$`),
    )
    const { dura, pico, borda } = (await tocadas(page))[i]!
    expect(dura, nome).toBeGreaterThan(0.3)
    expect(dura, nome).toBeLessThan(5.1)
    expect(pico, `${nome} tem som`).toBeGreaterThan(0.1)
    expect(pico, `${nome} não distorce`).toBeLessThan(1)
    expect(borda, `${nome} não estala`).toBeLessThan(0.01)
  }
  await botaoDe(page, SONS_DA_ABERTURA[0]!.nome).click()
  await expect.poll(() => tocadas(page).then((t) => t.length)).toBe(11)
  expect(pedidos, 'tocar de novo não baixa de novo').toHaveLength(10)

  await botaoDe(page, SONS_DA_ABERTURA[0]!.nome).press('ArrowRight')
  await expect(botaoDe(page, SONS_DA_ABERTURA[1]!.nome)).toBeFocused()
})

test('apertar outro botão troca o som, e a luz apaga quando ele acaba', async ({ page }) => {
  await anotarTocadas(page)
  await page.goto('/')
  await botaoDe(page, 'Crickets').click()
  await expect.poll(() => tocadas(page).then((t) => t.length)).toBe(1)
  await expect(aceso(page)).toHaveText('Crickets')
  await botaoDe(page, 'Camera Shutter Click').click()
  await expect(aceso(page)).toHaveText('Camera Shutter Click')
  await expect.poll(() => tocadas(page).then((t) => t.map((x) => x.parada))).toEqual([true, false])
  expect((await tocadas(page))[0]!.sumiu, 'sem corte seco').toBe(true)
  await expect(aceso(page)).toHaveCount(0)

  // Abrir um vídeo também cala.
  await botaoDe(page, 'Crickets').click()
  await expect.poll(() => tocadas(page).then((t) => t.length)).toBe(3)
  await abrirVideo(page, video('com-som.mp4'))
  await expect.poll(() => tocadas(page).then((t) => t[2]!.parada)).toBe(true)
  // O que acabou sozinho não é parado de novo.
  expect((await tocadas(page))[1]!.parada).toBe(false)
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { fechados: number }).fechados))
    .toBe(1)
})

test('apertar um som no meio do passeio da lupa acaba com o passeio', async ({ page }) => {
  await page.clock.install({ time: 0 })
  await page.clock.pauseAt(1000)
  await anotarTocadas(page)
  await page.goto('/')
  await page.clock.runFor(840)
  await expect(apontado(page)).toHaveText('Ta Da')
  await botaoDe(page, 'Crickets').click()
  await expect.poll(() => tocadas(page).then((t) => t.length)).toBe(1)
  await page.clock.runFor(1260)
  await expect(apontado(page)).toHaveText('Crickets')
})

test('se o sistema suspender o áudio, o próximo botão o acorda', async ({ page }) => {
  await anotarTocadas(page)
  await page.addInitScript(() => {
    window.AudioContext = class extends AudioContext {
      constructor() {
        super()
        Object.assign(window, { ctx: this })
      }
    }
  })
  const estado = () => page.evaluate(() => (window as unknown as { ctx: AudioContext }).ctx.state)
  await page.goto('/')
  await botaoDe(page, 'Ta Da').click()
  await expect.poll(() => tocadas(page).then((t) => t.length)).toBe(1)
  await page.evaluate(() => (window as unknown as { ctx: AudioContext }).ctx.suspend())
  expect(await estado()).toBe('suspended')
  await botaoDe(page, 'Camera Shutter Click').click()
  await expect.poll(estado).toBe('running')
  await expect(aceso(page)).toHaveCount(0)
})

test('"Carregando" só aparece se o arquivo demorar', async ({ page }) => {
  await page.clock.install({ time: 0 })
  await page.clock.pauseAt(1000)
  await page.route('**/crickets-*.mp3', () => {})
  await page.goto('/')
  const botao = botaoDe(page, 'Crickets')
  await botao.click()
  await expect(aceso(page)).toHaveText('Crickets')
  await page.clock.runFor(200)
  await expect(page.getByRole('status')).toHaveText('')
  await expect(botao).toHaveAttribute('aria-busy', 'false')
  await page.clock.runFor(100)
  await expect(botao).toHaveAttribute('aria-busy', 'true')
})

test('um arquivo que nunca chega conta como falha', async ({ page }) => {
  // O relógio do Playwright não alcança o AbortSignal.
  await page.addInitScript(() => {
    const { timeout } = AbortSignal
    AbortSignal.timeout = (ms) => timeout.call(AbortSignal, ms === 20_000 ? 800 : ms)
  })
  await page.route('**/crickets-*.mp3', () => {})
  await page.goto('/')
  await botaoDe(page, 'Crickets').click()
  await expect(botaoDe(page, 'Crickets')).toHaveAttribute('aria-busy', 'true')
  await expect(page.locator('.aviso')).toContainText('Não deu para tocar Crickets')
  await expect(botaoDe(page, 'Crickets')).toHaveAttribute('aria-busy', 'false')
})

test('com a rede lenta, o botão mostra que carrega, e outro botão passa na frente', async ({
  page,
}) => {
  await anotarTocadas(page)
  let soltar = () => {}
  const espera = new Promise<void>((r) => (soltar = r))
  let pedidos = 0
  await page.route('**/crickets-*.mp3', async (rota) => {
    pedidos++
    await espera
    await rota.continue().catch(() => {})
  })
  await page.goto('/')
  const lento = botaoDe(page, 'Crickets')
  await lento.click()
  await expect(lento).toHaveAttribute('aria-busy', 'true')
  await expect(lento.getByText('Carregando')).toBeVisible()
  await expect(page.getByRole('status')).toHaveText('Carregando Crickets')
  await conferirLarguras(page)
  await lento.click()
  await lento.click()
  expect(pedidos, 'insistir não recomeça').toBe(1)

  await botaoDe(page, 'Camera Shutter Click').click()
  await expect(lento).toHaveAttribute('aria-busy', 'false')
  await expect.poll(() => tocadas(page).then((t) => t.length)).toBe(1)
  await expect(aceso(page)).toHaveCount(0)
  await expect(page.locator('.aviso')).toHaveCount(0)
  soltar()
  await lento.click()
  await expect.poll(() => tocadas(page).then((t) => t.length)).toBe(2)
  await expect(aceso(page)).toHaveText('Crickets')
})

test('"Carregando" não muda o tamanho do botão', async ({ page }) => {
  await page.route('**/*.mp3', () => {})
  await page.goto('/')
  await page.waitForLoadState('networkidle')
  for (const tamanho of LARGURAS) {
    await mudarTamanho(page, tamanho)
    // O nome mais curto e o mais comprido.
    for (const nome of ['Ta Da', 'Camera Shutter Click']) {
      const botao = botaoDe(page, nome)
      const altura = () => botao.evaluate((b: HTMLElement) => b.offsetHeight)
      const antes = await altura()
      await botao.click()
      await expect(botao).toHaveAttribute('aria-busy', 'true')
      expect(await altura(), `${nome}, ${tamanho.width} px`).toBe(antes)
      const cabe = await botao.locator('.esperando').evaluate((texto) => {
        const [a, b] = [texto, texto.closest('button')!].map((el) => el.getBoundingClientRect())
        const dentro = a!.right <= b!.right && a!.bottom <= b!.bottom
        return dentro && texto.scrollWidth <= texto.clientWidth
      })
      expect(cabe, `Carregando cabe, ${tamanho.width} px`).toBe(true)
    }
  }
})

for (const [caso, falhar] of [
  ['sem internet', (rota: Route) => rota.abort()],
  ['o arquivo que falta', (rota: Route) => rota.fulfill({ status: 404 })],
  ['áudio estragado', (rota: Route) => rota.fulfill({ body: 'nada' })],
] as const)
  test(`falha ao tocar (${caso}): avisa, apaga o botão, e apertar de novo funciona`, async ({
    page,
  }) => {
    await anotarTocadas(page)
    let vezes = 0
    await page.route('**/crickets-*.mp3', (rota) => (vezes++ ? rota.continue() : falhar(rota)))
    await page.goto('/')
    await botaoDe(page, 'Crickets').click()
    await expect(page.locator('.aviso')).toContainText('Não deu para tocar Crickets')
    await expect(aceso(page)).toHaveCount(0)
    await expect(botaoDe(page, 'Crickets')).toHaveAttribute('aria-busy', 'false')
    await botaoDe(page, 'Crickets').click()
    await expect.poll(() => tocadas(page).then((t) => t.length)).toBe(1)
  })

test('se o navegador não abrir o áudio, a tela avisa', async ({ page }) => {
  await page.addInitScript(() => {
    window.AudioContext = class {
      constructor() {
        throw new DOMException('sem saída de som', 'NotSupportedError')
      }
    } as unknown as typeof AudioContext
  })
  await page.goto('/')
  await botaoDe(page, 'Ta Da').click()
  await expect(page.locator('.aviso')).toContainText('Não deu para tocar Ta Da')
  await expect(aceso(page)).toHaveCount(0)
})

test('os créditos abrem pelo teclado, com autor, página e licença de cada som', async ({
  page,
}) => {
  await page.goto('/')
  // Só o texto é clicável, e não a linha inteira.
  const link = (await page.getByRole('link', { name: 'Créditos dos sons' }).boundingBox())!
  expect(link.width).toBeLessThan(250)
  await botaoDe(page, SONS_DA_ABERTURA.at(-1)!.nome).focus()
  await page.keyboard.press('Tab')
  await expect(page.locator('#arquivo')).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('link', { name: 'Créditos dos sons' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/#creditos$/)
  await expect(page.getByRole('heading', { name: 'Créditos dos sons' })).toBeVisible()
  await expect(page.getByRole('link', { name: LICENCA.nome })).toHaveAttribute(
    'href',
    LICENCA.endereco,
  )
  await expect(page.getByText(MUDANCAS)).toBeVisible()
  const linhas = page.locator('.creditos li')
  await expect(linhas).toHaveText(SONS_DA_ABERTURA.map((s) => `${s.nome}de ${s.autor}`))
  for (const [i, { nome, pagina }] of SONS_DA_ABERTURA.entries())
    await expect(linhas.nth(i).getByRole('link', { name: nome })).toHaveAttribute('href', pagina)
  for (const externo of await page.locator('.creditos a').all()) {
    await expect(externo).toHaveAttribute('target', '_blank')
    await expect(externo).toHaveAttribute('rel', 'noopener noreferrer')
  }
  await conferirLarguras(page)
  await page.reload()
  await page.getByRole('button', { name: 'Voltar ao início' }).click()
  await expect(page.getByRole('heading', { name: 'Qual é o nome daquele som?' })).toBeVisible()
})

test('ao abrir, a lupa passa pelos sons uma vez só; com movimento reduzido, fica parada', async ({
  page,
}) => {
  // Parado: senão o relógio também anda sozinho, e numa máquina lenta um som passa sem ser visto.
  await page.clock.install({ time: 0 })
  await page.clock.pauseAt(1000)
  // Conta os passos marcados: depois do último som, não pode sobrar nenhum.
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
  const nomes = await page.locator('.exemplo .nome').allTextContents()
  await expect(apontado(page)).toHaveText('Drum Roll')
  for (const nome of nomes) {
    await page.clock.runFor(420)
    await expect(apontado(page)).toHaveText(nome)
    await expect(page.locator('.resposta')).toHaveText(`Este se chama ${nome}`)
  }
  await page.clock.runFor(420)
  await expect(apontado(page)).toHaveText('Drum Roll')
  const dados = await passos()
  expect(dados).toBeGreaterThanOrEqual(nomes.length)
  await page.clock.runFor(4200)
  await expect(apontado(page)).toHaveText('Drum Roll')
  expect(await passos(), 'o passeio acabou').toBe(dados)

  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.reload()
  await expect(page.locator('.exemplos')).toBeVisible()
  await page.clock.runFor(420)
  await expect(apontado(page)).toHaveText('Drum Roll')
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
  await expect(page.getByText('solte o arquivo aqui')).toHaveCount(0)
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

test('com o som apontado rolado para fora, o aro fica na borda, sem se cruzar', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  for (const [width, height] of [[390, 844], [768, 1024]] as const) {
    await page.setViewportSize({ width, height })
    await page.goto('/')
    for (const [qual, para] of [['Sad Trombone', 9999], ['Rewind Time Sound', 0]] as const) {
      await page.getByRole('button', { name: `Tocar o exemplo ${qual}` }).click()
      await page.locator('.exemplos').evaluate((el, x) => el.scrollTo(x, 0), para)
      // O pescoço do aro vai de `M` até a segunda reta, entre os dois ombros.
      const pontas = () =>
        page.locator('.contorno path').evaluate((el) => {
          const d = el.getAttribute('d')!
          const n = (r: RegExp) => Number(r.exec(d)![1])
          return { a: n(/^M([-\d.]+)/), b: n(/H[-\d.]+Q([-\d.]+)/), dir: n(/L([-\d.]+)/) }
        })
      await expect.poll(async () => {
        const { a, b, dir } = await pontas()
        return a <= b && b <= dir && b - a < 1
      }, `${qual} em ${width} px`).toBe(true)
    }
  }
})

test('com movimento reduzido, a onda do som que toca fica acesa inteira', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await page.getByRole('button', { name: 'Tocar o exemplo Crickets' }).click()
  await expect(page.locator('.exemplo.tocando')).toHaveText('Crickets')
  const onda = () =>
    page
      .locator('.exemplo.tocando canvas')
      .evaluate((el) => (el as HTMLCanvasElement).toDataURL())
  // Uma imagem por vez, por um pedaço do som: nenhuma pode ser diferente da primeira.
  const imagens = new Set<string>()
  for (let i = 0; i < 8; i++) {
    imagens.add(await onda())
    await page.waitForTimeout(100)
  }
  expect(imagens.size).toBe(1)
})
