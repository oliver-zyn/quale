import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, test } from '@playwright/test'
import type { ClipeFalso } from '../../apoio/premiere.ts'
import { abrirPainel, PremiereFalso } from '../../apoio/premiere.ts'

// Sons aos 3, aos 9, aos 16 ("Talvez") e aos 22 s.
const VIDEO = 'testes/videos/quatro-sons.mp4'
/**
 * Sem os primeiros 6 s do arquivo, e longe do começo da linha do tempo. Congelado: os testes que caem no
 * mesmo processo dividem este objeto, e um que o mudasse deslocaria os marcadores dos outros.
 */
const CORTADO: Readonly<ClipeFalso> = Object.freeze({
  arquivo: VIDEO,
  inicio: 100,
  fim: 122,
  entrada: 6,
  saida: 28,
})

const botao = (page: Page, nome: string | RegExp) => page.getByRole('button', { name: nome })
const recado = (page: Page) => page.getByRole('status')
const procurar = async (page: Page) => {
  await botao(page, /^Procurar/).click()
  await expect(page.locator('.resumo')).toBeVisible({ timeout: 15_000 })
}
const segundos = (p: PremiereFalso) => p.marcadores.map((m) => m.segundo).toSorted((a, b) => a - b)
/** O começo de um som é achado com erro de centésimos. */
function expectPerto(achados: number[], esperados: number[]) {
  expect(achados).toHaveLength(esperados.length)
  esperados.forEach((s, i) => expect(Math.abs(achados[i]! - s)).toBeLessThan(0.1))
}

let defeitos: string[]
test.beforeEach(({ page }) => {
  defeitos = []
  page.on('pageerror', (e) => defeitos.push(String(e)))
  page.on('console', (m) => m.type() === 'error' && defeitos.push(m.text()))
  page.on('request', (r) => /^(https?|wss?):/.test(r.url()) && defeitos.push(r.url()))
})
// Nenhum teste pode fazer pedido de rede nem deixar erro para trás.
test.afterEach(() => expect(defeitos).toEqual([]))

test('do clipe cortado aos marcadores, sem repetir e sem tocar nos da pessoa', async ({ page }) => {
  const premiere = new PremiereFalso(CORTADO)
  premiere.marcar(103, 'Cha Ching Register', 'meu')
  premiere.marcar(50, 'Ideia')
  const daPessoa = structuredClone(premiere.marcadores)
  await abrirPainel(page, premiere)
  await procurar(page)

  await expect(page.locator('.resumo')).toHaveText(
    '3 sons neste clipe, 1 com “Talvez”. Há mais 1 no arquivo, fora do pedaço que o clipe usa.',
  )
  const caixas = page.getByRole('checkbox')
  await expect(caixas).toHaveCount(3)
  await expect(caixas.nth(0)).toBeChecked()
  await expect(caixas.nth(1)).not.toBeChecked()
  await expect(caixas.nth(1)).toHaveAccessibleName(/^Marcar Dun Dun Dun, em 1:50,\d, talvez$/)
  await expect(caixas.nth(2)).toBeChecked()
  await expect(page.locator('footer')).toContainText('O Ctrl+Z não tira os marcadores')
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])

  await botao(page, 'Criar 2 marcadores').click()
  await expect(recado(page)).toHaveText('2 marcadores criados.')
  await caixas.nth(1).check()
  await botao(page, 'Criar 3 marcadores').click()
  await expect(recado(page)).toHaveText('1 marcador criado. 2 já existiam.')
  await procurar(page)
  await botao(page, 'Criar 2 marcadores').click()
  await expect(recado(page)).toHaveText('Nenhum marcador novo. 2 já existiam.')

  const nossos = premiere.marcadores.filter((m) => m.comentario.includes('Qualé'))
  expectPerto(
    nossos.map((m) => m.segundo).toSorted((a, b) => a - b),
    [103, 110, 116],
  )
  const talvez = nossos.find((m) => m.nome === 'Dun Dun Dun')!
  expect(talvez).toMatchObject({ cor: 3, link: 'https://soundbible.com/1623-Dun-Dun-Dun.html' })
  expect(talvez.comentario).toContain('https://soundbible.com/1623-Dun-Dun-Dun.html')
  expect(nossos.filter((m) => m.cor === 0).map((m) => m.nome)).toHaveLength(2)
  // Uma cor mudada ficaria na frente da última edição da pessoa.
  expect(premiere.historico).toEqual([])

  await botao(page, 'Tirar os marcadores do Qualé').click()
  await expect(recado(page)).toHaveText('3 marcadores do Qualé tirados desta sequência.')
  expect(premiere.marcadores).toEqual(daPessoa)
  await botao(page, 'Tirar os marcadores do Qualé').click()
  await expect(recado(page)).toHaveText('Não há marcadores do Qualé nesta sequência.')
})

