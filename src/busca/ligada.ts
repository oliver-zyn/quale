import type { Busca } from './contrato.ts'

// O único lugar que sabe que a busca nos vídeos da pessoa ainda não existe. Para ligar, exporte
// aqui a versão de verdade; a frase abaixo deixa de aparecer sozinha.
export const BUSCA: Busca | null = null
export const FRASE_SEM_BUSCA = 'A busca de sons ainda não está ligada.'
