import { prende } from '../util/numeros.ts'

// Um pato de borracha num quadro de 360 × 640. Tudo é função do tempo, então qualquer instante
// serve de quadro do vídeo ou de miniatura.

type Tela = CanvasRenderingContext2D
export type NomeDaCena = 'cano' | 'martelo' | 'palco'

export const LARGURA = 360
export const ALTURA = 640
const TINTA = '#1c1630'
const passo = (t: number, a: number, b: number) => prende((t - a) / (b - a))
const suave = (x: number) => x * x * (3 - 2 * x)
const quica = (x: number) => {
  const n = 7.56,
    d = 2.75
  if (x < 1 / d) return n * x * x
  if (x < 2 / d) return n * (x -= 1.5 / d) * x + 0.75
  if (x < 2.5 / d) return n * (x -= 2.25 / d) * x + 0.9375
  return n * (x -= 2.625 / d) * x + 0.984
}
const treme = (t: number, a: number, b: number, f: number) =>
  t > a && t < b ? Math.sin(t * 90) * f * (1 - passo(t, a, b)) : 0

function forma(c: Tela, cor: string, fn: () => void, linha = 5) {
  c.beginPath()
  fn()
  if (cor) {
    c.fillStyle = cor
    c.fill()
  }
  if (linha) {
    c.lineWidth = linha
    c.strokeStyle = TINTA
    c.stroke()
  }
}
const caixa = (
  c: Tela,
  cor: string,
  x: number,
  y: number,
  w: number,
  h: number,
  r = 8,
  linha = 5,
) => forma(c, cor, () => c.roundRect(x, y, w, h, r), linha)
const bola = (c: Tela, cor: string, x: number, y: number, r: number, linha = 5) =>
  forma(c, cor, () => c.arc(x, y, r, 0, 7), linha)
const fundo = (c: Tela, cor: string) => {
  c.fillStyle = cor
  c.fillRect(-60, -60, 480, 760)
}
const chao = (c: Tela, cor: string, y: number) => {
  c.fillStyle = cor
  c.fillRect(-60, y, 480, 700)
  c.fillStyle = TINTA
  c.fillRect(-60, y - 3, 480, 5)
}

interface Pose {
  rot?: number
  vira?: boolean
  sx?: number
  sy?: number
  bico?: number
  olho?: 'normal' | 'susto' | 'fecha' | 'x'
  olha?: number
  olhaY?: number
}
function pato(c: Tela, x: number, y: number, s: number, o: Pose = {}) {
  c.save()
  c.translate(x, y)
  c.rotate(o.rot || 0)
  c.scale(s * (o.vira ? -1 : 1) * (o.sx || 1), s * (o.sy || 1))
  forma(c, '#ffcf33', () => {
    c.moveTo(-60, -34)
    c.bezierCurveTo(-86, -74, -66, -82, -48, -62)
    c.bezierCurveTo(-28, -52, -10, -60, 8, -62)
    c.bezierCurveTo(46, -64, 66, -44, 58, -20)
    c.bezierCurveTo(50, 2, 20, 3, 0, 3)
    c.bezierCurveTo(-32, 3, -54, -6, -60, -34)
  })
  const ab = o.bico || 0
  forma(c, '#e4511f', () => c.ellipse(64, -82 + ab * 9, 21, 7 + ab * 7, 0.12 + ab * 0.35, 0, 7), 4)
  forma(c, '#ff7f35', () => c.ellipse(65, -90 - ab * 5, 23, 8, -0.08 - ab * 0.3, 0, 7), 4)
  bola(c, '#ffcf33', 28, -92, 36)
  c.fillStyle = '#ffcf33'
  c.beginPath()
  c.ellipse(20, -58, 24, 14, 0, 0, 7)
  c.fill()
  forma(
    c,
    '#f4ab14',
    () => {
      c.moveTo(-34, -36)
      c.bezierCurveTo(-20, -54, 14, -52, 22, -34)
      c.bezierCurveTo(14, -12, -18, -12, -34, -36)
    },
    4,
  )
  const olho = o.olho || 'normal'
  if (olho === 'x') {
    c.lineWidth = 5
    c.strokeStyle = TINTA
    c.beginPath()
    c.moveTo(30, -108)
    c.lineTo(44, -94)
    c.moveTo(44, -108)
    c.lineTo(30, -94)
    c.stroke()
  } else if (olho === 'fecha') {
    c.lineWidth = 5
    c.strokeStyle = TINTA
    c.beginPath()
    c.arc(38, -102, 8, 0.2, 2.9)
    c.stroke()
  } else {
    const r = olho === 'susto' ? 13 : 9
    bola(c, '#fff', 38, -101, r, 4)
    c.fillStyle = TINTA
    c.beginPath()
    c.arc(38 + (o.olha || 2), -101 + (o.olhaY || 0), olho === 'susto' ? 4 : 5, 0, 7)
    c.fill()
  }
  c.restore()
}
const estouro = (
  c: Tela,
  cor: string,
  x: number,
  y: number,
  r1: number,
  r2: number,
  n = 12,
  linha = 5,
) =>
  forma(
    c,
    cor,
    () => {
      for (let i = 0; i < n * 2; i++) {
        const a = (i * Math.PI) / n,
          r = i % 2 ? r1 : r2
        c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r)
      }
      c.closePath()
    },
    linha,
  )

