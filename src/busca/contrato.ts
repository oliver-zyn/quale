/** O volume do vídeo inteiro por frequência e instante: tudo o que a busca precisa do áudio. */
export interface Espectro {
  /** Um a cada 11,6 ms. */
  quadros: number
  /** `db[faixa * quadros + quadro]`, em 1/64 dB. */
  db: Int16Array<ArrayBuffer>
}

/** Pedaço do vídeo, em segundos. */
export interface Trecho {
  ini: number
  fim: number
}

export interface SomDoCatalogo {
  nome: string
  /** Endereço https da página do som. */
  pagina: string
}

export interface SomAchado extends SomDoCatalogo {
  /** O mesmo som no mesmo lugar tem sempre o mesmo id, entre um aviso e outro. */
  id: string
  /** Em que segundo do vídeo o som começa, se foi usado desde o início. */
  instante: number
  /** Quantos segundos se sabe que o som dura. No vídeo ele pode ter sido cortado antes. */
  dura?: number
  certeza: 'certo' | 'talvez'
}

export interface AoProcurar {
  /** Cancela. Depois do cancelamento nenhum aviso chega, e a promessa rejeita. */
  sinal: AbortSignal
  /** De 0 a 1. */
  aoAndar(fracao: number): void
  /**
   * Todos os sons até agora, em qualquer ordem. É a lista inteira, e não só os novos: um som pode
   * dar lugar a outro que casou melhor no mesmo instante.
   */
  aoAchar(sons: SomAchado[]): void
}

export const MAXIMO_DE_CANDIDATOS = 5
/** Em segundos. Dois sons que começam a menos disto um do outro contam como um só. */
export const MESMO_COMECO = 0.3

/** A busca não pôde ser baixada. Chamar de novo tenta outra vez. */
export class ErroAoBaixar extends Error {}

/**
 * Tudo o que a tela sabe da busca. Ela não altera nem transfere `espectro.db`, e reconhece um vídeo
 * já aberto pelo mesmo objeto `espectro`.
 */
export interface Busca {
  procurar(espectro: Espectro, opcoes: AoProcurar): Promise<void>
  /**
   * Os sons mais parecidos com o trecho, do mais para o menos parecido. Pedidos durante a busca,
   * `aoAchar` recebe uma vez os que saem dos sons já comparados, e a promessa espera os outros.
   */
  candidatos(
    espectro: Espectro,
    trecho: Trecho,
    sinal: AbortSignal,
    aoAchar?: (sons: SomDoCatalogo[]) => void,
  ): Promise<SomDoCatalogo[]>
}
