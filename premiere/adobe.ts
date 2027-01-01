/**
 * Tudo o que o painel sabe do programa em que está. Quem fala com o Premiere é `cep/`; trocar o
 * formato do plugin é escrever outra pasta como ela.
 */
export interface Adobe {
  /** Os itens selecionados na linha do tempo: a imagem e o som de um clipe vêm separados. */
  selecionados(): Promise<Selecao>
  /** Os mesmos itens, como estão agora. Os que saíram da linha do tempo não vêm. */
  deNovo(sequencia: string, ids: string[]): Promise<Selecao>
  /** Todos os marcadores da sequência, inclusive os da pessoa. */
  marcadores(sequencia: string): Promise<Marcador[]>
  /** Devolve quantos criou. Um que falhe não deixa nada pela metade. */
  criarMarcadores(sequencia: string, novos: MarcadorNovo[]): Promise<number>
  /** Só apaga o que ainda tiver o mesmo nome, comentário e instante. Devolve quantos apagou. */
  apagarMarcadores(sequencia: string, quais: Marcador[]): Promise<number>
  /** Leva a agulha. */
  irPara(sequencia: string, segundo: number): Promise<void>
  /** Abre no navegador da pessoa. */
  abrirPagina(endereco: string): void
  abrirArquivo(caminho: string): Promise<Arquivo>
}

/** Em segundos. */
export interface Corte {
  /** Onde o item começa e acaba na linha do tempo. */
  inicio: number
  fim: number
  /** O pedaço do arquivo que ele usa, dividido pela velocidade. */
  entrada: number
  saida: number
  /** 1 é a normal; 2 é duas vezes mais rápido. */
  velocidade: number
  invertido: boolean
}

export interface Item extends Corte {
  id: string
  som: boolean
  origem: 'arquivo' | 'sem-arquivo' | 'sequencia' | 'composto'
  caminho: string
}
export interface Selecao {
  sequencia: string
  itens: Item[]
}

export interface MarcadorNovo {
  segundo: number
  nome: string
  comentario: string
  pagina: string
  /** Estes saem de outra cor. */
  talvez: boolean
}
export interface Marcador {
  segundo: number
  nome: string
  comentario: string
}

export interface Arquivo {
  /** Muda quando o arquivo muda. */
  versao: string
  tamanho: number
  ler(de: number, ate: number): Promise<Uint8Array<ArrayBuffer>>
  fechar(): Promise<void>
}

/** O que a tela sabe explicar. Os textos estão em `painel/frases.ts`. */
export type Motivo =
  | 'sem-projeto'
  | 'sem-sequencia'
  | 'outra-sequencia'
  | 'sem-clipe'
  | 'varios-clipes'
  | 'clipe-sumiu'
  | 'sem-arquivo'
  | 'sequencia'
  | 'composto'
  | 'invertido'
  | 'velocidade'
  | 'formato'
  | 'sem-audio'
  | 'audio-ilegivel'
  | 'ilegivel'
  | 'tamanho'
  | 'duracao'

export class ErroDoPainel extends Error {
  readonly motivo: Motivo
  constructor(motivo: Motivo) {
    super(motivo)
    this.motivo = motivo
  }
}
