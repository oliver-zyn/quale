// Faz o papel do reg.exe do Windows sobre um arquivo JSON: { "<chave>": { "<nome>": [tipo, dado] } }.
import { readFileSync, writeFileSync } from 'node:fs'

const [arquivo, acao, chave, ...resto] = process.argv.slice(2)
const registro = JSON.parse(readFileSync(arquivo, 'utf8'))
const opcao = (nome) => (resto.includes(nome) ? resto[resto.indexOf(nome) + 1] : undefined)
const valor = opcao('/v')
const naoAchou = () => {
  console.error('ERRO: o sistema não encontrou a chave ou o valor.')
  process.exit(1)
}
const valores = registro[chave]

if (acao === 'query') {
  if (!valores || (valor && !valores[valor])) naoAchou()
  const linhas = Object.entries(valores).filter(([nome]) => !valor || nome === valor)
  if (linhas.length) console.log(`\n${chave}`)
  for (const [nome, [tipo, dado]] of linhas) console.log(`    ${nome}    ${tipo}    ${dado}`)
  console.log('')
} else if (acao === 'add') {
  registro[chave] = { ...valores, [valor]: [opcao('/t'), opcao('/d')] }
} else if (acao === 'delete') {
  if (!valores || (valor && !valores[valor])) naoAchou()
  if (valor) delete valores[valor]
  else delete registro[chave]
}
writeFileSync(arquivo, JSON.stringify(registro))
