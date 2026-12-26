import type { Page } from '@playwright/test'
import { expect, test } from '@playwright/test'
import { UM_MINUTO } from '../../apoio/casos.ts'
import {
  abrirConhecido,
  abrirVideo,
  arrastar,
  conferirLarguras,
  escolher,
  LARGURAS,
  mudarTamanho,
  posicao,
  SONS,
  video,
} from '../../apoio/tela.ts'

/** Troca um módulo do site por outro, antes de abrir a página. */
const trocarModulo = (page: Page, modulo: string, codigo: string) =>
  page.route(`**${modulo}*`, (rota) =>
    rota.fulfill({ contentType: 'text/javascript', body: codigo }),
  )

const buscaFalsa = (procurar: string) => `
  import { ErroAoBaixar } from '/src/busca/contrato.ts'
  const som = (nome, instante, certeza = 'certo') =>
    ({ id: nome, nome, pagina: 'https://a.b/' + nome.toLowerCase(), instante, certeza })
  // O primeiro instante em que alguma frequência chega perto do mais alto do vídeo.
  const primeiroSom = ({ quadros, db }) => {
    const alto = db.reduce((a, b) => Math.max(a, b)) - 15 * 64
    let primeiro = quadros
    db.forEach((v, i) => { if (v > alto) primeiro = Math.min(primeiro, i % quadros) })
    return primeiro * 256 / 22050
  }
  // Para o teste mandar na busca que está correndo.
  const esperar = (nome) => new Promise((r) => { window[nome] = r })
  export const FRASE_SEM_BUSCA = 'não devia aparecer'
  export const BUSCA = {
    async procurar(espectro, { sinal, aoAndar, aoAchar }) { ${procurar} },
    async candidatos(espectro, trecho, sinal, aoAchar) {
      return Array.from({ length: 9 }, (_, i) => ({ nome: 'Parecido ' + i, pagina: 'https://a.b/' + i }))
    },
  }`

test('ligar a busca é trocar um arquivo: sons, trecho e miniatura do vídeo da pessoa', async ({
  page,
}) => {
  await trocarModulo(
    page,
    '/src/busca/ligada.ts',
    buscaFalsa(`
      const pico = primeiroSom(espectro)
      aoAndar(0.5)
      aoAchar([som('Antes', 4)])
      aoAchar([
        som('Depois', 4, 'talvez'),
        som('Apito', pico),
        { ...som('Ruim', 1), pagina: 'javascript:alert(1)' },
      ])`),
  )
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Qual é o nome daquele som?' })).toBeVisible()
  await expect(page.getByText('não devia aparecer')).toHaveCount(0)
  await abrirVideo(page, video('com-som.mp4'))
  // O instante sai do espectro entregue à busca: o começo está certo.
  await expect(page.locator(SONS)).toHaveText(['0:02 Apito', '0:04 Talvez Depois'])
  await expect(page.locator('.linha-de-cima .instante')).toHaveText('0:02,0')
  await expect(page.getByText('não devia aparecer')).toHaveCount(0)

  await page.getByRole('button', { name: 'Salvar Apito' }).click()
  await page.keyboard.press('m')
  await expect(page.locator('.cands li')).toHaveCount(5)
  await page.getByRole('button', { name: /^Meus sons/ }).click()
  const imagem = page.locator('.grupo img')
  await expect(imagem).toHaveCount(1)
  const cores = await imagem.evaluate(async (img: HTMLImageElement) => {
    await img.decode()
    const c = new OffscreenCanvas(80, 112).getContext('2d')!
    c.drawImage(img, 0, 0)
    const { data } = c.getImageData(0, 0, 80, 112)
    return new Set(Array.from({ length: 80 * 112 }, (_, i) => data[i * 4]! >> 6)).size
  })
  expect(cores, 'a miniatura tem imagem, e não um quadro preto').toBeGreaterThan(2)
})

