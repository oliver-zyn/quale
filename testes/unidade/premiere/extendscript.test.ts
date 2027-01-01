import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'

// O navegador dos testes lê o que o ExtendScript não lê: estas regras já custaram um painel que não abria.
test('o premiere.jsx fica no que o ExtendScript entende', () => {
  const codigo = readFileSync('premiere/cep/premiere.jsx', 'utf8')
  expect(codigo).toMatch(/^[\n\x20-\x7e]+$/)
  const linhas = codigo
    .replace(/\/\*[^]*?\*\/|^\s*\/\/.*$/gm, '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
  expect(linhas.filter((l) => /\b(continue|break|let|const|class)\b|=>|`/.test(l))).toEqual([])
  // Toda linha acaba uma instrução, abre ou fecha um bloco ou está no meio de um objeto.
  expect(
    linhas.filter((l) => !/[;{},]$|^(som|segundo|nome|comentario|invertido): /.test(l)),
  ).toEqual([])
  expect(linhas.filter((l) => /^(if|for|while|else)\b/.test(l) && !l.endsWith('{'))).toEqual([])
})
