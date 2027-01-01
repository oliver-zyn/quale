import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import react from '@vitejs/plugin-react'
import { build, type Plugin } from 'vite'
import { textoDasLicencas } from '../licencas.ts'
import { fazerZip } from './zip.ts'

const AQUI = import.meta.dirname
const SAIDA = join(AQUI, '..', 'dist-premiere')
/** Mude a cada zip entregue: ela aparece no motivo de um erro. */
const VERSAO = '0.1.1'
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

async function juntar(entrada: string) {
  const r = await build({
    configFile: false,
    root: AQUI,
    logLevel: 'warn',
    publicDir: false,
    plugins: [react(), tudoDentro()],
    // Sem isto, o React viria na versão de desenvolvimento: o painel tem o `process` do Node.
    define: {
      'process.env.NODE_ENV': '"production"',
      'import.meta.env.VITE_VERSAO': JSON.stringify(VERSAO),
    },
    worker: { format: 'iife', plugins: () => [comRemendos()] },
    build: {
      write: false,
      target: ALVO,
      assetsInlineLimit: () => true,
      lib: { entry: join(AQUI, entrada), formats: ['iife'], name: 'quale' },
    },
  })
  const saidas = [r].flat().flatMap((s) => ('output' in s ? s.output : []))
  const programa = saidas.find((s) => s.type === 'chunk')
  const estilo = saidas.find((s) => s.type === 'asset')
  if (saidas.length !== 2 || !programa || !estilo?.fileName.endsWith('.css'))
    throw new Error(`Devia sair um programa e um estilo: ${saidas.map((s) => s.fileName)}`)
  return { programa: programa.code, estilo: String(estilo.source) }
}

// Nenhum endereço de fora: nem por engano o painel consegue mandar o vídeo para algum lugar. Os Web
// Workers herdam esta política, porque nascem de `blob:`.
const POLITICA = [
  "default-src 'none'",
  "script-src 'unsafe-inline' 'wasm-unsafe-eval' blob:",
  'connect-src data: blob:',
  'worker-src blob:',
  "style-src 'unsafe-inline'",
  'font-src data:',
  "base-uri 'none'",
  "form-action 'none'",
].join('; ')

const DADOS = { ID: 'com.oliverzyn.quale', NOME: 'Qualé', VERSAO }
const preencher = (modelo: string) =>
  Object.entries(DADOS).reduce((s, [nome, valor]) => s.replaceAll(`%${nome}%`, valor), modelo)
/** O cmd só lê direito com as linhas do Windows, e o Bloco de Notas antigo também. */
const doWindows = (texto: string) => texto.replace(/\r?\n/g, '\r\n')
/** O Bloco de Notas antigo só reconhece os acentos com a marca do começo. */
const paraLer = (texto: string) => `\ufeff${doWindows(texto)}`

const { programa, estilo } = await juntar('painel/index.tsx')
const html = ler('painel', 'painel.html')
  .replace(
    '<meta charset="utf-8" />',
    (meta) => `${meta}\n    <meta http-equiv="Content-Security-Policy" content="${POLITICA}" />`,
  )
  .replace('<!--ESTILO-->', () => `<style>${estilo}</style>`)
  .replace(
    '<!--PROGRAMA-->',
    () => `<script>${programa.replaceAll('</script', '<\\/script')}</script>`,
  )

const arquivos = {
  'COMO-INSTALAR.txt': paraLer(ler('COMO-INSTALAR.txt')),
  'instalar.cmd': doWindows(preencher(ler('cep', 'instalar.cmd'))),
  'tirar.cmd': doWindows(preencher(ler('cep', 'tirar.cmd'))),
  'painel/CSXS/manifest.xml': preencher(ler('cep', 'manifest.xml')),
  'painel/painel.html': html,
  'painel/icone.png': readFileSync(join(AQUI, 'icones', 'icone.png')),
  'painel/licencas.txt': paraLer(textoDasLicencas('painel')),
}
rmSync(SAIDA, { recursive: true, force: true })
for (const [caminho, conteudo] of Object.entries(arquivos)) {
  const destino = join(SAIDA, 'quale-premiere', caminho)
  mkdirSync(dirname(destino), { recursive: true })
  writeFileSync(destino, conteudo)
}
const zip = fazerZip(arquivos)
writeFileSync(join(SAIDA, 'quale-premiere.zip'), zip)
console.log(`dist-premiere/quale-premiere.zip: ${(zip.length / 1024).toFixed(0)} KB`)
