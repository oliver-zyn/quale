import { readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'
import { DESCRICAO, ENDERECO, NOME } from './src/site.ts'

// Sem connect-src: nem por engano o site consegue mandar algo para fora. blob: é o vídeo aberto;
// data: são as miniaturas. Quando a busca precisar ler o catálogo, basta connect-src 'self'.
const POLITICA = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "font-src 'self'",
  "img-src 'self' data:",
  'media-src blob:',
  "worker-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ')

const dadosDoSite: Plugin = {
  name: 'dados-do-site',
  transformIndexHtml: (html) =>
    html
      .replaceAll('%NOME%', NOME)
      .replaceAll('%DESCRICAO%', DESCRICAO)
      .replaceAll('%ENDERECO%', ENDERECO),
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
  ['Zilla Slab', 'https://github.com/mozilla/zilla-slab', 'src/fontes/OFL.txt'],
  ['Mediabunny', 'https://github.com/Vanilagy/mediabunny', 'node_modules/mediabunny/LICENSE'],
  ['React', 'https://github.com/facebook/react', 'node_modules/react/LICENSE'],
] as const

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
      source: partes.join(`\n${'='.repeat(72)}\n\n`),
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
  test: { include: ['testes/unidade/**/*.test.ts'] },
})
