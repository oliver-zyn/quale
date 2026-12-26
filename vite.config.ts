import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'
import { LICENCA, MUDANCAS, SONS_DA_ABERTURA } from './src/abertura/sons.ts'
import { DESCRICAO, ENDERECO, NOME } from './src/site.ts'

// Nem por engano o site consegue mandar algo para fora: connect-src só alcança o próprio site, de onde
// vem a lista de sons. blob: é o vídeo aberto; data: são as miniaturas; wasm-unsafe-eval deixa abrir o
// WebAssembly da busca, e não o eval do JavaScript.
const POLITICA = [
  "default-src 'none'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "connect-src 'self'",
  "style-src 'self'",
  "font-src 'self'",
  "img-src 'self' data:",
  'media-src blob:',
  "worker-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ')

// O mesmo cabeçalho do servidor de verdade, para o site pronto ser testado com ele.
const cabecalho = readFileSync('sws.toml', 'utf8').match(/Content-Security-Policy = "([^"]+)"/)![1]!

// A barra do navegador no celular tem a cor do fundo, que mora nos tokens.
const tokens = readFileSync('src/estilo/tokens.css', 'utf8')
const corDoFundo = tokens.match(/--cor-fundo: ([^;]+);/)![1]!

const dadosDoSite: Plugin = {
  name: 'dados-do-site',
  transformIndexHtml: (html) =>
    html
      .replaceAll('%NOME%', NOME)
      .replaceAll('%DESCRICAO%', DESCRICAO)
      .replaceAll('%ENDERECO%', ENDERECO)
      .replaceAll('%COR_DO_FUNDO%', corDoFundo),
}

// Só no site pronto: o servidor de desenvolvimento precisa de WebSocket e de estilo embutido.
const politica: Plugin = {
  name: 'politica-de-seguranca',
  apply: 'build',
  transformIndexHtml: () => [
    {
      tag: 'meta',
      attrs: { 'http-equiv': 'Content-Security-Policy', content: POLITICA },
      injectTo: 'head-prepend',
    },
  ],
}

// O que vai no site pronto e pede que a licença o acompanhe.
const LICENCAS = [
  [
    'Familjen Grotesk',
    'https://github.com/Familjen-Sthlm/Familjen-Grotesk',
    'src/fontes/OFL.txt',
  ],
  ['Mediabunny', 'https://github.com/Vanilagy/mediabunny', 'node_modules/mediabunny/LICENSE'],
  ['React', 'https://github.com/facebook/react', 'node_modules/react/LICENSE'],
] as const

const CATALOGO = `Catálogo de sons
Os nomes e os endereços são das páginas de https://www.myinstants.com e https://soundbible.com, onde
cada som pode ser ouvido. Desses sons o site leva só medidas do espectro, e não o áudio. Os sons são
de quem os fez.
`

const ABERTURA = `Sons da abertura
Gravações do SoundBible, as únicas que o site leva. ${MUDANCAS}
Licença de todas: ${LICENCA.nome}, ${LICENCA.endereco}

${SONS_DA_ABERTURA.map((s) => `${s.nome}, de ${s.autor}\n${s.pagina}`).join('\n\n')}
`

const licencas: Plugin = {
  name: 'licencas',
  apply: 'build',
  generateBundle() {
    const partes = LICENCAS.map(
      ([nome, codigo, licenca]) =>
        `${nome}\nCódigo-fonte: ${codigo}\n\n${readFileSync(licenca, 'utf8').trim()}\n`,
    )
    this.emitFile({
      type: 'asset',
      fileName: 'licencas.txt',
      source: [...partes, ABERTURA, CATALOGO].join(`\n${'='.repeat(72)}\n\n`),
    })
  },
}

export default defineConfig({
  plugins: [react(), dadosDoSite, politica, licencas],
  build: {
    // Fonte embutida viraria data:, que a política recusa.
    assetsInlineLimit: 0,
    modulePreload: { polyfill: false },
  },
  // Só o Web Worker a usa. Sem isto, o servidor de desenvolvimento a descobre no primeiro vídeo e
  // recarrega a página.
  optimizeDeps: { include: ['mediabunny'] },
  preview: { headers: { 'Content-Security-Policy': cabecalho } },
  test: { include: ['testes/unidade/**/*.test.ts'] },
})
