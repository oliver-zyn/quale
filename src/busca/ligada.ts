import type { Busca } from './contrato.ts'
import { criarBusca } from './navegador.ts'

// O único lugar que escolhe a busca dos vídeos da pessoa. Com null, o site segue abrindo, tocando e
// marcando trechos, e a tela mostra a frase abaixo.
export const BUSCA: Busca | null = criarBusca()
export const FRASE_SEM_BUSCA = 'A busca de sons ainda não está ligada.'
