import type { Tom } from '../tons/tons.ts'

export interface SomDaAbertura {
  /** O mesmo nome do catálogo. */
  nome: string
  /** Escrito aqui para a primeira tela não pedir arquivo nenhum; um teste confere com `tons.bin`. */
  tom: Tom
  autor: string
  pagina: string
  /** Em `sons/`, sem o `.mp3`. */
  arquivo: string
}

const som = (nome: string, tom: Tom, autor: string, endereco: string): SomDaAbertura => ({
  nome,
  tom,
  autor,
  pagina: `https://soundbible.com/${endereco}.html`,
  arquivo: nome.toLowerCase().replaceAll(' ', '-'),
})

/**
 * Os únicos sons que o site hospeda, todos sob a mesma licença. Som novo aqui precisa dela também, ou
 * de um crédito próprio. A ordem separa as cores iguais, com cinco colunas e com duas.
 */
export const SONS_DA_ABERTURA = [
  som('Air Horn', 4, 'Mike Koenig', '1542-Air-Horn'),
  som('Sad Trombone', 0, 'Joe Lamb', '1830-Sad-Trombone'),
  som('Cha Ching Register', 1, 'Muska666', '1997-Cha-Ching-Register'),
  som('Crickets', 4, 'Mike Koenig', '1064-Crickets'),
  som('Drum Roll', 2, 'Mike Koenig', '716-Drum-Roll'),
  som('5 Sec Crowd Cheer', 1, 'Mike Koenig', '1700-5-Sec-Crowd-Cheer'),
  som('Rewind Time Sound', 4, 'Mike Koenig', '1067-Rewind-Time-Sound'),
  som('Ta Da', 3, 'Mike Koenig', '1003-Ta-Da'),
  som('Dun Dun Dun', 0, 'Delsym', '1623-Dun-Dun-Dun'),
  som('Camera Shutter Click', 4, 'Mike Koenig', '563-Camera-Shutter-Click'),
]

export const LICENCA = {
  nome: 'Creative Commons Attribution 3.0',
  endereco: 'https://creativecommons.org/licenses/by/3.0/',
}
/** A licença pede que se diga o que mudou. */
export const MUDANCAS =
  'Cada gravação foi cortada, teve o volume ajustado e foi convertida para MP3. De algumas saiu também o ronco grave.'
