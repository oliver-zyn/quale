import { Ajudante } from './ajudante.ts'
import type { Achado } from './busca.ts'
import { distintos, maisParecidos, naTela } from './busca.ts'
import urlDoCatalogo from './catalogo.qcat?url'
import type { Busca, Espectro } from './contrato.ts'
import { ErroAoBaixar } from './contrato.ts'
import type { Andamento } from './mensagens.ts'
import urlDoWasm from './wasm/casar.wasm?url'

/** Mais do que isto gasta memória e quase não encurta a espera. */
const MAXIMO_DE_AJUDANTES = 4

async function baixar(url: string) {
  const r = await fetch(url)
  if (!r.ok) throw new Error(`${url} respondeu ${r.status}.`)
  return r
}

async function abrirEquipe(aoQuebrar: () => void): Promise<Ajudante[]> {
  // Um núcleo fica para a tela.
  const nucleos = (navigator.hardwareConcurrency || 2) - 1
  const partes = Math.max(1, Math.min(MAXIMO_DE_AJUDANTES, nucleos))
  const equipe: Ajudante[] = []
  try {
    const [catalogo, modulo] = await Promise.all([
      baixar(urlDoCatalogo).then((r) => r.arrayBuffer()),
      WebAssembly.compileStreaming(baixar(urlDoWasm)),
    ])
    for (let i = 0; i < partes; i++) equipe.push(new Ajudante(aoQuebrar))
    await Promise.all(
      equipe.map((a, parte) => a.pedir('preparar', { catalogo, modulo, parte, partes })),
    )
    return equipe
  } catch (causa) {
    const erro = new ErroAoBaixar('Não deu para baixar a busca.', { cause: causa })
    for (const a of equipe) a.fechar(erro)
    throw erro
  }
}

/** Pede a todos juntos. Se um falha, os outros param, e nenhum aviso deles chega depois do erro. */
async function pedirATodos<T>(
  equipe: Ajudante[],
  sinal: AbortSignal,
  pedir: (a: Ajudante, sinal: AbortSignal, qual: number) => Promise<T>,
): Promise<T[]> {
  const falhou = new AbortController()
  const qualquer = AbortSignal.any([sinal, falhou.signal])
  try {
    return await Promise.all(equipe.map((a, i) => pedir(a, qualquer, i)))
  } catch (e) {
    falhou.abort()
    throw e
  }
}

interface VideoAberto {
  espectro: Espectro
  numero: number
  pronto: Promise<{ equipe: Ajudante[]; bipes: Achado[] }>
}

/** A busca em Web Workers. Nada é baixado nem aberto antes do primeiro vídeo. */
export function criarBusca(): Busca {
  let equipe: Promise<Ajudante[]> | null = null
  let aberto: VideoAberto | null = null
  let numero = 0

  const chamarEquipe = () => {
    if (equipe) return equipe
    const esquecer = () => {
      if (equipe !== esta) return
      equipe = null
      aberto = null
      // Se um quebrou, os outros não servem mais: cada um só conhece a sua parte do catálogo.
      esta.then(
        (todos) => todos.forEach((a) => a.fechar(new Error('A busca parou.'))),
        () => {},
      )
    }
    const esta = abrirEquipe(esquecer)
    equipe = esta
    esta.catch(esquecer)
    return esta
  }

  const abrirNaEquipe = async (espectro: Espectro, video: number, sinal: AbortSignal) => {
    const equipe = await chamarEquipe()
    sinal.throwIfAborted()
    // Uma cópia só, que passa de um para o outro: a da página tem de ficar.
    let emprestado = { ...espectro, db: espectro.db.slice() }
    const bipes: Achado[] = []
    for (const a of equipe) {
      const pede = { video, espectro: emprestado }
      const r = await a.pedir('abrir', pede, { sinal, transferir: [emprestado.db.buffer] })
      emprestado = r.espectro
      bipes.push(...r.bipes)
    }
    return { equipe, bipes }
  }

  const abrir = (espectro: Espectro, sinal: AbortSignal) => {
    const este: VideoAberto = {
      espectro,
      numero: ++numero,
      pronto: abrirNaEquipe(espectro, numero, sinal),
    }
    aberto = este
    // Quem não abriu até o fim não serve para um trecho marcado depois.
    este.pronto.catch(() => esquecerVideo(este))
    return este
  }
  const esquecerVideo = (qual: VideoAberto) => {
    if (aberto === qual) aberto = null
  }

  return {
    async procurar(espectro, { sinal, aoAndar, aoAchar }) {
      sinal.throwIfAborted()
      const este = abrir(espectro, sinal)
      try {
        const { equipe, bipes } = await este.pronto
        sinal.throwIfAborted()
        const achados = [...bipes]
        const mostrar = () => aoAchar(distintos(achados).map(naTela))
        if (achados.length) mostrar()
        const partes = equipe.map(() => 0)
        const daEquipe = (parte: number, qual: number, novos: Achado[]) => {
          partes[qual] = parte
          if (novos.length) {
            achados.push(...novos)
            mostrar()
          }
          aoAndar(partes.reduce((a, b) => a + b) / partes.length)
        }
        await pedirATodos(equipe, sinal, (a, sinal, i) =>
          a.pedir(
            'procurar',
            { video: este.numero },
            { sinal, aoAndar: ({ parte, achados }) => daEquipe(parte, i, achados) },
          ),
        )
      } catch (e) {
        // Quem parou no meio já soltou o vídeo.
        esquecerVideo(este)
        throw e
      }
    },

    async candidatos(espectro, trecho, sinal, aoAchar) {
      sinal.throwIfAborted()
      const este =
        aberto?.espectro === espectro ? aberto : abrir(espectro, new AbortController().signal)
      const { equipe, bipes } = await este.pronto
      sinal.throwIfAborted()
      const noTrecho = bipes.filter((b) => b.comeco < trecho.fim && b.fim! > trecho.ini)
      const juntar = (partes: Achado[][]) => maisParecidos([...noTrecho, ...partes.flat()])
      const primeiros = new Map<number, Achado[]>()
      const daEquipe = (qual: number, achados: Achado[]) => {
        primeiros.set(qual, achados)
        if (primeiros.size === equipe.length) aoAchar?.(juntar([...primeiros.values()]))
      }
      const partes = await pedirATodos(equipe, sinal, async (a, sinal, i) => {
        const pede = { video: este.numero, trecho }
        const aoAndar = ({ achados }: Andamento) => daEquipe(i, achados)
        const todos = await a.pedir('candidatos', pede, { sinal, aoAndar })
        // Quem já tinha comparado tudo não manda uma primeira parte.
        if (!primeiros.has(i)) daEquipe(i, todos)
        return todos
      })
      return juntar(partes)
    },
  }
}