test('a miniatura é do instante do som, e o som de um canal só chega à busca', async ({ page }) => {
  await trocarModulo(
    page,
    '/src/busca/ligada.ts',
    buscaFalsa(`
      aoAchar([som('Azul', primeiroSom(espectro)), som('Vermelho', 1)])`),
  )
  await page.goto('/')
  await abrirVideo(page, video('canal-direito.mp4'))
  await expect(page.locator(SONS)).toHaveText(['0:01 Vermelho', '0:04 Azul'])
  await page.getByRole('button', { name: 'Salvar Vermelho' }).click()
  await escolher(page, 'Azul')
  await page.getByRole('button', { name: 'Salvar Azul' }).click()
  await page.getByRole('button', { name: /^Meus sons/ }).click()
  await expect(page.locator('.grupo img')).toHaveCount(2)
  const cores = await page.locator('.grupo img').evaluateAll((l) =>
    Promise.all(
      l.map(async (img) => {
        await (img as HTMLImageElement).decode()
        const c = new OffscreenCanvas(1, 1).getContext('2d')!
        c.drawImage(img as HTMLImageElement, 0, 0, 1, 1)
        const [r, , b] = c.getImageData(0, 0, 1, 1).data
        return r! > b! ? 'vermelho' : 'azul'
      }),
    ),
  )
  expect(cores).toEqual(['azul', 'vermelho'])
})

test('trocar de vídeo logo depois de salvar não perde a miniatura', async ({ page }) => {
  await trocarModulo(page, '/src/busca/ligada.ts', buscaFalsa("aoAchar([som('Apito', 2)])"))
  await page.goto('/')
  await abrirVideo(page, video('com-som.mp4'))
  await page.getByRole('button', { name: 'Salvar Apito' }).click()
  await page.getByRole('button', { name: 'Novo vídeo' }).click()
  await abrirVideo(page, video('com-som.webm'))
  await page.getByRole('button', { name: /^Meus sons/ }).click()
  await expect(page.locator('.grupo img')).toHaveCount(1)
})

test('se o índice do vídeo não puder ser lido, quem decide é o navegador', async ({ page }) => {
  await trocarModulo(
    page,
    '/mediabunny.js',
    `export const [MP4, QTFF, WEBM, MATROSKA] = [1, 2, 3, 4]
    export class BlobSource {}
    export class AudioSampleSink {}
    export class EncodedPacketSink {}
    export class Input {
      async getPrimaryAudioTrack() { throw new Error('não entendi') }
      dispose() {}
    }`,
  )
  await page.goto('/')
  await abrirVideo(page, video('com-som.mp4'))
  await expect(page.getByRole('button', { name: 'Tocar', exact: true })).toBeVisible()
})

test('busca que falha no meio avisa e mantém o que achou', async ({ page }) => {
  await trocarModulo(
    page,
    '/src/busca/ligada.ts',
    buscaFalsa(`
      aoAchar([som('Apito', 2)])
      throw new Error('parou')`),
  )
  await page.goto('/')
  await abrirVideo(page, video('com-som.mp4'))
  await expect(page.locator('.aviso')).toContainText('A busca parou antes do fim')
  await expect(page.locator(SONS)).toHaveCount(1)
})

test('sem a lista de sons, a tela explica e dá para tentar de novo', async ({ page }) => {
  await trocarModulo(
    page,
    '/src/busca/ligada.ts',
    buscaFalsa(`
      window.vezes = (window.vezes ?? 0) + 1
      if (window.vezes === 1) throw new ErroAoBaixar()
      if (window.vezes === 2) throw new Error('parou')
      aoAchar([som('Apito', 2)])`),
  )
  await page.goto('/')
  await abrirVideo(page, video('com-som.mp4'))
  await expect(page.getByRole('heading', { name: 'Não deu para baixar a lista' })).toBeVisible()
  await conferirLarguras(page)
  await page.getByRole('button', { name: 'Tentar de novo' }).click()
  await expect(page.getByRole('heading', { name: 'A busca parou antes do fim' })).toBeVisible()
  await page.getByRole('button', { name: 'Tentar de novo' }).click()
  await expect(page.locator(SONS)).toHaveText(['0:02 Apito'])
  await expect(page.getByRole('button', { name: 'Tentar de novo' })).toHaveCount(0)
})

