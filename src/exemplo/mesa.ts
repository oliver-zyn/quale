import type { Tom } from '../tons/tons.ts'
import type { TipoDeSom } from './som.ts'

/**
 * Os sons da abertura: só os que têm imitação. O tom vai escrito aqui para a primeira tela não pedir
 * arquivo nenhum; um teste confere que é o mesmo do som de verdade.
 */
export const MESA_DE_EXEMPLO: { nome: string; tipo: TipoDeSom; tom: Tom }[] = [
  { nome: 'Vine Boom (meme)', tipo: 'boom', tom: 0 },
  { nome: 'Metal pipe clang', tipo: 'cano', tom: 4 },
  { nome: 'FAAAH', tipo: 'grito', tom: 2 },
  { nome: 'Drum Roll Sound Effect', tipo: 'rufo', tom: 1 },
  { nome: 'Crowd Cheer + Applause', tipo: 'palmas', tom: 3 },
  { nome: 'Cartoon boing sfx', tipo: 'boing', tom: 1 },
  { nome: 'Ba dum tss', tipo: 'tss', tom: 2 },
  { nome: 'ding sound effect', tipo: 'plim', tom: 4 },
  { nome: 'bonk meme', tipo: 'bonk', tom: 0 },
  { nome: 'Crickets Chirping', tipo: 'grilo', tom: 4 },
]
