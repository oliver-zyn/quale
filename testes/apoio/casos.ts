import type { Achado } from '../../src/busca/busca.ts'
import type { SomDoCatalogo } from '../../src/busca/contrato.ts'
import { PARAMETROS as P, quadros } from '../../src/busca/parametros.ts'

/** Um vídeo de verdade e o que a busca responde quando ele abre. */
export interface Caso {
  video: string
  /** Segundos. */
  duracao: number
  sons: { t: number; dur: number; som: SomDoCatalogo; talvez?: true }[]
  /** Os sons parecidos com um trecho que toque nestes instantes. */
  parecidos: { de: number; ate: number; sons: SomDoCatalogo[] }[]
}

const som = (nome: string, endereco: string): SomDoCatalogo => ({
  nome,
  pagina: `https://www.myinstants.com/pt/instant/${endereco}/`,
})

const achado = ({ t, dur, som, talvez }: Caso['sons'][number], i: number): Achado => ({
  ...som,
  id: `${t}`,
  // Dois sons reconhecidos a menos de 1 s um do outro viram um só, e aqui nenhum pode sumir.
  quadro: quadros(2 * P.separacao * i),
  comeco: t,
  dura: dur,
  nota: talvez ? P.notaCerteza : P.notaCerteza + 1,
  acordo: 1,
})

/** O mesmo caso na língua do Web Worker. Com `param`, ele para depois de tantos sons. */
export const paraOTrabalhador = ({ duracao, sons, parecidos }: Caso, param = 0) => ({
  duracao,
  param,
  achados: sons.map(achado),
  parecidos: parecidos.map(({ de, ate, sons }) => ({
    de,
    ate,
    // A tela ordena pela nota.
    achados: sons.map((som, i) => ({ ...achado({ t: de, dur: 1, som }, i), nota: 100 - i })),
  })),
})

const cano = som('Metal pipe clang', 'metal-pipe-clang-80894')
const boom = som('Vine Boom (meme)', 'vine-boom-meme-7639')
const grilo = som('Crickets Chirping', 'crickets-chirping')
const vento = som('Fast swoosh', 'fast-swoosh-65938')
const bonk = som('bonk meme', 'bonk-meme-44034')
const boing = som('Cartoon boing sfx', 'cartoon-boing-sfx-15600')
const grito = som('FAAAH', 'faaah-63455')
const rufo = som('Drum Roll Sound Effect', 'drum-roll-sound-effect-92004')
const tss = som('Ba dum tss', 'ba-dum-tss-9954')
const palmas = som('Crowd Cheer + Applause', 'crowd-cheer-applause-73083')

/** Dez sons achados, um "Talvez", e um som aos 13,5 s que a busca não acha. */
export const DEZ_SONS: Caso = {
  video: 'dez-sons.mp4',
  duracao: 22.5,
  sons: [
    { t: 2, dur: 1.4, som: cano },
    { t: 2.9, dur: 1.6, som: boom },
    { t: 4.4, dur: 2, som: grilo },
    { t: 7, dur: 0.5, som: vento, talvez: true },
    { t: 9, dur: 0.3, som: bonk },
    { t: 9.3, dur: 0.8, som: boing },
    { t: 11.5, dur: 1.4, som: grito },
    { t: 15, dur: 2.9, som: rufo },
    { t: 18.3, dur: 0.9, som: tss },
    { t: 19.2, dur: 2.4, som: palmas },
  ],
  parecidos: [
    {
      de: 7,
      ate: 7.5,
      sons: [
        vento,
        som('Transition (whoosh)', 'transition-whoosh-87155'),
        som('Swoosh Sound Effects', 'swoosh-sound-effects-85235'),
        som('Whoosh Wind', 'whoosh-wind-64105'),
        som('Glitch transition', 'glitch-transition-55733'),
      ],
    },
    {
      de: 11.5,
      ate: 12.5,
      sons: [
        grito,
        som('Original fah', 'original-fah-91906'),
        som('Chicken tree scream', 'chicken-tree-scream-26381'),
        som('YAAAAAAAAY', 'yaaaaaaaay'),
        som('Shocked sound', 'shocked-sound-37548'),
      ],
    },
    {
      de: 13.5,
      ate: 14.2,
      sons: [
        som('ding sound effect', 'ding-sound-effect'),
        som('correct (ding)', 'correct-ding'),
        som('sonic ring', 'sonic-ring'),
        som('Correct answer buzzer right', 'correct-answer-buzzer-right-89847'),
        som('iPhone text ding', 'iphone-text-ding-58724'),
      ],
    },
  ],
}

/** 60 sons em meia hora, com nomes de todo tamanho. */
export const MEIA_HORA: Caso = {
  video: 'meia-hora.mp4',
  duracao: 1799,
  sons: Array.from({ length: 60 }, (_, i) => ({
    t: 5 + i * 30.4,
    dur: 0.8,
    som: [cano, boom, grilo, vento, palmas][i % 5]!,
    ...(i % 3 === 1 && { talvez: true }),
  })),
  parecidos: [],
}

