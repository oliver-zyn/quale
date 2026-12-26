export interface SomDaAbertura {
  /** O mesmo nome do catálogo. */
  nome: string
  autor: string
  pagina: string
  /** Em `sons/`, sem o `.mp3`. */
  arquivo: string
  /**
   * O desenho da onda: o pico de cada um de 48 pedaços iguais, de `0` a `z`. Escrito aqui para a
   * primeira tela não baixar áudio; um teste confere com a gravação.
   */
  forma: string
}

const som = (nome: string, autor: string, endereco: string, forma: string): SomDaAbertura => ({
  nome,
  autor,
  pagina: `https://soundbible.com/${endereco}.html`,
  arquivo: nome.toLowerCase().replaceAll(' ', '-'),
  forma,
})

/**
 * Os únicos sons que o site hospeda, todos sob a mesma licença. Som novo aqui precisa dela também, ou
 * de um crédito próprio.
 */
export const SONS_DA_ABERTURA = [
  som(
    'Sad Trombone',
    'Joe Lamb',
    '1830-Sad-Trombone',
    '7gurosi4369qzxn72ejqrkc325aqyyqpnvionngnkfgf8100',
  ),
  som(
    'Ta Da',
    'Mike Koenig',
    '1003-Ta-Da',
    'koyursrzrsuqoqnnxqnmntkiggkggddededba97875421110',
  ),
  som(
    'Dun Dun Dun',
    'Delsym',
    '1623-Dun-Dun-Dun',
    'zjdggc7seiid75uvreebdiifbddegb997742111110000000',
  ),
  som(
    'Cha Ching Register',
    'Muska666',
    '1997-Cha-Ching-Register',
    '7lzpc54kyvmdee7alod84422211111111111100000000000',
  ),
  som(
    'Air Horn',
    'Mike Koenig',
    '1542-Air-Horn',
    '4nnvsrtvuzyunolmqprvssqrrsroquxwqmje966322210100',
  ),
  som(
    'Drum Roll',
    'Mike Koenig',
    '716-Drum-Roll',
    '0112232333535476667668a87a997fa9dbccdccegdazwa91',
  ),
  som(
    'Crickets',
    'Mike Koenig',
    '1064-Crickets',
    'loqptxsqopxsorztvtnvpltqqqttsrrplnqrutyuqxnnqma3',
  ),
  som(
    '5 Sec Crowd Cheer',
    'Mike Koenig',
    '1700-5-Sec-Crowd-Cheer',
    '24597799cfeurlnoipzxrwyswnmpmccca899b8b768565421',
  ),
  som(
    'Camera Shutter Click',
    'Mike Koenig',
    '563-Camera-Shutter-Click',
    '011764j1112gh8cz34475667799867666657767756941100',
  ),
  som(
    'Rewind Time Sound',
    'Mike Koenig',
    '1067-Rewind-Time-Sound',
    '01148fdhlfwqt1uy2zv1w4zx2y1w21v1x02x0x11x01w10yy',
  ),
]

export const LICENCA = {
  nome: 'Creative Commons Attribution 3.0',
  endereco: 'https://creativecommons.org/licenses/by/3.0/',
}
/** A licença pede que se diga o que mudou. */
export const MUDANCAS =
  'Cada gravação foi cortada, teve o volume ajustado e foi convertida para MP3. De algumas saiu também o ronco grave.'
