export type MotivoDaRecusa =
  | 'formato'
  | 'ilegivel'
  | 'sem-audio'
  | 'audio-ilegivel'
  | 'tamanho'
  | 'duracao'
  /** Passa do que dá para ler com o áudio inteiro na memória, e este navegador não lê aos poucos. */
  | 'so-curto'
  /** O programa que lê o áudio não abriu ou parou. */
  | 'leitura'

export class ErroDeVideo extends Error {
  readonly motivo: MotivoDaRecusa
  constructor(motivo: MotivoDaRecusa) {
    super(motivo)
    this.motivo = motivo
  }
}