test('durante a busca dá para confirmar um som e marcar um trecho', async ({ page }) => {
  await trocarModulo(
    page,
    '/src/busca/ligada.ts',
    buscaFalsa(`
      aoAndar(0.4)
      aoAchar([som('Apito', 2, 'talvez'), som('Buzina', 4, 'talvez')])
      await esperar('seguir')
      aoAndar(0.8)
      aoAchar([som('Apito', 2, 'talvez'), som('Sino', 4.1, 'talvez')])
      await esperar('acabar')`).replace(
      'async candidatos(espectro, trecho, sinal, aoAchar) {',
      `async candidatos(espectro, trecho, sinal, aoAchar) {
        await esperar('achar')
        aoAchar([{ nome: 'Primeiro', pagina: 'https://a.b/primeiro' }])
        await esperar('comparar')`,
    ),
  )
  await page.goto('/')
  await abrirVideo(page, video('com-som.mp4'))
  const chamar = (nome: string) =>
    page.evaluate((n) => (window as unknown as Record<string, () => void>)[n]!(), nome)
  await escolher(page, 'Apito')
  await page.getByRole('button', { name: 'É este: Apito' }).click()
  await chamar('seguir')
  const linhas = page.locator(SONS)
  await expect(linhas).toHaveText(['0:02 Apito', '0:04 Talvez Sino'])
  await expect(page.getByRole('button', { name: 'Não é Apito, ver parecidos' })).toBeDisabled()

  await arrastar(page, 1.8, 2.6, 6)
  await expect(page.getByRole('heading', { name: 'Que som é este?' })).toBeFocused()
  const falta = page.getByText('A busca ainda corre. No fim dela, a lista fica completa.')
  await expect(falta).toBeVisible()
  await chamar('achar')
  await expect(page.locator('.cands .nome')).toHaveText(['Primeiro'])
  await expect(falta).toBeVisible()
  await expect(page.getByRole('progressbar')).toHaveText('Procurando, 80%')
  await conferirLarguras(page)
  await page.setViewportSize({ width: 1280, height: 800 })
  // O fim da busca não para o trecho que está tocando nem tira o foco de onde está.
  const ouvir = page.getByRole('button', { name: 'Ouvir o trecho' })
  await ouvir.click()
  await chamar('acabar')
  await expect(page.getByRole('progressbar')).toHaveCount(0)
  await expect(ouvir).toBeFocused()
  await expect.poll(() => posicao(page)).toBeCloseTo(2.6, 1)
  await chamar('comparar')
  await expect(page.locator('.cands li')).toHaveCount(5)
  await expect(falta).toHaveCount(0)
})

test('desfazer durante a busca não duplica nem deixa o som como decidido', async ({ page }) => {
  await trocarModulo(
    page,
    '/src/busca/ligada.ts',
    buscaFalsa(`
      aoAchar([som('Apito', 2, 'talvez')])
      await esperar('seguir')
      aoAchar([som('Apito', 2, 'talvez'), som('Sino', 4, 'talvez')])
      await esperar('acabar')`),
  )
  await page.goto('/')
  await abrirVideo(page, video('com-som.mp4'))
  const chamar = (nome: string) =>
    page.evaluate((n) => (window as unknown as Record<string, () => void>)[n]!(), nome)
  const linhas = page.locator(SONS)
  const desfazer = page.getByRole('button', { name: 'Desfazer' })

  await escolher(page, 'Apito')
  await page.getByRole('button', { name: 'É este: Apito' }).click()
  await desfazer.click()
  await expect(linhas).toHaveText(['0:02 Talvez Apito'])

  // A busca avisa entre a escolha e o "Desfazer": o que ela achou no lugar da marca volta.
  await arrastar(page, 3.9, 4.6, 6)
  await page.getByRole('button', { name: 'É este: Parecido 0' }).click()
  await chamar('seguir')
  await expect(linhas).toHaveText(['0:02 Talvez Apito', '0:03 Parecido 0'])
  await desfazer.click()
  await expect(linhas).toHaveText(['0:02 Talvez Apito', '0:04 Talvez Sino'])

  await escolher(page, 'Apito')
  await page.getByRole('button', { name: 'É este: Apito' }).click()
  await desfazer.click()
  await chamar('acabar')
  await expect(page.getByRole('progressbar')).toHaveCount(0)
  await expect(linhas).toHaveText(['0:02 Talvez Apito', '0:04 Talvez Sino'])
})

