import { readFileSync } from 'node:fs'
import type { Page } from '@playwright/test'
import { expect, test } from '@playwright/test'
import { abrirConhecido, conferirLarguras, escolher, SONS } from '../../apoio/tela.ts'

const itens = '.grupo li'
const meusSons = (page: Page) => page.getByRole('button', { name: /^Meus sons/ }).click()
const abrirLista = (page: Page, conteudo: string, name = 'lista.json') =>
  page
    .locator('[data-lista]')
    .setInputFiles({ name, mimeType: 'application/json', buffer: Buffer.from(conteudo) })
const guardado = (page: Page) => page.evaluate(() => localStorage.getItem('meus-sons'))
const som = (n: number, pagina = `https://exemplo.com/${n}`) => ({
  nome: `Som ${n}`,
  pagina,
  video: 'outro.mp4',
  miniatura: null,
})
const lista = (sons: unknown[], versao = 1) =>
  JSON.stringify({ formato: 'lista-de-sons', versao, sons })

async function salvarTres(page: Page) {
  await abrirConhecido(page)
  for (const nome of ['Metal pipe clang', 'bonk meme', 'FAAAH']) {
    await escolher(page, nome)
    await page.getByRole('button', { name: `Salvar ${nome}` }).click()
  }
  await meusSons(page)
  await expect(page.locator('.grupo img')).toHaveCount(3)
}

test('nada salvo ainda', async ({ page }) => {
  await page.goto('/#meus-sons')
  await expect(page.getByRole('heading', { name: 'Nada salvo ainda' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Baixar a lista' })).toHaveCount(0)
  await conferirLarguras(page)
  await page.getByRole('button', { name: 'Escolher um vídeo' }).click()
  await expect(page.locator('#arquivo')).toBeAttached()
})

test('continua lá depois de recarregar, com a miniatura; buscar, tirar e desfazer', async ({
  page,
}) => {
  await salvarTres(page)
  await page.reload()
  await expect(page.locator(itens)).toHaveCount(3)
  const tamanhos = await page
    .locator('.grupo img')
    .evaluateAll((l) =>
      l.map((i) => [(i as HTMLImageElement).naturalWidth, (i as HTMLImageElement).naturalHeight]),
    )
  expect(tamanhos).toEqual(Array(3).fill([80, 112]))
  await conferirLarguras(page)

  await page.getByRole('searchbox').fill('fáááh')
  await expect(page.locator(itens)).toHaveCount(1)
  await page.getByRole('searchbox').fill('zzz')
  await page.getByRole('button', { name: 'Limpar a busca' }).click()
  await page.locator(itens, { hasText: 'bonk meme' }).click()
  await page.getByRole('button', { name: 'Salvar bonk meme' }).click()
  await expect(page.locator(itens)).toHaveCount(2)
  await page.getByRole('button', { name: 'Desfazer' }).click()
  await expect(page.locator(`${itens} .nome`)).toHaveText([
    'FAAAH',
    'bonk meme',
    'Metal pipe clang',
  ])
})

test('uma lista de antes abre igual: cor do tom, e neutra em som desconhecido', async ({
  page,
}) => {
  const deAntes = lista([
    { ...som(1), nome: 'FAAAH', pagina: 'https://www.myinstants.com/pt/instant/faaah-63455/' },
    som(2),
    som(3),
  ])
  await page.goto('/')
  await page.evaluate((l) => localStorage.setItem('meus-sons', l), deAntes)
  const pedidos: string[] = []
  page.on('request', (r) => pedidos.push(r.url()))
  await page.reload()
  await meusSons(page)
  await expect(page.locator('.tom-2', { hasText: 'FAAAH' })).toHaveCount(1)
  await expect(page.locator('li.tom-neutro')).toHaveCount(2)
  expect(pedidos.filter((u) => /qcat|wasm/.test(u)), 'a cor não traz a busca').toEqual([])
  expect(await guardado(page)).toBe(deAntes)

  // Apertar escolhe; tirar o escolhido passa a vez a quem fica no lugar.
  const painel = page.locator('.painel-do-som')
  await expect(painel).toContainText('FAAAH')
  await page.locator(itens, { hasText: 'Som 2' }).click()
  await page.getByRole('button', { name: 'Copiar nome: Som 2' }).click()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('Som 2')
  await page.getByRole('button', { name: 'Salvar Som 2' }).click()
  await expect(painel).toContainText('Som 3')
  await page.getByRole('button', { name: 'Desfazer' }).click()
  await expect(painel).toContainText('Som 2')
})

test('sem o arquivo dos tons, tudo fica neutro, e a tela seguinte tenta de novo', async ({
  page,
}) => {
  let pedidos = 0
  await page.route('**/tons-*.bin', (rota) => (pedidos++ ? rota.continue() : rota.abort()))
  await abrirConhecido(page)
  await expect(page.locator('.mesa .tom-neutro')).toHaveCount(10)
  await page.getByRole('button', { name: 'Salvar Metal pipe clang' }).click()
  await meusSons(page)
  await expect(page.locator('li.tom-4', { hasText: 'Metal pipe clang' })).toHaveCount(1)
})

test('no celular, um aviso de nome comprido não tapa o último botão', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  const nome = 'Umsomdenomeenormesemnenhumespaco com um nome bem comprido mesmo'
  const sons = [{ ...som(0), nome }, ...Array.from({ length: 12 }, (_, i) => som(i + 1))]
  await page.goto('/')
  await page.evaluate((l) => localStorage.setItem('meus-sons', l), lista(sons))
  await page.reload()
  await meusSons(page)
  await page.getByRole('button', { name: `Salvar ${nome}` }).click()
  const aviso = page.locator('.aviso')
  await expect(aviso).toContainText('Tirado dos salvos')
  await page.locator(itens).last().click()
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight))
  const ultimo = (await page.locator(itens).last().boundingBox())!
  expect(ultimo.y + ultimo.height).toBeLessThan((await aviso.boundingBox())!.y)

  // O lugar do aviso e o do painel somem com eles.
  await page.getByRole('button', { name: 'Desfazer' }).click()
  await expect(aviso).toHaveCount(0)
  await page.getByRole('button', { name: 'Novo vídeo' }).click()
  const sobrou = await page.evaluate(() => document.documentElement.getAttribute('style'))
  expect(sobrou || null).toBeNull()
})

