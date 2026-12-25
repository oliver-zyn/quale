import type { Page } from '@playwright/test'
import { expect, test } from '@playwright/test'
import {
  abrirExemplo,
  abrirVideo,
  conferirLarguras,
  LARGURAS,
  mudarTamanho,
  video,
} from '../../apoio/tela.ts'

/** Troca um módulo do site por outro, antes de abrir a página. */
const trocarModulo = (page: Page, modulo: string, codigo: string) =>
  page.route(`**${modulo}*`, (rota) =>
    rota.fulfill({ contentType: 'text/javascript', body: codigo }),
  )

const buscaFalsa = (procurar: string) => `
  export const FRASE_SEM_BUSCA = 'não devia aparecer'
  export const BUSCA = {
    async procurar(audio, { sinal, aoAndar, aoAchar }) { ${procurar} },
    async candidatos(audio, trecho) {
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
      const pico = audio.amostras.findIndex((v) => Math.abs(v) > 0.3) / audio.taxa
      aoAndar(0.5)
      aoAchar({ nome: 'Depois', pagina: 'https://a.b/depois', instante: 4, certeza: 'talvez' })
      aoAchar({ nome: 'Apito', pagina: 'https://a.b/apito', instante: pico, certeza: 'certo' })
      aoAchar({ nome: 'Ruim', pagina: 'javascript:alert(1)', instante: 1, certeza: 'certo' })`),
  )
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Qual é o nome daquele som?' })).toBeVisible()
  await expect(page.getByText('não devia aparecer')).toHaveCount(0)
  await abrirVideo(page, video('com-som.mp4'))
  // O instante sai do áudio entregue à busca: a taxa e o começo estão certos.
  await expect(page.locator('.linhas .vai')).toHaveText(['0:02,0 Apito', '0:04,0 Talvez Depois'])
  await expect(page.getByText('não devia aparecer')).toHaveCount(0)

  await page.getByRole('button', { name: 'Salvar Apito' }).click()
  await page.keyboard.press('m')
  await expect(page.locator('.cands li')).toHaveCount(5)
  await page.getByRole('button', { name: /^Meus sons/ }).click()
  const imagem = page.locator('.grupo img')
  await expect(imagem).toHaveCount(1)
  const cores = await imagem.evaluate((img: HTMLImageElement) => {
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
      const pico = audio.amostras.findIndex((v) => Math.abs(v) > 0.2) / audio.taxa
      aoAchar({ nome: 'Azul', pagina: 'https://a.b/azul', instante: pico, certeza: 'certo' })
      aoAchar({ nome: 'Vermelho', pagina: 'https://a.b/vermelho', instante: 1, certeza: 'certo' })`),
  )
  await page.goto('/')
  await abrirVideo(page, video('canal-direito.mp4'))
  await expect(page.locator('.linhas .vai')).toHaveText(['0:01,0 Vermelho', '0:04,0 Azul'])
  await page.getByRole('button', { name: 'Salvar Vermelho' }).click()
  await page.getByRole('button', { name: 'Salvar Azul' }).click()
  await page.getByRole('button', { name: /^Meus sons/ }).click()
  await expect(page.locator('.grupo img')).toHaveCount(2)
  const cores = await page.locator('.grupo img').evaluateAll((l) =>
    l.map((img) => {
      const c = new OffscreenCanvas(1, 1).getContext('2d')!
      c.drawImage(img as HTMLImageElement, 0, 0, 1, 1)
      const [r, , b] = c.getImageData(0, 0, 1, 1).data
      return r! > b! ? 'vermelho' : 'azul'
    }),
  )
  expect(cores).toEqual(['azul', 'vermelho'])
})

test('trocar de vídeo logo depois de salvar não perde a miniatura', async ({ page }) => {
  await trocarModulo(
    page,
    '/src/busca/ligada.ts',
    buscaFalsa(
      "aoAchar({ nome: 'Apito', pagina: 'https://a.b/apito', instante: 2, certeza: 'certo' })",
    ),
  )
  await page.goto('/')
  await abrirVideo(page, video('com-som.mp4'))
  await page.getByRole('button', { name: 'Salvar Apito' }).click()
  await page.getByRole('button', { name: 'Novo vídeo' }).click()
  await page.getByRole('button', { name: 'Ver com um exemplo' }).click()
  await page.getByRole('button', { name: /^Meus sons/ }).click()
  await expect(page.locator('.grupo img')).toHaveCount(1)
})

test('se o índice do vídeo não puder ser lido, quem decide é o navegador', async ({ page }) => {
  await trocarModulo(
    page,
    '/mediabunny.js',
    `export const [MP4, QTFF, WEBM, MATROSKA] = [1, 2, 3, 4]
    export class BlobSource {}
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
      aoAchar({ nome: 'Apito', pagina: 'https://a.b/apito', instante: 2, certeza: 'certo' })
      throw new Error('parou')`),
  )
  await page.goto('/')
  await abrirVideo(page, video('com-som.mp4'))
  await expect(page.locator('.aviso')).toContainText('A busca parou antes do fim')
  await expect(page.locator('.linhas .vai')).toHaveCount(1)
})

test('nenhum som achado', async ({ page }) => {
  await trocarModulo(page, '/src/busca/ligada.ts', buscaFalsa(''))
  await page.goto('/')
  await abrirVideo(page, video('com-som.mp4'))
  await expect(page.getByRole('heading', { name: 'Nenhum som do catálogo aqui' })).toBeVisible()
  await conferirLarguras(page)
})

test('25 sons em 60 segundos continuam legíveis e clicáveis', async ({ page }) => {
  await trocarModulo(
    page,
    '/src/exemplo/roteiro.ts',
    "export { ROTEIRO } from '/testes/apoio/roteiro-cheio.ts'",
  )
  await abrirExemplo(page)
  await expect(page.locator('.linhas .vai')).toHaveCount(25)
  await conferirLarguras(page)
  for (const tamanho of LARGURAS) {
    await mudarTamanho(page, tamanho)
    const cobertos = await page.evaluate(() =>
      [...document.querySelectorAll('.linha .vai, .linha .acoes .bt')]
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
