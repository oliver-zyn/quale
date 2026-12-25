import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'
import { DESCRICAO, NOME } from './src/site.ts'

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

const nomeDoSite: Plugin = {
  name: 'nome-do-site',
  transformIndexHtml: (html) =>
    html.replaceAll('%NOME%', NOME).replaceAll('%DESCRICAO%', DESCRICAO),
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

export default defineConfig({
  plugins: [react(), nomeDoSite, politica],
  build: {
    // Fonte embutida viraria data:, que a política recusa.
    assetsInlineLimit: 0,
    modulePreload: { polyfill: false },
  },
  test: { include: ['testes/unidade/**/*.test.ts'] },
})
