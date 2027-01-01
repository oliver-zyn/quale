import { expect, test } from 'vitest'
import { ErroDoPainel } from '../../../premiere/adobe.ts'
import { motivoTecnico, semCaminhos } from '../../../premiere/painel/frases.ts'

const ARQUIVO = 'C:\\Users\\Ana Lima\\Vídeos\\festa da Bia.mp4'

test('o motivo sai sem nome nem pasta de arquivo', () => {
  const textos = [
    `ENOENT: open '${ARQUIVO}' falhou`,
    `respondeu ${JSON.stringify({ caminho: ARQUIVO })}`,
    'não abriu festa da Bia.mp4',
    'D:/Ana Lima/outro.mov',
    '\\\\servidor\\Ana Lima\\outro.mov',
    'at file:///C:/Users/Ana%20Lima/outro.js:1:2',
  ]
  for (const texto of textos) expect(semCaminhos(texto, ARQUIVO)).not.toMatch(/Ana|Bia|outro/)
  expect(semCaminhos(textos[0]!, ARQUIVO)).toBe("ENOENT: open '…' falhou")
  expect(semCaminhos('at f (file:///C:/Users/Ana%20Lima/painel.html:12:34)')).toBe(
    'at f (painel.html:12:34)',
  )
  expect(semCaminhos('https://exemplo.com/som')).toBe('https://exemplo.com/som')
})

test('só o erro inesperado tem motivo técnico', () => {
  expect(motivoTecnico(new ErroDoPainel('sem-clipe'), 'x')).toBeUndefined()
  expect(motivoTecnico(new Error('quebrou'), 'Lendo')).toMatch(/Etapa: Lendo\n.*quebrou/)
})
