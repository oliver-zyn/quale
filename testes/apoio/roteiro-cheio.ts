import type { Roteiro } from '../../src/exemplo/roteiro.ts'

const som = (nome: string, endereco: string) => ({
  nome,
  pagina: `https://www.myinstants.com/pt/instant/${endereco}/`,
})

/** 25 sons com nome em 60 segundos, vários quase juntos. */
export const ROTEIRO: Roteiro = {
  arquivo: 'um-dia-de-pato.mp4',
  cenas: [
    { nome: 'cano', dur: 7 },
    { nome: 'martelo', dur: 7.5 },
    { nome: 'palco', dur: 7 },
    { nome: 'cano', dur: 7.5 },
    { nome: 'martelo', dur: 8 },
    { nome: 'palco', dur: 8 },
    { nome: 'cano', dur: 7.5 },
    { nome: 'martelo', dur: 7.5 },
  ],
  eventos: [
    { t: 0.8, dur: 0.5, tipo: 'boing', som: som('Duck toy sound', 'duck-toy-sound-18073') },
    { t: 2.9, dur: 0.2, tipo: 'bonk', som: som('Pop Sound Effect', 'pop-sound-effect-51934') },
    { t: 3.3, dur: 0.2, tipo: 'bonk', som: som('Pop SFX', 'pop-sfx-75405'), certeza: 'talvez' },
    {
      t: 5.2,
      dur: 0.9,
      tipo: 'plim',
      som: som('iPhone Notification', 'iphone-notification-71441'),
    },
    { t: 9, dur: 1.4, tipo: 'cano', som: som('Metal pipe clang', 'metal-pipe-clang-80894') },
    { t: 9.9, dur: 1.6, tipo: 'boom', som: som('Vine Boom (meme)', 'vine-boom-meme-7639') },
    { t: 11.4, dur: 2, tipo: 'grilo', som: som('Crickets Chirping', 'crickets-chirping') },
    {
      t: 14,
      dur: 0.5,
      tipo: 'vento',
      som: som('Fast swoosh', 'fast-swoosh-65938'),
      certeza: 'talvez',
    },
    { t: 16, dur: 0.3, tipo: 'bonk', som: som('bonk meme', 'bonk-meme-44034') },
    { t: 16.3, dur: 0.8, tipo: 'boing', som: som('Cartoon boing sfx', 'cartoon-boing-sfx-15600') },
    { t: 18.5, dur: 1.4, tipo: 'grito', som: som('FAAAH', 'faaah-63455') },
    { t: 20.5, dur: 0.7, tipo: 'plim', som: null },
    { t: 22.9, dur: 0.9, tipo: 'plim', som: som('Cash Register', 'cash-register') },
    {
      t: 25.1,
      dur: 0.9,
      tipo: 'grito',
      som: som('Wrong Answer Buzzer', 'wrong-answer-buzzer-6983'),
    },
    {
      t: 25.6,
      dur: 0.6,
      tipo: 'plim',
      som: som('Windows XP Error sound (download)', 'windows-xp-error-sound-download-8853'),
    },
    {
      t: 29.5,
      dur: 2.9,
      tipo: 'rufo',
      som: som('Drum Roll Sound Effect', 'drum-roll-sound-effect-92004'),
    },
    { t: 32.8, dur: 0.9, tipo: 'tss', som: som('Ba dum tss', 'ba-dum-tss-9954') },
    {
      t: 33.7,
      dur: 2.4,
      tipo: 'palmas',
      som: som('Crowd Cheer + Applause', 'crowd-cheer-applause-73083'),
    },
    {
      t: 37.7,
      dur: 0.8,
      tipo: 'vento',
      som: som('Whoosh Wind', 'whoosh-wind-64105'),
      certeza: 'talvez',
    },
    { t: 39.7, dur: 1.2, tipo: 'grito', som: som('Airhorn DJ', 'airhorn-dj-93406') },
    {
      t: 42,
      dur: 0.7,
      tipo: 'vento',
      som: som('Record scratch sound effect', 'record-scratch-sound-effect'),
    },
    {
      t: 46.9,
      dur: 1.1,
      tipo: 'tss',
      som: som('Glass breaking sound effect', 'glass-breaking-sound-effect-51129'),
    },
    { t: 48.4, dur: 1.2, tipo: 'boom', som: som('Emotional Damage!', 'emotional-damage-17870') },
    {
      t: 53.1,
      dur: 2.4,
      tipo: 'boom',
      som: som('Heart Beat Speeds Up', 'heart-beat-speeds-up-48018'),
    },
    {
      t: 55.9,
      dur: 1.4,
      tipo: 'plim',
      som: som('Heartbeat flatline sound', 'heartbeat-flatline-sound-14773'),
    },
    {
      t: 57.9,
      dur: 2,
      tipo: 'boom',
      som: som('To Be Continued (Short) | Roundabout', 'to-be-continued-short-roundabout-88137'),
    },
  ],
  parecidos: { outro: [] },
}