test('voltar ao vídeo mantém o resultado', async ({ page }) => {
  await salvarTres(page)
  await page.getByRole('button', { name: 'Voltar ao vídeo' }).click()
  await expect(page.locator(SONS)).toHaveCount(10)
  await page.goBack()
  await expect(page.locator(itens)).toHaveCount(3)
  await page.goBack()
  await expect(page.locator(SONS)).toHaveCount(10)
})

test('baixar, limpar o navegador e abrir traz tudo; abrir de novo não repete', async ({ page }) => {
  await salvarTres(page)
  const baixado = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Baixar a lista' }).click()
  const arquivo = await baixado
  expect(arquivo.suggestedFilename()).toMatch(/^meus-sons-\d{4}-\d\d-\d\d\.json$/)
  const conteudo = readFileSync(await arquivo.path(), 'utf8')
  const antes = await guardado(page)

  await page.evaluate(() => localStorage.clear())
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Nada salvo ainda' })).toBeVisible()
  await abrirLista(page, conteudo)
  await expect(page.locator('.grupo img')).toHaveCount(3)
  expect(await guardado(page)).toBe(antes)

  await abrirLista(page, conteudo)
  await expect(page.getByText('Você já tinha todos os sons desse arquivo').first()).toBeVisible()
  await expect(page.locator(itens)).toHaveCount(3)
  await abrirLista(page, lista([som(1)]))
  await expect(page.locator(itens)).toHaveCount(4)
})