test('o clipe acelerado tem os marcadores no tempo da linha', async ({ page }) => {
  const rapido = { ...CORTADO, fim: 111, entrada: 3, saida: 14, velocidade: 2 }
  const lento = { ...CORTADO, fim: 144, entrada: 12, saida: 56, velocidade: 0.5 }
  const premiere = new PremiereFalso(rapido, lento)
  premiere.selecao = [lento]
  await abrirPainel(page, premiere)
  await procurar(page)
  await expect(page.locator('main')).toContainText('Este clipe está em câmera lenta')

  // Outro pedaço do mesmo arquivo não é lido de novo.
  const { leituras } = premiere
  premiere.selecao = [rapido]
  await procurar(page)
  await expect(page.locator('main')).not.toContainText('câmera lenta')
  expect(premiere.leituras).toBe(leituras)
  await botao(page, 'Criar 2 marcadores').click()
  await expect(recado(page)).toHaveText('2 marcadores criados.')
  expectPerto(segundos(premiere), [101.5, 108])
})

test('o clipe que mudou depois da busca vale onde está agora', async ({ page }) => {
  const premiere = new PremiereFalso(CORTADO)
  await abrirPainel(page, premiere)
  await procurar(page)
  await botao(page, 'Criar 2 marcadores').click()
  await expect(recado(page)).toHaveText('2 marcadores criados.')

  // Andou 2 s, e a pessoa já selecionou outra coisa.
  premiere.clipes = [{ ...CORTADO, inicio: 102, fim: 124 }]
  premiere.selecao = []
  await botao(page, 'Criar 2 marcadores').click()
  await expect(recado(page)).toContainText(
    '2 marcadores criados. Há 2 marcadores do Qualé no lugar antigo do clipe.',
  )
  expectPerto(segundos(premiere), [103, 105, 116, 118])

  premiere.clipes = []
  await botao(page, 'Criar 2 marcadores').click()
  await expect(recado(page)).toContainText('O clipe saiu da linha do tempo.')
  premiere.sequencia = 'outra'
  await botao(page, 'Criar 2 marcadores').click()
  await expect(recado(page)).toContainText('A sequência aberta agora é outra.')
  expect(premiere.marcadores).toHaveLength(4)
})

test('a agulha vai até o som, e a página abre no navegador', async ({ page }) => {
  const premiere = new PremiereFalso(CORTADO)
  await abrirPainel(page, premiere)
  await procurar(page)
  await botao(page, /^1:56,\d Sad Trombone$/).click()
  await expect.poll(() => Math.abs(premiere.agulha - 116)).toBeLessThan(0.1)
  await botao(page, 'Abrir a página de Sad Trombone').click()
  expect(await page.evaluate(() => window.abertos)).toEqual([
    'https://soundbible.com/1830-Sad-Trombone.html',
  ])
})

test('dois cliques seguidos criam uma vez, e o que o Premiere recusa é dito', async ({ page }) => {
  const premiere = new PremiereFalso(CORTADO)
  await abrirPainel(page, premiere)
  await procurar(page)
  premiere.aceita = 1
  await botao(page, 'Criar 2 marcadores').dblclick()
  await expect(recado(page)).toHaveText('1 marcador criado. O Premiere recusou 1. Tente de novo.')
  premiere.aceita = Infinity
  await botao(page, 'Criar 2 marcadores').evaluate((b: HTMLButtonElement) => {
    b.click()
    b.click()
  })
  await expect(recado(page)).toHaveText('1 marcador criado. 1 já existia.')
  expect(premiere.marcadores).toHaveLength(2)
})

test('se o Premiere falha no primeiro pedido, o seguinte funciona', async ({ page }) => {
  const premiere = new PremiereFalso(CORTADO)
  // As duas instalações, cada uma com o pedido que a confere.
  premiere.falhas = 4
  await abrirPainel(page, premiere)
  await botao(page, 'Tirar os marcadores do Qualé').click()
  await expect(recado(page)).toContainText('Algo deu errado.')
  const motivo = page.getByRole('textbox', { name: 'Motivo do erro' })
  await expect(motivo).toHaveValue(/Etapa: Tirando os marcadores…\n.*"EvalScript error."/)
  await botao(page, 'Copiar o motivo').click()
  await expect(botao(page, 'Motivo copiado')).toBeVisible()
  expect(await motivo.inputValue()).not.toMatch(/file:|[a-z]:[\\/]/i)
  await botao(page, 'Tirar os marcadores do Qualé').click()
  await expect(recado(page)).toHaveText('Não há marcadores do Qualé nesta sequência.')
})