const CENAS: Record<NomeDaCena, { foco: number; desenhar(c: Tela, t: number): void }> = {
  cano: {
    foco: 392,
    desenhar(c, t) {
      const z = 1 + 1.15 * suave(passo(t, 2.9, 3.05)) * (1 - suave(passo(t, 4.1, 4.35)))
      c.save()
      c.translate(216, 400)
      c.scale(z, z)
      c.translate(-216, -400)
      c.translate(treme(t, 2, 2.5, 7), 0)
      fundo(c, '#f08a6b')
      chao(c, '#8b3f4a', 500)
      caixa(c, '#ffe0b8', 34, 120, 110, 130, 4)
      forma(
        c,
        '#7fd0cf',
        () => {
          c.moveTo(44, 240)
          c.lineTo(80, 180)
          c.lineTo(104, 212)
          c.lineTo(118, 196)
          c.lineTo(134, 240)
          c.closePath()
        },
        4,
      )
      const x = -70 + 250 * suave(passo(t, 0, 1.7)),
        anda = t < 1.7
      const g = suave(passo(t, 6.9, 7.5))
      if (t > 2 && t < 2.45) {
        c.lineWidth = 7
        for (let i = 0; i < 7; i++) {
          const a = Math.PI + i * 0.5
          c.beginPath()
          c.moveTo(296 + Math.cos(a) * 66, 470 + Math.sin(a) * 66)
          c.lineTo(296 + Math.cos(a) * 108, 470 + Math.sin(a) * 108)
          c.stroke()
        }
      }
      pato(c, x + g * 340, 500 - (anda ? Math.abs(Math.sin(t * 9)) * 12 : 0), 1.15, {
        rot: anda ? Math.sin(t * 9) * 0.08 : 0,
        olho: t > 2 && t < 6.9 ? 'susto' : 'normal',
        olha: t > 4.4 ? Math.sin(t * 2) * 5 : 5,
        sx: 1 + g * 0.5,
      })
      if (t > 1.55) {
        const q = quica(passo(t, 1.55, 2.6))
        c.save()
        c.translate(296, 60 + q * 426)
        c.rotate(1.35 * q + (t < 2.6 ? Math.sin(t * 20) * 0.12 * (1 - q) : 0))
        caixa(c, '#a9b4c4', -13, -95, 26, 190, 6)
        caixa(c, '#7d899c', -18, -98, 36, 22, 5)
        caixa(c, '#7d899c', -18, 76, 36, 22, 5)
        c.restore()
      }
      if (g) {
        c.lineWidth = 6
        for (let i = 0; i < 6; i++) {
          c.beginPath()
          c.moveTo(x + g * 340 - 90, 400 + i * 17)
          c.lineTo(x + g * 340 - 200 - (i % 3) * 40, 400 + i * 17)
          c.stroke()
        }
      }
      c.restore()
      if (t > 4.4 && t < 6.9) {
        c.fillStyle = 'rgba(28,22,48,.34)'
        c.fillRect(-60, -60, 480, 760)
        bola(c, '#fdf3c4', 286, 100, 34)
        for (let i = 0; i < 5; i++) bola(c, '#fff', 40 + i * 47, 60 + ((i * 53) % 90), 4, 0)
      }
    },
  },
  martelo: {
    foco: 372,
    desenhar(c, t) {
      c.save()
      c.translate(treme(t, 1.5, 2, 9) + (t > 4 && t < 5.4 ? Math.sin(t * 70) * 4 : 0), 0)
      fundo(c, '#8d78d6')
      if (t > 4 && t < 5.4) {
        for (let i = 0; i < 14; i++)
          forma(
            c,
            i % 2 ? '#a996ea' : '#8d78d6',
            () => {
              c.moveTo(170, 380)
              c.arc(170, 380, 620, i * 0.449, (i + 1) * 0.449)
              c.closePath()
            },
            0,
          )
      }
      chao(c, '#4b3a94', 510)
      const am = t < 1.5 ? 0 : (1 - passo(t, 1.5, 2.8)) * Math.cos((t - 1.5) * 16),
        gr = t > 4 && t < 5.4,
        est = t > 6
      pato(c, 160, 510, gr ? 1.5 : 1.3, {
        sy: 1 - Math.max(0, am) * 0.5,
        sx: 1 + Math.max(0, am) * 0.3,
        olho: gr ? 'susto' : est ? 'x' : t > 1.5 && t < 2.6 ? 'fecha' : 'normal',
        bico: gr ? 1.7 : 0,
        rot: gr ? -0.22 : 0,
        olhaY: t < 1.5 ? -4 : 0,
      })
      const m =
        t < 1.1
          ? -0.5
          : t < 1.5
            ? -0.5 + 1.5 * passo(t, 1.1, 1.5)
            : 1 - 1.5 * suave(passo(t, 1.7, 2.6))
      if (t < 3.6) {
        c.save()
        c.translate(320, 470)
        c.rotate(-m)
        caixa(c, '#c98a4b', -10, -190, 20, 190, 6)
        caixa(c, '#e8404a', -58, -246, 116, 66, 10)
        c.restore()
      }
      if (t > 1.5 && t < 1.95) estouro(c, '#fff', 186, 330, 34, 70, 9)
      if (gr) {
        c.lineWidth = 8
        for (let i = 0; i < 4; i++) {
          const a = -0.55 + i * 0.3
          c.beginPath()
          c.moveTo(290 + Math.cos(a) * 14, 380 + Math.sin(a) * 60)
          c.lineTo(290 + Math.cos(a) * 62, 380 + Math.sin(a) * 140)
          c.stroke()
        }
      }
      if (t > 5.5) {
        const q = quica(passo(t, 5.5, 6.4))
        estouro(c, '#ffe46b', 206, -40 + q * 356, 19, 42, 5)
      }
      c.restore()
    },
  },
  palco: {
    foco: 372,
    desenhar(c, t) {
      fundo(c, '#7c1f3d')
      c.fillStyle = '#ffe9a8'
      c.globalAlpha = 0.28
      c.beginPath()
      c.moveTo(150, -20)
      c.lineTo(210, -20)
      c.lineTo(340, 520)
      c.lineTo(20, 520)
      c.fill()
      c.globalAlpha = 1
      chao(c, '#d98f4e', 505)
      for (const x of [-30, 300])
        for (let i = 0; i < 3; i++)
          caixa(c, i % 2 ? '#c22c49' : '#e0405a', x + i * 32, -20, 34, 530, 12)
      for (let i = 0; i < 6; i++)
        forma(c, i % 2 ? '#c22c49' : '#e0405a', () => {
          c.moveTo(i * 60, -10)
          c.arc(i * 60 + 30, 40, 30, Math.PI, 0, true)
          c.lineTo(i * 60 + 60, -10)
        })
      const rf = t > 0.5 && t < 3.4,
        tss = t > 3.8 && t < 4.4,
        fe = t > 4.7
      if (fe) pato(c, 170, 505 - Math.abs(Math.sin(t * 7)) * 22, 1.35, { bico: 0.7, olho: 'fecha' })
      else {
        pato(c, 168, 470, 1.2, { olho: tss ? 'susto' : 'normal', bico: tss ? 0.9 : 0 })
        const b = rf ? Math.sin(t * 44) : 0
        forma(c, '#e8404a', () => {
          c.moveTo(108, 430)
          c.lineTo(114, 500)
          c.ellipse(170, 500, 56, 14, 0, Math.PI, 0, true)
          c.lineTo(232, 430)
        })
        forma(c, '#fff', () => c.ellipse(170, 430, 62, 16, 0, 0, 7))
        c.lineWidth = 9
        c.lineCap = 'round'
        c.beginPath()
        c.moveTo(118, 372 + b * 14)
        c.lineTo(156, 424 + b * 6)
        c.moveTo(224, 372 - b * 14)
        c.lineTo(186, 424 - b * 6)
        c.stroke()
        c.lineCap = 'butt'
        c.save()
        c.translate(278, 360)
        c.rotate(tss ? Math.sin(t * 60) * 0.16 : -0.1)
        forma(c, '#ffcf33', () => c.ellipse(0, 0, 46, 10, 0, 0, 7))
        c.restore()
        c.lineWidth = 6
        c.beginPath()
        c.moveTo(278, 368)
        c.lineTo(278, 505)
        c.stroke()
      }
      if (tss) estouro(c, '#fff', 284, 330, 18, 40, 8)
      if (fe)
        for (let i = 0; i < 26; i++) {
          const k = ((t - 4.7) * 0.45 + i * 0.137) % 1
          c.save()
          c.translate(((i * 67) % 350) + Math.sin(k * 9 + i) * 12, k * 660 - 20)
          c.rotate(k * 9 + i)
          c.fillStyle = ['#ffcf33', '#7fd0cf', '#fff', '#8d78d6'][i % 4]!
          c.fillRect(-7, -4, 14, 9)
          c.restore()
        }
      for (let i = 0; i < 6; i++)
        bola(c, '#3a1230', 10 + i * 68, 632 - (fe ? Math.abs(Math.sin(t * 6 + i)) * 20 : 0), 34)
    },
  },
}

/** Desenha o instante `t` da cena, cobrindo `l` × `a` px. O que sobra em altura é cortado em volta do foco. */
export function desenharCena(c: Tela, l: number, a: number, nome: NomeDaCena, t: number) {
  const cena = CENAS[nome]
  const escala = Math.max(l / LARGURA, a / ALTURA)
  const visivel = a / escala
  const y = prende(cena.foco - visivel / 2, 0, ALTURA - visivel)
  c.save()
  c.beginPath()
  c.rect(0, 0, l, a)
  c.clip()
  c.translate((l - LARGURA * escala) / 2, -y * escala)
  c.scale(escala, escala)
  c.lineJoin = 'round'
  cena.desenhar(c, t)
  c.restore()
}
