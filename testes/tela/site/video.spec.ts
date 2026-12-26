import { mkdtempSync, readFileSync, rmSync, truncateSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { LICENCA, MUDANCAS, SONS_DA_ABERTURA } from '../../../src/abertura/sons.ts'
import { DEZ_SONS, MEIA_HORA } from '../../apoio/casos.ts'
import {
  abrirVideo,
  arrastar,
  conferirLarguras,
  LARGURAS,
  leitor,
  lerOnda,
  lerSons,
  mudarTamanho,
  posicao,
  semLerAosPoucos,
  SONS,
  trocarBusca,
  video,
} from '../../apoio/tela.ts'
import { LUGARES } from '../../unidade/busca/sintetico.ts'

const NADA = 'Nenhum som do catálogo aqui'
const tocar = { name: 'Tocar', exact: true }

for (const arquivo of ['com-som.mp4', 'com-som.webm', 'sem-duracao.webm'])
  test(`${arquivo}: abre, mostra a onda, toca, anda, marca e ouve o trecho`, async ({ page }) => {
    await page.goto('/')
    await abrirVideo(page, video(arquivo))
    await expect(page.getByRole('heading', { name: NADA })).toBeVisible()
    await expect(page.getByRole('heading', { name: arquivo })).toBeVisible()
    await expect(page.locator(SONS)).toHaveCount(0)
    await expect(page.locator('.relogio')).toHaveText('0:00,0 / 0:06')

    // Os apitos são aos 2 s e aos 4 s, com 0,4 s cada.
    const onda = await lerOnda(page.locator('.faixa .onda'))
    const perto = (t: number) =>
      Math.max(...onda.filter((_, i) => Math.abs((i / onda.length) * 6 - t) < 0.15))
    expect(perto(2.2)).toBeGreaterThan(0.9)
    expect(perto(4.2)).toBeGreaterThan(0.9)
    expect(perto(3.2)).toBeLessThan(0.1)

    await page.getByRole('button', tocar).click()
    await expect.poll(() => posicao(page)).toBeGreaterThan(0.3)
    await page.getByRole('button', { name: 'Pausar' }).click()

    const r = (await page.locator('.trilha.faixa').boundingBox())!
    await page.mouse.click(r.x + r.width / 2, r.y + 20)
    expect(await posicao(page)).toBeCloseTo(3, 1)
    await expect
      .poll(() => page.locator('video').evaluate((v: HTMLVideoElement) => v.currentTime))
      .toBeCloseTo(3, 1)

    await arrastar(page, 1.8, 2.6, 6)
    await expect(page.getByRole('heading', { name: 'Que som é este?' })).toBeFocused()
    await expect(page.locator('.cands li')).toHaveCount(5)
    await page.getByRole('button', { name: 'Ouvir o trecho' }).click()
    await expect(page.getByRole('button', { name: 'Pausar' })).toBeVisible()
    await expect(page.getByRole('button', tocar)).toBeVisible()
    expect(await posicao(page)).toBeCloseTo(2.6, 1)
  })

for (const arquivo of [
  'som-atrasado.mp4',
  'som-atrasado.webm',
  'mkv-com-outro-nome.mp4',
  'canal-direito.mp4',
  'estereo-48.mov',
])
  for (const aosPoucos of [true, false])
    test(`${arquivo}: a onda mostra o apito aos 4 s, onde o vídeo toca, lido ${aosPoucos ? 'aos poucos' : 'de uma vez'}`, async ({
      page,
    }) => {
      if (!aosPoucos) await semLerAosPoucos(page)
      await page.goto('/')
      await abrirVideo(page, video(arquivo))
      await expect(page.getByRole('heading', { name: NADA })).toBeVisible()
      const onda = await lerOnda(page.locator('.faixa .onda'))
      const comeco = (onda.findIndex((v) => v > 0.5) / onda.length) * 6
      expect(Math.abs(comeco - 4)).toBeLessThan(0.12)
    })

for (const arquivo of ['buraco.webm', 'buraco.mp4'])
  test(`${arquivo}: um buraco no meio do áudio não adianta o que vem depois`, async ({ page }) => {
    await page.goto('/')
    await abrirVideo(page, video(arquivo))
    await expect(page.getByRole('heading', { name: NADA })).toBeVisible()
    const onda = await lerOnda(page.locator('.faixa .onda'))
    const altos = onda.flatMap((v, i) => (v > 0.5 ? [(i / onda.length) * 6] : []))
    expect(Math.abs(altos[0]! - 2)).toBeLessThan(0.12)
    expect(Math.abs(altos.find((t) => t > 3)! - 4)).toBeLessThan(0.12)
  })

test('meia hora de vídeo: a leitura anda, cancelar para de verdade, e outro abre no lugar', async ({
  page,
}) => {
  test.slow()
  await page.goto('/')
  const lendo = page.getByRole('progressbar', { name: 'Lendo o áudio' })
  const parte = () => lendo.getAttribute('aria-valuenow').then(Number)
  await abrirVideo(page, video(MEIA_HORA.video))
  await expect.poll(parte).toBeGreaterThan(1)
  await conferirLarguras(page)
  const primeiro = leitor(page)!
  const parou = new Promise((r) => primeiro.on('close', r))
  await page.getByRole('button', { name: 'Cancelar' }).click()
  await parou
  await expect(page.getByRole('heading', { name: 'Qual é o nome daquele som?' })).toBeVisible()

  // Trocar no meio também para a leitura do primeiro.
  await abrirVideo(page, video(MEIA_HORA.video))
  await expect.poll(parte).toBeGreaterThan(1)
  const segundo = leitor(page)!
  const trocou = new Promise((r) => segundo.on('close', r))
  await soltar(page, 'com-som.webm')
  await trocou
  await expect(page.getByRole('heading', { name: 'com-som.webm' })).toBeVisible()
  await expect(page.getByRole('heading', { name: NADA })).toBeVisible()
})

test('60 sons em meia hora cabem na tela, e o vídeo vai até o fim', async ({ page }) => {
  test.slow()
  await trocarBusca(page, MEIA_HORA)
  await page.goto('/')
  await abrirVideo(page, video(MEIA_HORA.video))
  // Doze vezes cada um dos cinco sons.
  await expect(page.locator(SONS)).toHaveCount(5, { timeout: 40_000 })
  await expect(page.locator('.cabeca h1')).toHaveText('60 sons em meia-hora.mp4')
  await expect(page.getByRole('button', tocar)).toBeVisible()
  // O apito está aos 29 min.
  const onda = await lerOnda(page.locator('.faixa .onda'))
  expect(Math.abs(onda.findIndex((v) => v > 0.5) / onda.length - 1740 / 1800)).toBeLessThan(0.01)
  await page.locator(SONS).last().click()
  await page.locator('.horas button').last().click()
  await page.getByRole('button', { name: 'Pausar' }).click()
  await expect(page.locator('.linha-de-cima .instante')).toHaveText('29:58,6')
  await conferirLarguras(page)
  for (const tamanho of LARGURAS) {
    await mudarTamanho(page, tamanho)
    const fimDoRelogio = await page.locator('.relogio').evaluate((el) => {
      const texto = document.createRange()
      texto.selectNodeContents(el)
      return texto.getBoundingClientRect().right
    })
    const mudo = (await page.locator('.mudo').boundingBox())!
    expect(fimDoRelogio, `${tamanho.width} px`).toBeLessThanOrEqual(mudo.x)
  }

  // De pé, o vídeo é o mais estreito que há, e o relógio é o mais comprido.
  await page.locator('.folha').evaluate((el) => el.style.setProperty('--proporcao', '0.5625'))
  for (const tamanho of [...LARGURAS, { width: 1200, height: 745 }, { width: 1100, height: 760 }]) {
    await mudarTamanho(page, tamanho)
    const nome = `de pé, ${tamanho.width} × ${tamanho.height}`
    const mudo = (await page.locator('.mudo').boundingBox())!
    const tocador = (await page.getByRole('button', tocar).boundingBox())!
    expect(mudo.y, nome).toBeCloseTo(tocador.y, 0)
    if (tamanho.width <= 760) continue
    const fundo = (seletor: string) =>
      page.locator(seletor).evaluate((el) => el.getBoundingClientRect().bottom)
    expect(await fundo('.controles'), nome).toBeLessThanOrEqual(await fundo('.folha'))
  }
})

test('andar pela onda enquanto o trecho toca sai do trecho', async ({ page }) => {
  await page.goto('/')
  await abrirVideo(page, video('com-som.mp4'))
  await expect(page.getByRole('heading', { name: NADA })).toBeVisible()
  await arrastar(page, 0.5, 3, 6)
  await page.getByRole('button', { name: 'Ouvir o trecho' }).click()
  await expect(page.getByRole('button', { name: 'Pausar' })).toBeVisible()
  const r = (await page.locator('.trilha.faixa').boundingBox())!
  await page.mouse.click(r.x + r.width * 0.7, r.y + 20)
  await expect.poll(() => posicao(page)).toBeGreaterThan(4.4)
  await expect(page.getByRole('button', { name: 'Pausar' })).toBeVisible()
})

test('lido de uma vez, um vídeo cancelado não toma o lugar do novo, e só um passa pela memória', async ({
  page,
}) => {
  await semLerAosPoucos(page)
  await page.addInitScript(() => {
    const ler = OfflineAudioContext.prototype.decodeAudioData
    const w = window as unknown as { leituras: number; juntas: number }
    w.leituras = 0
    w.juntas = 0
    let agora = 0
    OfflineAudioContext.prototype.decodeAudioData = async function (dados) {
      const primeira = ++w.leituras === 1
      w.juntas = Math.max(w.juntas, ++agora)
      const lido = await ler.call(this, dados)
      if (primeira) await new Promise((r) => setTimeout(r, 1500))
      agora--
      return lido
    }
  })
  await page.goto('/')
  await abrirVideo(page, video('com-som.mp4'))
  await page.waitForFunction(() => (window as unknown as { leituras: number }).leituras === 1)
  // Mesmo que o novo vença no fim, o cancelado não pode aparecer nem por um instante.
  await page.evaluate(() => {
    const w = window as unknown as { titulos: string[] }
    w.titulos = []
    new MutationObserver(() =>
      w.titulos.push(document.querySelector('h1')?.textContent ?? ''),
    ).observe(document.body, { childList: true, subtree: true, characterData: true })
  })
  await soltar(page, 'com-som.webm')
  await expect(page.getByRole('heading', { name: 'com-som.webm', exact: true })).toBeVisible()
  const titulos = await page.evaluate(() => (window as unknown as { titulos: string[] }).titulos)
  expect(titulos).toContain('com-som.webm')
  expect(titulos).not.toContain('com-som.mp4')
  expect(await page.evaluate(() => (window as unknown as { juntas: number }).juntas)).toBe(1)
})

test('nada no catálogo: a tela oferece marcar um trecho e pedir a inclusão', async ({ page }) => {
  await page.goto('/')
  await abrirVideo(page, video('com-som.mp4'))
  await expect(page.getByRole('heading', { name: NADA })).toBeVisible()
  await conferirLarguras(page)
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.keyboard.press('m')
  await conferirLarguras(page)
  await page.getByRole('button', { name: 'Pedir para incluir' }).click()
  await page.getByRole('textbox').fill('apito')
  await page.getByRole('button', { name: 'Copiar pedido' }).click()
  await expect(page.locator(SONS)).toHaveText(['0:00 Sem nome, pedido copiado'])
  await expect(page.getByRole('button', { name: /^Copiar nome|^Salvar/ })).toHaveCount(0)
})

test('o vídeo termina, e tocar de novo recomeça', async ({ page }) => {
  await page.goto('/')
  await abrirVideo(page, video('com-som.mp4'))
  // Durante a busca, a agulha mostra até onde ela chegou e não se mexe.
  await expect(page.getByRole('heading', { name: NADA })).toBeVisible()
  await page.getByRole('slider', { name: 'Posição no vídeo' }).press('End')
  await page.getByRole('slider', { name: 'Posição no vídeo' }).press('ArrowLeft')
  await page.getByRole('button', tocar).click()
  await expect(page.getByRole('button', { name: 'Pausar' })).toBeVisible()
  await expect(page.getByRole('button', tocar)).toBeVisible()
  expect(await posicao(page)).toBeCloseTo(6, 1)
  await page.getByRole('button', tocar).click()
  await expect.poll(() => posicao(page)).toBeLessThan(3)
})

test('trocar de vídeo no meio: vale o último, solto na tela', async ({ page }) => {
  await trocarBusca(page, DEZ_SONS, 3)
  await page.goto('/')
  await abrirVideo(page, video(DEZ_SONS.video))
  await expect(page.locator(SONS)).toHaveCount(3)
  await soltar(page, 'com-som.mp4')
  await soltar(page, 'com-som.webm')
  await expect(page.getByRole('heading', { name: 'com-som.webm' })).toBeVisible()
  await expect(page.locator(SONS)).toHaveCount(0)
  await expect(page.locator('.palco video')).toHaveCount(1)
  await page.getByRole('button', tocar).click()
  await soltar(page, 'com-som.mp4')
  await expect(page.getByRole('heading', { name: 'com-som.mp4' })).toBeVisible()
  await expect(page.getByRole('button', tocar)).toBeVisible()
})

test('voltar aos créditos no meio da busca larga a busca; com ela pronta, dá para voltar ao vídeo', async ({
  page,
}) => {
  await trocarBusca(page, DEZ_SONS, 3)
  await page.goto('/#creditos')
  const creditos = page.getByRole('heading', { name: 'Créditos dos sons' })
  const voltar = page.getByRole('button', { name: 'Voltar ao vídeo' })
  await expect(creditos).toBeVisible()
  await soltar(page, DEZ_SONS.video)
  await expect(page.locator(SONS)).toHaveCount(3)
  await page.goBack()
  await expect(creditos).toBeVisible()
  await page.getByRole('button', { name: /^Meus sons/ }).click()
  await expect(page.getByRole('heading', { name: 'Nada salvo ainda' })).toBeVisible()
  await expect(voltar).toHaveCount(0)

  await page.goBack()
  await soltar(page, 'com-som.mp4')
  await expect(page.getByRole('heading', { name: NADA })).toBeVisible()
  await page.goBack()
  await expect(creditos).toBeVisible()
  await voltar.click()
  await expect(page.getByRole('heading', { name: NADA })).toBeVisible()
})

test('um vídeo recusado não perde o que estava aberto', async ({ page }) => {
  await page.goto('/')
  await abrirVideo(page, video('com-som.mp4'))
  await expect(page.getByRole('heading', { name: NADA })).toBeVisible()
  await soltar(page, 'sem-audio.mp4')
  await expect(page.getByRole('alert')).toContainText('Este vídeo não tem áudio')
  await page.getByRole('button', { name: 'Voltar ao vídeo' }).click()
  await expect(page.getByRole('heading', { name: 'com-som.mp4' })).toBeVisible()
})

/** Solta na página um vídeo de verdade, como quem arrasta da pasta. */
async function soltar(page: import('@playwright/test').Page, nome: string) {
  const { readFileSync } = await import('node:fs')
  const dados = readFileSync(video(nome)).toString('base64')
  await page.evaluate(
    ([nome, dados]) => {
      const bytes = Uint8Array.from(atob(dados!), (c) => c.charCodeAt(0))
      const dataTransfer = new DataTransfer()
      dataTransfer.items.add(new File([bytes], nome!))
      const seguiu = document.body.dispatchEvent(
        new DragEvent('drop', { dataTransfer, bubbles: true, cancelable: true }),
      )
      // Se ninguém segura o evento, o navegador sai do site para abrir o vídeo.
      if (seguiu) throw new Error('o navegador abriria o arquivo')
    },
    [nome, dados],
  )
}

const RECUSAS: [string, string | { name: string; mimeType: string; buffer: Buffer }, string][] = [
  ['vídeo MP4 sem áudio', video('sem-audio.mp4'), 'Este vídeo não tem áudio'],
  ['vídeo WebM sem áudio', video('sem-audio.webm'), 'Este vídeo não tem áudio'],
  [
    'áudio que o navegador não lê',
    video('audio-desconhecido.mov'),
    'Não dá para ler o som deste vídeo',
  ],
  ['mais de 30 minutos', video('mais-de-meia-hora.mp4'), 'Este vídeo é longo demais'],
  [
    'formato não aceito',
    { name: 'corte.avi', mimeType: 'video/avi', buffer: Buffer.from('x') },
    'Não dá para abrir este formato',
  ],
  [
    'arquivo estragado',
    { name: 'corte.mp4', mimeType: 'video/mp4', buffer: Buffer.from('nada') },
    'Não dá para abrir este vídeo',
  ],
]
for (const [caso, arquivo, titulo] of RECUSAS)
  test(`recusa ${caso}, e dá para escolher outro`, async ({ page }) => {
    await page.goto('/')
    await abrirVideo(page, arquivo)
    await expect(page.getByRole('alert')).toContainText(titulo)
    await conferirLarguras(page)
    await abrirVideo(page, video('com-som.mp4'))
    await expect(page.getByRole('heading', { name: NADA })).toBeVisible()
  })

test('sem ler aos poucos, o limite é de 5 minutos, e a recusa diz isso', async ({ page }) => {
  await semLerAosPoucos(page)
  await page.goto('/')
  await abrirVideo(page, video('longo.webm'))
  const recusa = page.getByRole('alert')
  await expect(recusa).toContainText('Este vídeo passa do limite deste navegador')
  await expect(recusa).toContainText('5 minutos e 500 MB')
  await conferirLarguras(page)
})

test('se a parte que lê o áudio não baixa, a recusa explica, e dá para tentar de novo', async ({
  page,
}) => {
  let falhas = 0
  await page.route(/\/leitor-/, (rota) => (falhas++ ? rota.continue() : rota.abort()))
  await page.goto('/')
  await abrirVideo(page, video('com-som.mp4'))
  await expect(page.getByRole('alert')).toContainText('A leitura do áudio parou')
  await abrirVideo(page, video('com-som.mp4'))
  await expect(page.getByRole('heading', { name: NADA })).toBeVisible()
})

test('recusa arquivo com mais de 2 GB sem ler', async ({ page }) => {
  const pasta = mkdtempSync(join(tmpdir(), 'video-grande-'))
  try {
    const arquivo = join(pasta, 'enorme.mp4')
    writeFileSync(arquivo, '')
    truncateSync(arquivo, 2 * 1024 ** 3 + 1)
    await page.goto('/')
    await expect(page.locator('main')).not.toContainText('2 GB')
    await abrirVideo(page, arquivo)
    await expect(page.getByRole('alert')).toContainText('enorme.mp4 passa de 2 GB')
  } finally {
    rmSync(pasta, { recursive: true })
  }
})

test('acha os sons do vídeo no lugar certo, com nome e link, e os parecidos de um trecho', async ({
  page,
}) => {
  // Um catálogo de mentira, com os quatro sons inventados que o vídeo toca.
  await page.route('**/*.qcat', (rota) =>
    rota.fulfill({ body: readFileSync('testes/unidade/busca/sintetico.qcat') }),
  )
  await page.goto('/')
  await abrirVideo(page, video('sintetico.mp4'))
  await expect(page.getByText('Busca terminada')).toBeAttached()
  const achados = (await lerSons(page)).map(({ nome, hora }) => {
    const [, som] = nome.match(/^(?:Talvez )?Som ([A-D])$/)!
    const [, min, seg, dec] = hora.match(/^(\d+):(\d+),(\d)$/)!
    return { em: Number(min) * 60 + Number(seg) + Number(dec) / 10, som }
  })
  for (const [i, [em, som]] of LUGARES.entries()) {
    expect(achados[i]!.som).toBe('ABCD'[som])
    expect(Math.abs(achados[i]!.em - em)).toBeLessThan(0.2)
  }
  await arrastar(page, 12.9, 13.6, 40)
  await expect(page.locator('.cands .nome').first()).toHaveText('Som C')
})

test('sem o arquivo do catálogo, a tela explica, e tentar de novo funciona', async ({ page }) => {
  let falhas = 0
  await page.route('**/*.qcat', (rota) => (falhas++ ? rota.continue() : rota.abort()))
  await page.goto('/')
  await abrirVideo(page, video('com-som.mp4'))
  await expect(page.getByRole('heading', { name: 'Não deu para baixar a lista' })).toBeVisible()
  await page.getByRole('button', tocar).click()
  await expect(page.getByRole('button', { name: 'Pausar' })).toBeVisible()
  await page.getByRole('button', { name: 'Tentar de novo' }).click()
  // Durante a busca não há botão de pausar.
  expect(await page.locator('video').evaluate((v: HTMLVideoElement) => v.paused)).toBe(true)
  await expect(page.getByRole('heading', { name: NADA })).toBeVisible()
})

test('nenhum pedido sai do site ao abrir, tocar, salvar, copiar e baixar', async ({
  page,
  context,
}) => {
  await page.goto('/')
  await page.waitForLoadState('networkidle')
  const icone = await page.locator('link[rel=icon]').evaluate((l: HTMLLinkElement) => l.href)
  const pedidos: string[] = []
  context.on('request', (r) => {
    // O Chrome pede o ícone do site de novo a cada troca de tela.
    if (r.url() === icone || /^(blob|data):/.test(r.url())) return
    pedidos.push(r.url())
  })
  page.on('websocket', (w) => pedidos.push(w.url()))

  await page.route('**/*.qcat', (rota) =>
    rota.fulfill({ body: readFileSync('testes/unidade/busca/sintetico.qcat') }),
  )
  // O primeiro vídeo traz a busca, do próprio site. Daí em diante nem a internet faz falta.
  await abrirVideo(page, video('com-som.mp4'))
  await expect(page.getByRole('heading', { name: NADA })).toBeVisible()
  const nomes = pedidos.map((u) => u.replace(`${new URL(page.url()).origin}/assets/`, ''))
  expect([...new Set(nomes)].toSorted()).toEqual([
    expect.stringMatching(/^casar-[\w-]+\.wasm$/),
    expect.stringMatching(/^catalogo-[\w-]+\.qcat$/),
    expect.stringMatching(/^leitor-[\w-]+\.js$/),
    expect.stringMatching(/^trabalhador-[\w-]+\.js$/),
  ])
  pedidos.length = 0
  await context.setOffline(true)
  await page.getByRole('button', { name: 'Novo vídeo' }).click()
  await abrirVideo(page, video('com-som.webm'))
  await expect(page.getByRole('heading', { name: NADA })).toBeVisible()
  await page.getByRole('button', tocar).click()
  await arrastar(page, 1.8, 2.6, 6)
  await page.getByRole('button', { name: 'Pedir para incluir' }).click()
  await page.getByRole('textbox').fill('apito')
  await page.getByRole('button', { name: 'Copiar pedido' }).click()
  await page.getByRole('button', { name: 'Novo vídeo' }).click()
  await abrirVideo(page, video('sintetico.mp4'))
  await page.getByRole('button', { name: 'Salvar Som A' }).click()
  await page.getByRole('button', { name: 'Copiar nome: Som A' }).click()
  await page.getByRole('button', { name: /^Meus sons/ }).click()
  const baixado = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Baixar a lista' }).click()
  await (await baixado).path()
  expect(pedidos).toEqual([])

  // As licenças pedem que os avisos acompanhem o site pronto.
  await context.setOffline(false)
  const licencas = await (await page.request.get('/licencas.txt')).text()
  for (const parte of [
    'SIL OPEN FONT LICENSE',
    'Familjen-Sthlm/Familjen-Grotesk',
    'Mozilla Public License',
    'Vanilagy/mediabunny',
    'https://soundbible.com',
    LICENCA.endereco,
    MUDANCAS,
    ...SONS_DA_ABERTURA.map((s) => `${s.nome}, de ${s.autor}\n${s.pagina}`),
  ])
    expect(licencas).toContain(parte)
  await context.setOffline(true)

  // E a política do site barra o que algum código futuro tentar.
  // Os Web Workers não herdam a da página: a deles vem no cabeçalho.
  await context.setOffline(false)
  await context.route('https://exemplo.com/', (rota) =>
    rota.fulfill({ headers: { 'Access-Control-Allow-Origin': '*' } }),
  )
  const mandar = () =>
    fetch('https://exemplo.com/').then(
      () => 'saiu',
      () => 'barrado',
    )
  expect(page.workers().length).toBeGreaterThan(0)
  expect(await page.evaluate(mandar)).toBe('barrado')
  for (const w of page.workers()) expect(await w.evaluate(mandar)).toBe('barrado')
  await expect(page.locator('meta[http-equiv="Content-Security-Policy"]')).toHaveCount(1)
})
