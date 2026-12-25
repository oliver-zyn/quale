import type { Achado } from './busca.ts'
import type { Audio, Trecho } from './contrato.ts'

export interface Espectro {
  quadros: number
  db: Int16Array<ArrayBuffer>
}

/** O que se pede a um Web Worker e o que ele responde. */
export interface Servicos {
  /** Vem antes de tudo: o catálogo inteiro e que parte dele é deste Web Worker. */
  preparar: {
    pede: { catalogo: ArrayBuffer; modulo: WebAssembly.Module; parte: number; partes: number }
    responde: void
  }
  /** Tira o espectro do áudio, abre o vídeo e devolve o que os outros precisam para abrir também. */
  ler: {
    pede: { video: number; audio: Audio }
    responde: { espectro: Espectro; bipes: Achado[] }
  }
  abrir: { pede: { video: number; espectro: Espectro }; responde: void }
  procurar: { pede: { video: number }; responde: void }
  candidatos: { pede: { video: number; trecho: Trecho }; responde: Achado[] }
}

export type Servico = keyof Servicos
export type Pedido = {
  [S in Servico]: { servico: S; id: number } & Servicos[S]['pede']
}[Servico]
export interface Cancelamento {
  servico: 'cancelar'
  id: number
}

export interface Andamento {
  /** De 0 a 1. */
  parte: number
  /** Só os novos. */
  achados: Achado[]
}
export type Resposta =
  | { tipo: 'andamento'; id: number; andamento: Andamento }
  | { tipo: 'pronto'; id: number; resultado: unknown }
  | { tipo: 'erro'; id: number; mensagem: string }
