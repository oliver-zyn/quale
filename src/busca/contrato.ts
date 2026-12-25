/** O áudio do vídeo inteiro, em um canal. */
export interface Audio {
  amostras: Float32Array
  /** Amostras por segundo. */
  taxa: number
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
  /** Segundos desde o começo do vídeo. */
  instante: number
  certeza: 'certo' | 'talvez'
}

export interface AoProcurar {
  /** Cancela. Depois do cancelamento nenhum aviso chega, e a promessa rejeita. */
  sinal: AbortSignal
  /** De 0 a 1. */
  aoAndar(fracao: number): void
  /** Chamado uma vez por som, em qualquer ordem. */
  aoAchar(som: SomAchado): void
}

export const MAXIMO_DE_CANDIDATOS = 5

/**
 * Tudo o que a tela sabe da busca. A versão de verdade roda num Web Worker: quem a implementa
 * troca estas chamadas por mensagens e não pode alterar nem transferir `audio.amostras`, que a tela
 * usa de novo a cada trecho.
 */
export interface Busca {
  procurar(audio: Audio, opcoes: AoProcurar): Promise<void>
  /** Os sons mais parecidos com o trecho, do mais para o menos parecido. */
  candidatos(audio: Audio, trecho: Trecho, sinal: AbortSignal): Promise<SomDoCatalogo[]>
}