const RUINS: [string, string, string][] = [
  ['estragado', '{"formato":"lista-de', 'não é uma lista de sons ou está estragado'],
  ['de outra versão', lista([som(1)], 2), 'foi salvo por uma versão diferente'],
  ['grande demais', ' '.repeat(16 * 1024 * 1024 + 1), 'é grande demais'],
  [
    'com link javascript:',
    lista([som(1), som(2, 'javascript:alert(1)')]),
    'não é uma lista de sons',
  ],
]
test('arquivo ruim dá mensagem clara e não mexe na lista', async ({ page }) => {
  await page.goto('/')
  await page.evaluate((l) => localStorage.setItem('meus-sons', l), lista([som(7)]))
  await page.reload()
  await meusSons(page)
  const antes = await guardado(page)
  for (const [caso, conteudo, mensagem] of RUINS) {
    await abrirLista(page, conteudo, `${caso}.json`)
    await expect(page.getByRole('alert')).toContainText(`${caso}.json ${mensagem}`)
    expect(await guardado(page), caso).toBe(antes)
  }
  await conferirLarguras(page)
  await abrirLista(page, lista(Array.from({ length: 5000 }, (_, i) => som(i + 100))))
  await expect(page.getByRole('alert')).toContainText('a lista passaria de 5000 sons')
  expect(await guardado(page)).toBe(antes)
  await expect(page.locator(itens)).toHaveCount(1)
})

test('tirar pelo teclado leva a "Desfazer", que espera a pessoa e fecha com Esc', async ({
  page,
}) => {
  await page.clock.install()
  await salvarTres(page)
  await page.getByRole('button', { name: 'Salvar FAAAH' }).press('Enter')
  await expect(page.locator(itens)).toHaveCount(2)
  const desfazer = page.getByRole('button', { name: 'Desfazer' })
  await expect(desfazer).toBeFocused()
  await page.clock.fastForward(10_000)
  await expect(desfazer).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.locator(itens)).toHaveCount(3)

  await page.getByRole('button', { name: 'Salvar FAAAH' }).press('Enter')
  await expect(desfazer).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(desfazer).toHaveCount(0)
  await expect(page.locator('main')).toBeFocused()
  await expect(page.locator(itens)).toHaveCount(2)
})

test('o que outra aba salva aparece nesta', async ({ page, context }) => {
  await page.goto('/#meus-sons')
  const outra = await context.newPage()
  await outra.goto('/')
  await outra.evaluate((l) => localStorage.setItem('meus-sons', l), lista([som(1)]))
  await expect(page.locator(itens)).toHaveCount(1)
})

test('sem espaço para a miniatura, o som fica e a tela avisa', async ({ page }) => {
  await page.addInitScript(() => {
    const guardar = Storage.prototype.setItem
    Storage.prototype.setItem = function (chave, valor) {
      if (valor.includes('data:image')) throw new DOMException('cheio', 'QuotaExceededError')
      guardar.call(this, chave, valor)
    }
  })
  await abrirConhecido(page)
  await escolher(page, 'FAAAH')
  await page.getByRole('button', { name: 'Salvar FAAAH' }).click()
  await expect(page.locator('.aviso')).toContainText('sem a miniatura')
  await page.reload()
  await meusSons(page)
  await expect(page.locator(itens)).toHaveCount(1)
})

test('se o navegador recusar guardar, a tela avisa, e a miniatura vai na lista baixada', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('cheio', 'QuotaExceededError')
    }
  })
  await abrirConhecido(page)
  await escolher(page, 'FAAAH')
  await page.getByRole('button', { name: 'Salvar FAAAH' }).click()
  await expect(page.locator('.aviso')).toContainText('O navegador não deixou guardar')
  await meusSons(page)
  await expect(page.locator('.grupo img')).toHaveCount(1)
  await expect(page.locator('.aviso')).toContainText('O navegador não deixou guardar')
  const baixado = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Baixar a lista' }).click()
  const conteudo = readFileSync(await (await baixado).path(), 'utf8')
  expect(conteudo).toContain('data:image/jpeg')
})
