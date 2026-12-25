import type { SomDoCatalogo } from '../busca/contrato.ts'
import type { NomeDaCena } from './desenho.ts'
import type { TipoDeSom } from './som.ts'

export interface Evento {
  t: number
  dur: number
  /** O som gerado que toca. */
  tipo: TipoDeSom
  /** O que a busca de exemplo responde, ou null se ela não achar. */
  som: SomDoCatalogo | null
  certeza?: 'talvez'
}

export interface Roteiro {
  arquivo: string
  cenas: { nome: NomeDaCena; dur: number }[]
  eventos: Evento[]
  /** Candidatos para um trecho, pelo som gerado que toca nele. */
  parecidos: Partial<Record<TipoDeSom, SomDoCatalogo[]>> & { outro: SomDoCatalogo[] }
}

export const som = (nome: string, endereco: string): SomDoCatalogo => ({
  nome,
  pagina: `https://www.myinstants.com/pt/instant/${endereco}/`,
})

export const ROTEIRO: Roteiro = {
  arquivo: 'pato-no-palco.mp4',
  cenas: [
    { nome: 'cano', dur: 7.5 },
    { nome: 'martelo', dur: 7 },
    { nome: 'palco', dur: 8 },
  ],
  eventos: [
    { t: 2, dur: 1.4, tipo: 'cano', som: som('Metal pipe clang', 'metal-pipe-clang-80894') },
    { t: 2.9, dur: 1.6, tipo: 'boom', som: som('Vine Boom (meme)', 'vine-boom-meme-7639') },
    { t: 4.4, dur: 2, tipo: 'grilo', som: som('Crickets Chirping', 'crickets-chirping') },
    {
      t: 7,
      dur: 0.5,
      tipo: 'vento',
      som: som('Fast swoosh', 'fast-swoosh-65938'),
      certeza: 'talvez',
    },
    { t: 9, dur: 0.3, tipo: 'bonk', som: som('bonk meme', 'bonk-meme-44034') },
    { t: 9.3, dur: 0.8, tipo: 'boing', som: som('Cartoon boing sfx', 'cartoon-boing-sfx-15600') },
    { t: 11.5, dur: 1.4, tipo: 'grito', som: som('FAAAH', 'faaah-63455') },
    { t: 13.5, dur: 0.7, tipo: 'plim', som: null },
    {
      t: 15,
      dur: 2.9,
      tipo: 'rufo',
      som: som('Drum Roll Sound Effect', 'drum-roll-sound-effect-92004'),
    },
    { t: 18.3, dur: 0.9, tipo: 'tss', som: som('Ba dum tss', 'ba-dum-tss-9954') },
    {
      t: 19.2,
      dur: 2.4,
      tipo: 'palmas',
      som: som('Crowd Cheer + Applause', 'crowd-cheer-applause-73083'),
    },
  ],
  parecidos: {
    cano: [
      som('Metal pipe clang', 'metal-pipe-clang-80894'),
      som('jixaw metal pipe falling sound', 'jixaw-metal-pipe-falling-sound-28270'),
      som('Glass Ball Broken', 'glass-ball-broken-43852'),
      som('bonk meme', 'bonk-meme-44034'),
    ],
    boom: [
      som('Vine Boom (meme)', 'vine-boom-meme-7639'),
      som('VINE BOOM SOUND', 'vine-boom-sound-70972'),
      som('Death Bong', 'death-bong-30415'),
      som('sudden suspense', 'sudden-suspense-64030'),
      som('Punch Sound', 'punch-sound-86161'),
    ],
    vento: [
      som('Fast swoosh', 'fast-swoosh-65938'),
      som('Transition (whoosh)', 'transition-whoosh-87155'),
      som('Swoosh Sound Effects', 'swoosh-sound-effects-85235'),
      som('Whoosh Wind', 'whoosh-wind-64105'),
      som('Glitch transition', 'glitch-transition-55733'),
    ],
    bonk: [
      som('bonk meme', 'bonk-meme-44034'),
      som('bonk doge', 'bonk-doge-81934'),
      som('slap hard', 'slap-hard-84097'),
      som('Punch Effect', 'punch-effect-75919'),
      som('Bone Crack', 'bone-crack-23901'),
    ],
    grito: [
      som('FAAAH', 'faaah-63455'),
      som('Original fah', 'original-fah-91906'),
      som('Chicken tree scream', 'chicken-tree-scream-26381'),
      som('YAAAAAAAAY', 'yaaaaaaaay'),
      som('Shocked sound', 'shocked-sound-37548'),
    ],
    plim: [
      som('ding sound effect', 'ding-sound-effect'),
      som('correct (ding)', 'correct-ding'),
      som('sonic ring', 'sonic-ring'),
      som('Correct answer buzzer right', 'correct-answer-buzzer-right-89847'),
      som('iPhone text ding', 'iphone-text-ding-58724'),
    ],
    tss: [
      som('Ba dum tss', 'ba-dum-tss-9954'),
      som('ba dumm Tss', 'ba-dumm-tss-7305'),
      som('Drum Roll Sound Effect', 'drum-roll-sound-effect-92004'),
      som('Crowd Cheer + Applause', 'crowd-cheer-applause-73083'),
    ],
    outro: [
      som('Error glitch', 'error-glitch-99192'),
      som('record scratch *CLEAN*', 'record-scratch-clean-12972'),
      som('Awkward cricket', 'awkward-cricket-74642'),
      som('Camera shutter', 'camera-shutter-181'),
    ],
  },
}
