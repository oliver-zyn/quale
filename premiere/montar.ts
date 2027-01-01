import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { build, type Plugin } from 'vite'

const AQUI = import.meta.dirname
const SAIDA = join(AQUI, '..', 'dist-premiere', 'prova')
/** O navegador do CEP 12. */
const ALVO = 'chrome99'
const ler = (...caminho: string[]) => readFileSync(join(AQUI, ...caminho), 'utf8')

const WORKER = /new Worker\(new URL\('([^']+)', import\.meta\.url\), \{ type: 'module' \}\)/g
const TRABALHADORES = /\/(trabalhador|leitor)\.ts\b/

/**
 * O painel é um arquivo só, sem servidor: o que o site baixa aqui já vem dentro dele. Os Web Workers
 * viram texto, e o catálogo e o WebAssembly, endereços `data:`.
 */
const tudoDentro = (): Plugin => ({
  name: 'tudo-dentro',
  enforce: 'pre',
  transform(codigo) {
    const nomes: string[] = []
    const trocado = codigo.replace(WORKER, (_, caminho: string) => {
      nomes.push(caminho)
      return `new WorkerDeDentro${nomes.length}()`
    })
    if (!nomes.length) return null
    const importes = nomes.map(
      (caminho, i) =>
        `import WorkerDeDentro${i + 1} from ${JSON.stringify(`${caminho}?worker&inline`)}\n`,
    )
    return { code: importes.join('') + trocado, map: null }
  },
})
const comRemendos = (): Plugin => ({
  name: 'com-remendos',
  enforce: 'pre',
  transform(codigo, id) {
    if (!TRABALHADORES.test(id)) return null
    const remendos = JSON.stringify(join(AQUI, 'remendos.ts').replaceAll('\\', '/'))
    return { code: `import ${remendos}\n${codigo}`, map: null }
  },
})

async function juntar(entrada: string): Promise<string> {
  const r = await build({
    configFile: false,
    root: AQUI,
    logLevel: 'warn',
    publicDir: false,
    plugins: [tudoDentro()],
    worker: { format: 'iife', plugins: () => [comRemendos()] },
    build: {
      write: false,
      target: ALVO,
      assetsInlineLimit: () => true,
      lib: { entry: join(AQUI, entrada), formats: ['iife'], name: 'quale' },
    },
  })
  const saidas = [r].flat().flatMap((s) => ('output' in s ? s.output : []))
  const [unica] = saidas
  if (saidas.length !== 1 || unica?.type !== 'chunk')
    throw new Error(`${entrada} devia virar um arquivo só: ${saidas.map((s) => s.fileName)}`)
  return unica.code
}

// Nenhum endereço de fora: nem por engano o painel consegue mandar o vídeo para algum lugar. Os Web
// Workers herdam esta política, porque nascem de `blob:`.
const POLITICA = [
  "default-src 'none'",
  "script-src 'unsafe-inline' 'wasm-unsafe-eval' blob:",
  'connect-src data: blob:',
  'worker-src blob:',
  "style-src 'unsafe-inline'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ')

const DADOS = { ID: 'com.oliverzyn.quale.prova', NOME: 'Prova do Qualé', VERSAO: '0.1.0' }
const preencher = (modelo: string) =>
  Object.entries(DADOS).reduce((s, [nome, valor]) => s.replaceAll(`%${nome}%`, valor), modelo)
/** O cmd do Windows só lê direito com as linhas do Windows. */
const doWindows = (texto: string) => texto.replace(/\r?\n/g, '\r\n')

const codigo = (await juntar('prova/painel.ts')).replaceAll('</script', '<\\/script')
const html = ler('prova', 'painel.html')
  .replace(
    '<meta charset="utf-8" />',
    (meta) => `${meta}\n    <meta http-equiv="Content-Security-Policy" content="${POLITICA}" />`,
  )
  .replace('<!--MOTOR-->', () => `<script>${codigo}</script>`)

const arquivos = {
  'instalar.cmd': doWindows(preencher(ler('cep', 'instalar.cmd'))),
  'tirar.cmd': doWindows(preencher(ler('cep', 'tirar.cmd'))),
  'painel/CSXS/manifest.xml': preencher(ler('cep', 'manifest.xml')),
  'painel/painel.html': html,
}
rmSync(SAIDA, { recursive: true, force: true })
for (const [caminho, conteudo] of Object.entries(arquivos)) {
  const destino = join(SAIDA, caminho)
  mkdirSync(dirname(destino), { recursive: true })
  writeFileSync(destino, conteudo)
}
cpSync(join(AQUI, 'icones', 'icone.png'), join(SAIDA, 'painel', 'icone.png'))
console.log(`${SAIDA}: painel de ${(html.length / 1024).toFixed(0)} KB`)
