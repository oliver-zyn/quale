import type { Achado } from './busca.ts'
import type { Espectro, Trecho } from './contrato.ts'

/** O que se pede a um Web Worker e o que ele responde. */
export interface Servicos {
  /** Vem antes de tudo: o catálogo inteiro e que parte dele é deste Web Worker. */
  preparar: {
    pede: { catalogo: ArrayBuffer; modulo: WebAssembly.Module; parte: number; partes: number }
    responde: void
  }
  /**
   * O espectro vai e volta por transferência: serve ao Web Worker seguinte, sem uma cópia para cada
   * um. Só a primeira parte procura os bipes, que não dependem da divisão do catálogo.
   */
  abrir: {
    pede: { video: number; espectro: Espectro }
    responde: { bipes: Achado[]; espectro: Espectro }
  }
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
