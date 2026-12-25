import { mkdtempSync, rmSync, truncateSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import {
  abrirVideo,
  arrastar,
  conferirLarguras,
  lerOnda,
  posicao,
  video,
} from '../../apoio/tela.ts'

const FRASE = 'A busca de sons ainda não está ligada.'
const tocar = { name: 'Tocar', exact: true }

for (const arquivo of ['com-som.mp4', 'com-som.webm', 'sem-duracao.webm'])
  test(`${arquivo}: abre, mostra a onda, toca, anda, marca e ouve o trecho`, async ({ page }) => {
    await page.goto('/')
    await abrirVideo(page, video(arquivo))
    await expect(page.getByRole('heading', { name: FRASE })).toBeVisible()
    await expect(page.getByRole('heading', { name: arquivo })).toBeVisible()
    await expect(page.locator('.linhas .vai')).toHaveCount(0)
    await expect(page.locator('.relogio')).toHaveText('0:00,0 / 0:06')

    // Os apitos são aos 2 s e aos 4 s, com 0,4 s cada.
    const onda = await lerOnda(page.locator('.onda'))
    const perto = (t: number) =>
      Math.max(...onda.filter((_, i) => Math.abs((i / onda.length) * 6 - t) < 0.15))
    expect(perto(2.2)).toBeGreaterThan(0.9)
    expect(perto(4.2)).toBeGreaterThan(0.9)
    expect(perto(3.2)).toBeLessThan(0.1)

    await page.getByRole('button', tocar).click()
    await expect.poll(() => posicao(page)).toBeGreaterThan(0.3)
    await page.getByRole('button', { name: 'Pausar' }).click()

    const r = (await page.locator('.margem').boundingBox())!
    await page.mouse.click(r.x + 30, r.y + r.height / 2)
    expect(await posicao(page)).toBeCloseTo(3, 1)
    await expect
      .poll(() => page.locator('video').evaluate((v: HTMLVideoElement) => v.currentTime))
      .toBeCloseTo(3, 1)

    await arrastar(page, 1.8, 2.6, 6)
    await expect(page.getByRole('heading', { name: 'Trecho marcado' })).toBeFocused()
    await expect(page.getByText(FRASE)).toBeVisible()
    await page.getByRole('button', { name: 'Ouvir o trecho' }).click()
    await expect(page.getByRole('button', { name: 'Pausar' })).toBeVisible()
    await expect(page.getByRole('button', tocar)).toBeVisible()
    expect(await posicao(page)).toBeCloseTo(2.6, 1)
    await expect(page.locator('.cands li')).toHaveCount(0)
  })

for (const arquivo of [
  'som-atrasado.mp4',
  'som-atrasado.webm',
  'mkv-com-outro-nome.mp4',
  'canal-direito.mp4',
])
  test(`${arquivo}: a onda mostra o apito aos 4 s, onde o vídeo toca`, async ({ page }) => {
    await page.goto('/')
    await abrirVideo(page, video(arquivo))
    await expect(page.getByRole('heading', { name: FRASE })).toBeVisible()
    const onda = await lerOnda(page.locator('.onda'))
    const comeco = (onda.findIndex((v) => v > 0.5) / onda.length) * 6
    expect(Math.abs(comeco - 4)).toBeLessThan(0.12)
  })

test('andar pela onda enquanto o trecho toca sai do trecho', async ({ page }) => {
  await page.goto('/')
  await abrirVideo(page, video('com-som.mp4'))
  await expect(page.getByRole('heading', { name: FRASE })).toBeVisible()
  await arrastar(page, 0.5, 3, 6)
  await page.getByRole('button', { name: 'Ouvir o trecho' }).click()
  await expect(page.getByRole('button', { name: 'Pausar' })).toBeVisible()
  const r = (await page.locator('.margem').boundingBox())!
  await page.mouse.click(r.x + 30, r.y + r.height * 0.7)
  await expect.poll(() => posicao(page)).toBeGreaterThan(4.4)
  await expect(page.getByRole('button', { name: 'Pausar' })).toBeVisible()
})

test('um vídeo cancelado não toma o lugar do novo, e só um é lido de cada vez', async ({
  page,
}) => {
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

test('com o vídeo da pessoa, nenhum som aparece, nem depois de pedir a inclusão', async ({
  page,
}) => {
  await page.goto('/')
  await abrirVideo(page, video('com-som.mp4'))
  await expect(page.getByRole('heading', { name: FRASE })).toBeVisible()
  await conferirLarguras(page)
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.keyboard.press('m')
  await conferirLarguras(page)
  await page.getByRole('button', { name: 'Pedir para incluir' }).click()
  await page.getByRole('textbox').fill('apito')
  await page.getByRole('button', { name: 'Copiar pedido' }).click()
  await expect(page.locator('.linhas .vai')).toHaveText(['0:00,0 Sem nome, pedido copiado'])
  await expect(page.getByText(FRASE)).toBeVisible()
  await expect(page.getByRole('button', { name: /^Copiar nome|^Salvar/ })).toHaveCount(0)
})

test('o vídeo termina, e tocar de novo recomeça', async ({ page }) => {
  await page.goto('/')
  await abrirVideo(page, video('com-som.mp4'))
  await page.getByRole('slider', { name: 'Posição no vídeo' }).press('End')
  await page.getByRole('slider', { name: 'Posição no vídeo' }).press('ArrowUp')
  await page.getByRole('button', tocar).click()
  await expect(page.getByRole('button', { name: 'Pausar' })).toBeVisible()
  await expect(page.getByRole('button', tocar)).toBeVisible()
  expect(await posicao(page)).toBeCloseTo(6, 1)
  await page.getByRole('button', tocar).click()
  await expect.poll(() => posicao(page)).toBeLessThan(3)
})

test('trocar de vídeo no meio: vale o último, solto na tela', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Ver com um exemplo' }).click()
  await expect(page.locator('.linhas .vai').first()).toBeVisible()
  await soltar(page, 'com-som.mp4')
  await soltar(page, 'com-som.webm')
  await expect(page.getByRole('heading', { name: 'com-som.webm' })).toBeVisible()
  await expect(page.locator('.linhas .vai')).toHaveCount(0)
  await expect(page.locator('.palco video')).toHaveCount(1)
  await page.getByRole('button', tocar).click()
  await soltar(page, 'com-som.mp4')
  await expect(page.getByRole('heading', { name: 'com-som.mp4' })).toBeVisible()
  await expect(page.getByRole('button', tocar)).toBeVisible()
})

test('um vídeo recusado não perde o que estava aberto', async ({ page }) => {
  await page.goto('/')
  await abrirVideo(page, video('com-som.mp4'))
  await expect(page.getByRole('heading', { name: FRASE })).toBeVisible()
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
  ['mais de 10 minutos', video('longo.webm'), 'Este vídeo é longo demais'],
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
    await expect(page.getByRole('heading', { name: FRASE })).toBeVisible()
  })

test('recusa arquivo com mais de 500 MB sem ler', async ({ page }) => {
  const pasta = mkdtempSync(join(tmpdir(), 'video-grande-'))
  try {
    const arquivo = join(pasta, 'enorme.mp4')
    writeFileSync(arquivo, '')
    truncateSync(arquivo, 500 * 1024 * 1024 + 1)
    await page.goto('/')
    await expect(page.locator('main')).not.toContainText('500 MB')
    await abrirVideo(page, arquivo)
    await expect(page.getByRole('alert')).toContainText('enorme.mp4 passa de 500 MB')
  } finally {
    rmSync(pasta, { recursive: true })
  }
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
  await context.setOffline(true)

  await abrirVideo(page, video('com-som.mp4'))
  await expect(page.getByRole('heading', { name: FRASE })).toBeVisible()
  await page.getByRole('button', tocar).click()
  await arrastar(page, 1.8, 2.6, 6)
  await page.getByRole('button', { name: 'Pedir para incluir' }).click()
  await page.getByRole('textbox').fill('apito')
  await page.getByRole('button', { name: 'Copiar pedido' }).click()
  await page.getByRole('button', { name: 'Novo vídeo' }).click()
  await page.getByRole('button', { name: 'Ver com um exemplo' }).click()
  await page.getByRole('button', { name: 'Salvar Metal pipe clang' }).click()
  await page.getByRole('button', { name: 'Copiar nome: Metal pipe clang' }).click()
  await page.getByRole('button', { name: /^Meus sons/ }).click()
  const baixado = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Baixar a lista' }).click()
  await (await baixado).path()
  expect(pedidos).toEqual([])

  // As licenças pedem que os avisos acompanhem o site pronto.
  await context.setOffline(false)
  const licencas = await (await page.request.get('/licencas.txt')).text()
  for (const parte of ['SIL OPEN FONT LICENSE', 'Mozilla Public License', 'Vanilagy/mediabunny'])
    expect(licencas).toContain(parte)
  await context.setOffline(true)

  // E a política do site barra o que algum código futuro tentar.
  const barrado = await page.evaluate(() =>
    fetch('https://exemplo.com/').then(
      () => 'saiu',
      () => 'barrado',
    ),
  )
  expect(barrado).toBe('barrado')
  await expect(page.locator('meta[http-equiv="Content-Security-Policy"]')).toHaveCount(1)
})