/** 25 sons em 60 segundos, vários quase juntos. */
export const UM_MINUTO: Caso = {
  video: 'um-minuto.mp4',
  duracao: 60,
  sons: [
    { t: 0.8, dur: 0.5, som: som('Duck toy sound', 'duck-toy-sound-18073') },
    { t: 2.9, dur: 0.2, som: som('Pop Sound Effect', 'pop-sound-effect-51934') },
    { t: 3.3, dur: 0.2, som: som('Pop SFX', 'pop-sfx-75405'), talvez: true },
    { t: 5.2, dur: 0.9, som: som('iPhone Notification', 'iphone-notification-71441') },
    { t: 9, dur: 1.4, som: cano },
    { t: 9.9, dur: 1.6, som: boom },
    { t: 11.4, dur: 2, som: grilo },
    { t: 14, dur: 0.5, som: vento, talvez: true },
    { t: 16, dur: 0.3, som: bonk },
    { t: 16.3, dur: 0.8, som: boing },
    { t: 18.5, dur: 1.4, som: grito },
    { t: 22.9, dur: 0.9, som: som('Cash Register', 'cash-register') },
    { t: 25.1, dur: 0.9, som: som('Wrong Answer Buzzer', 'wrong-answer-buzzer-6983') },
    {
      t: 25.6,
      dur: 0.6,
      som: som('Windows XP Error sound (download)', 'windows-xp-error-sound-download-8853'),
    },
    { t: 29.5, dur: 2.9, som: rufo },
    { t: 32.8, dur: 0.9, som: tss },
    { t: 33.7, dur: 2.4, som: palmas },
    { t: 37.7, dur: 0.8, som: som('Whoosh Wind', 'whoosh-wind-64105'), talvez: true },
    { t: 39.7, dur: 1.2, som: som('Airhorn DJ', 'airhorn-dj-93406') },
    { t: 42, dur: 0.7, som: som('Record scratch sound effect', 'record-scratch-sound-effect') },
    {
      t: 46.9,
      dur: 1.1,
      som: som('Glass breaking sound effect', 'glass-breaking-sound-effect-51129'),
    },
    { t: 48.4, dur: 1.2, som: som('Emotional Damage!', 'emotional-damage-17870') },
    { t: 53.1, dur: 2.4, som: som('Heart Beat Speeds Up', 'heart-beat-speeds-up-48018') },
    { t: 55.9, dur: 1.4, som: som('Heartbeat flatline sound', 'heartbeat-flatline-sound-14773') },
    {
      t: 57.9,
      dur: 2,
      som: som('To Be Continued (Short) | Roundabout', 'to-be-continued-short-roundabout-88137'),
    },
  ],
  parecidos: [],
}

const plim = som('correct (ding)', 'correct-ding')
const caixa = som('Cash Register', 'cash-register')
const pop = som('Pop Sound Effect', 'pop-sound-effect-51934')

/** Três sons em 35 segundos. */
export const TRES_SONS: Caso = {
  video: 'meio-minuto.mp4',
  duracao: 35,
  sons: [
    { t: 3.2, dur: 1.4, som: cano },
    { t: 14.7, dur: 0.5, som: vento, talvez: true },
    { t: 28.1, dur: 2.9, som: rufo },
  ],
  parecidos: [],
}

/** Oito sons em 35 segundos, com um repetido só duas vezes. */
export const OITO_SONS: Caso = {
  video: 'meio-minuto.mp4',
  duracao: 35,
  sons: [
    {
      t: 0.4,
      dur: 2,
      som: som('To Be Continued (Short) | Roundabout', 'to-be-continued-short-roundabout-88137'),
    },
    { t: 4.6, dur: 0.6, som: plim },
    { t: 21.2, dur: 0.6, som: plim },
    { t: 23.8, dur: 0.4, som: bonk, talvez: true },
    { t: 26.2, dur: 1.6, som: boom },
    { t: 31.3, dur: 1.2, som: grito, talvez: true },
    { t: 34, dur: 0.4, som: pop },
    { t: 34.4, dur: 0.6, som: caixa },
  ],
  parecidos: [],
}

/** 36 sons em 15:56, num vídeo deitado: três deles se repetem muito, e "bonk meme" é sempre "Talvez". */
export const QUINZE_MINUTOS: Caso = {
  video: 'quinze-minutos.mp4',
  duracao: 956,
  sons: [
    ...[76.2, 191.5, 266, 393.1, 559, 581.4, 682.9, 711.2, 784].map((t) => ({ t, dur: 1.1, som: caixa })),
    ...[121.3, 240.8, 362.5, 500.1, 648.6].map((t) => ({ t, dur: 0.6, som: plim })),
    ...[102, 330.4, 455.7, 834.2].map((t) => ({ t, dur: 0.3, som: bonk, talvez: true as const })),
    ...UM_MINUTO.sons
      .filter((s) => ![caixa, bonk].includes(s.som))
      .slice(0, 18)
      .map((s, i) => ({ ...s, t: 23.4 + i * 50.3 })),
  ].toSorted((a, b) => a.t - b.t),
  parecidos: [],
}