test('se outro painel troca ou apaga as funções, elas voltam sozinhas', async ({ page }) => {
  const premiere = new PremiereFalso(CORTADO)
  await abrirPainel(page, premiere)
  await procurar(page)
  const criar = botao(page, 'Criar 2 marcadores')
  const estragos = [
    '$.global.comOliverzynQuale = undefined',
    '$.global.comOliverzynQuale = { chamar: function () { return \'{"versao":"1","valor":7}\' } }',
    '$.global.comOliverzynQuale = { chamar: function () { return "null" } }',
  ]
  for (const [i, estrago] of estragos.entries()) {
    expect(premiere.rodar(estrago)).not.toBe('EvalScript error.')
    await criar.click()
    await expect(recado(page)).toHaveText(
      i ? 'Nenhum marcador novo. 2 já existiam.' : '2 marcadores criados.',
    )
  }
  expect(premiere.marcadores).toHaveLength(2)
})

test('sem o nodeId, o clipe é achado pelo lugar', async ({ page }) => {
  const premiere = new PremiereFalso({ ...CORTADO, inicio: 300, fim: 322 }, CORTADO)
  premiere.selecao = [premiere.clipes[1]!]
  premiere.comId = false
  await abrirPainel(page, premiere)
  await procurar(page)
  await botao(page, 'Criar 2 marcadores').click()
  await expect(recado(page)).toHaveText('2 marcadores criados.')
  expectPerto(segundos(premiere), [103, 116])
})

test('mostra o andamento e deixa cancelar', async ({ page }) => {
  const meiaHora = { arquivo: 'testes/videos/meia-hora.mp4', inicio: 0, fim: 1799 }
  const premiere = new PremiereFalso({ ...meiaHora, entrada: 0, saida: 1799 })
  await abrirPainel(page, premiere)
  await botao(page, 'Procurar sons').click()
  const andamento = page.getByRole('progressbar', { name: 'Lendo o som do clipe' })
  await expect
    .poll(() => andamento.evaluate((p: HTMLProgressElement) => p.value))
    .toBeGreaterThan(0)
  await botao(page, 'Cancelar').click()
  await expect(recado(page)).toHaveText('Busca cancelada.')
  await expect(page.getByRole('progressbar')).toHaveCount(0)

  premiere.selecao = premiere.clipes = [CORTADO]
  await procurar(page)
  await expect(page.getByRole('checkbox')).toHaveCount(3)
  await page.getByRole('checkbox').nth(0).uncheck()
  await page.getByRole('checkbox').nth(2).uncheck()
  await expect(botao(page, 'Marque os sons na lista para criar')).toBeDisabled()
})

test('diz o que fazer com o que não dá para procurar', async ({ page }) => {
  const premiere = new PremiereFalso()
  await abrirPainel(page, premiere, (caminho) =>
    caminho.includes('dez-sons') ? 2 * 1024 ** 3 + 1 : undefined,
  )
  const com = (muda: Partial<ClipeFalso>) => [{ ...CORTADO, ...muda }]
  const inteiro = (arquivo: string) => com({ arquivo: `testes/videos/${arquivo}` })
  const casos: [ClipeFalso[], string][] = [
    [[], 'Selecione um clipe na linha do tempo'],
    [[CORTADO, { ...CORTADO, inicio: 200, fim: 222 }], 'Há mais de um clipe selecionado.'],
    [com({ tipo: 'titulo' }), 'não tem um arquivo de vídeo'],
    [com({ tipo: 'sumido' }), 'não tem um arquivo de vídeo'],
    [com({ tipo: 'sequencia' }), 'Este clipe é uma sequência.'],
    [com({ tipo: 'multicamera' }), 'multicâmera ou mesclado'],
    [com({ tipo: 'mesclado' }), 'multicâmera ou mesclado'],
    [com({ invertido: true }), 'Este clipe está invertido'],
    [com({ fim: 111, velocidade: 2 }), 'com a velocidade deste clipe'],
    [inteiro('sem-audio.mp4'), 'Este clipe não tem som.'],
    [inteiro('audio-desconhecido.mov'), 'Não dá para ler o som deste arquivo.'],
    [inteiro('gerar.sh'), 'não é MP4, MOV nem WebM'],
    [inteiro('nao-existe.mp4'), 'O arquivo do clipe não abriu.'],
    [inteiro('mais-de-meia-hora.mp4'), 'passa de 30 minutos'],
    [inteiro('dez-sons.mp4'), 'passa de 2 GB'],
  ]
  for (const [clipes, frase] of casos) {
    premiere.selecao = premiere.clipes = clipes
    await botao(page, 'Procurar sons').click()
    await expect(recado(page)).toContainText(frase)
  }
  premiere.sequencia = null
  await botao(page, 'Procurar sons').click()
  await expect(recado(page)).toContainText('Abra uma sequência')
  await botao(page, 'Tirar os marcadores do Qualé').click()
  await expect(recado(page)).toContainText('Abra uma sequência')
})