test('confirmar todas durante a busca: "Desfazer" devolve todas, com o que ela achou depois', async ({
  page,
}) => {
  await trocarModulo(
    page,
    '/src/busca/ligada.ts',
    buscaFalsa(`
      const apito = (id, t) => ({ ...som('Apito', t, 'talvez'), id })
      aoAchar([apito('a', 1), apito('b', 2.5), apito('c', 4)])
      await esperar('seguir')
      aoAchar([apito('a', 1), apito('b', 2.5), som('Sino', 4.1, 'talvez'), som('Buzina', 5)])
      await esperar('acabar')`),
  )
  await page.goto('/')
  await abrirVideo(page, video('com-som.mp4'))
  const chamar = (nome: string) =>
    page.evaluate((n) => (window as unknown as Record<string, () => void>)[n]!(), nome)
  const linhas = page.locator(SONS)
  await escolher(page, 'Apito')
  await page.getByRole('button', { name: 'É este nas 3 vezes: Apito' }).click()
  await chamar('seguir')
  await expect(linhas).toHaveText([/^3× Apito/, '0:05 Buzina'])
  await page.getByRole('button', { name: 'Desfazer' }).click()
  const deAgora = ['0:01 Talvez Apito', '0:02 Talvez Apito', '0:04 Talvez Sino', '0:05 Buzina']
  await expect(linhas).toHaveText(deAgora)
  await chamar('acabar')
  await expect(page.getByRole('progressbar')).toHaveCount(0)
  await expect(linhas).toHaveText(deAgora)
})

test('"Desfazer" depois de abrir outro vídeo não mexe no novo', async ({ page }) => {
  await trocarModulo(
    page,
    '/src/busca/ligada.ts',
    buscaFalsa(`
      window.vez = (window.vez ?? 0) + 1
      aoAchar([som('Do video ' + window.vez, 2, 'talvez')])`),
  )
  await page.goto('/')
  await abrirVideo(page, video('com-som.mp4'))
  // Confirmado, o som voltaria mesmo por cima da lista da busca do vídeo novo.
  await page.getByRole('button', { name: 'É este: Do video 1' }).click()
  await page.getByRole('button', { name: 'Não é Do video 1, ver parecidos' }).click()
  await page.getByRole('button', { name: 'Tirar da lista' }).click()
  await page.getByRole('button', { name: 'Novo vídeo' }).click()
  await abrirVideo(page, video('com-som.webm'))
  const linhas = page.locator(SONS)
  await expect(linhas).toHaveText(['0:02 Talvez Do video 2'])
  await page.getByRole('button', { name: 'Desfazer' }).click()
  await expect(page.getByRole('button', { name: 'Desfazer' })).toHaveCount(0)
  await expect(linhas).toHaveText(['0:02 Talvez Do video 2'])
})

test('tirar o último som de uma busca que falhou leva o foco ao "Tentar de novo"', async ({
  page,
}) => {
  await trocarModulo(
    page,
    '/src/busca/ligada.ts',
    buscaFalsa(`
      aoAchar([som('Apito', 2)])
      throw new Error('parou')`),
  )
  await page.goto('/')
  await abrirVideo(page, video('com-som.mp4'))
  await page.getByRole('button', { name: 'Não é Apito, ver parecidos' }).click()
  await page.getByRole('button', { name: 'Tirar da lista' }).click()
  await expect(page.getByRole('button', { name: 'Tentar de novo' })).toBeFocused()
})

test('se a busca troca o som confirmado, "Desfazer" leva o foco ao som que ficou', async ({
  page,
}) => {
  await trocarModulo(
    page,
    '/src/busca/ligada.ts',
    buscaFalsa(`
      aoAchar([som('Apito', 2, 'talvez')])
      await esperar('seguir')
      aoAchar([som('Buzina', 2.05)])
      await esperar('acabar')`),
  )
  await page.goto('/')
  await abrirVideo(page, video('com-som.mp4'))
  await escolher(page, 'Apito')
  await page.getByRole('button', { name: 'É este: Apito' }).press('Enter')
  await page.evaluate(() => (window as unknown as { seguir(): void }).seguir())
  await page.getByRole('button', { name: 'Desfazer' }).press('Enter')
  const linhas = page.locator(SONS)
  await expect(linhas).toHaveText(['0:02 Buzina'])
  await expect(linhas).toBeFocused()
})

for (const [saida, sair] of [
  ['voltar do navegador', (page: Page) => page.goBack()],
  ['cancelar', (page: Page) => page.getByRole('button', { name: 'Cancelar' }).click()],
] as const)
  test(`${saida} no meio larga a busca, e nada dela aparece no vídeo seguinte`, async ({
    page,
  }) => {
    await trocarModulo(
      page,
      '/src/busca/ligada.ts',
      buscaFalsa(`
        window.sinais = [...(window.sinais ?? []), sinal]
        const vez = window.sinais.length
        if (vez === 1) await esperar('seguir')
        aoAchar([som('Do video ' + vez, 2)])`),
    )
    await page.goto('/')
    await abrirVideo(page, video('com-som.mp4'))
    await expect(page.getByRole('progressbar', { name: 'Procurando os sons' })).toBeVisible()
    await sair(page)
    await expect(page.getByRole('heading', { name: 'Qual é o nome daquele som?' })).toBeVisible()
    const cancelada = () =>
      page.evaluate(
        () => (window as unknown as { sinais: AbortSignal[] }).sinais.map((s) => s.aborted)[0],
      )
    await expect.poll(cancelada).toBe(true)
    await abrirVideo(page, video('com-som.webm'))
    await expect(page.locator(SONS)).toHaveText(['0:02 Do video 2'])
    await page.evaluate(() => (window as unknown as { seguir(): void }).seguir())
    await expect(page.locator(SONS)).toHaveText(['0:02 Do video 2'])
  })

test('nenhum som achado', async ({ page }) => {
  await trocarModulo(page, '/src/busca/ligada.ts', buscaFalsa(''))
  await page.goto('/')
  await abrirVideo(page, video('com-som.mp4'))
  await expect(page.getByRole('heading', { name: 'Nenhum som do catálogo aqui' })).toBeVisible()
  await conferirLarguras(page)
})

test('25 sons em 60 segundos continuam legíveis e clicáveis', async ({ page }) => {
  await abrirConhecido(page, UM_MINUTO)
  await expect(page.locator(SONS)).toHaveCount(25)
  await conferirLarguras(page)
  for (const tamanho of LARGURAS) {
    await mudarTamanho(page, tamanho)
    const cobertos = await page.evaluate(() =>
      [...document.querySelectorAll('[data-som]')]
        .filter((el) => {
          el.scrollIntoView({ block: 'center' })
          const r = el.getBoundingClientRect()
          const x = r.x + Math.min(20, r.width / 2)
          return !el.contains(document.elementFromPoint(x, r.y + r.height / 2))
        })
        .map((el) => el.ariaLabel),
    )
    expect(cobertos).toEqual([])
  }
})

test('o aviso não tapa a lupa nem o último som', async ({ page }) => {
  await abrirConhecido(page, UM_MINUTO)
  await page.getByRole('button', { name: /^Não é/ }).click()
  await page.getByRole('button', { name: 'Tirar da lista' }).click()
  await page.locator('.aviso').hover()
  for (const tamanho of LARGURAS) {
    await mudarTamanho(page, tamanho)
    await page.locator(SONS).last().scrollIntoViewIfNeeded()
    const chao = await page
      .locator('.aviso')
      .evaluate((aviso) => aviso.getBoundingClientRect().bottom)
    for (const outro of [page.locator('.lupa'), page.locator(SONS).last()])
      expect((await outro.boundingBox())!.y, `${tamanho.width} px`).toBeGreaterThanOrEqual(chao)
  }
})

test('apertar um som durante a busca só escolhe, e a escolha fica no fim dela', async ({
  page,
}) => {
  await trocarModulo(
    page,
    '/src/busca/ligada.ts',
    buscaFalsa(`
      aoAchar([som('Apito', 1), som('Buzina', 2), som('Sino', 4)])
      await esperar('acabar')`),
  )
  await page.goto('/')
  await abrirVideo(page, video('com-som.mp4'))
  await escolher(page, 'Buzina')
  const atual = page.locator('.item.atual')
  await expect(atual).toHaveText('0:02 Buzina')
  expect(await page.locator('video').evaluate((v: HTMLVideoElement) => v.paused)).toBe(true)
  await page.evaluate(() => (window as unknown as { acabar(): void }).acabar())
  await expect(page.getByRole('progressbar')).toHaveCount(0)
  await expect(atual).toHaveText('0:02 Buzina')

  // Tirar o escolhido passa a vez ao seguinte, e não ao que estava tocando.
  await page.getByRole('button', { name: 'Não é Buzina, ver parecidos' }).click()
  await page.getByRole('button', { name: 'Tirar da lista' }).click()
  await expect(atual).toHaveText('0:04 Sino')
})
