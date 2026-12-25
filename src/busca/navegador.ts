import { Ajudante } from './ajudante.ts'
import type { Achado } from './busca.ts'
import { distintos, maisParecidos, naTela } from './busca.ts'
import urlDoCatalogo from './catalogo.qcat?url'
import type { Audio, Busca } from './contrato.ts'
import { ErroAoBaixar } from './contrato.ts'
import type { Andamento } from './mensagens.ts'
import urlDoWasm from './wasm/casar.wasm?url'

/** Mais do que isto gasta memória e quase não encurta a espera. */
const MAXIMO_DE_AJUDANTES = 4
/** Que parte do andamento é ler o áudio. O resto é comparar com o catálogo. */
const LEITURA = 0.1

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
  audio: Audio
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

  const lerVideo = async (
    audio: Audio,
    video: number,
    sinal: AbortSignal,
    aoAndar?: (parte: number) => void,
  ) => {
    const equipe = await chamarEquipe()
    sinal.throwIfAborted()
    const [primeiro, ...outros] = equipe
    const { espectro, bipes } = await primeiro!.pedir(
      'ler',
      { video, audio },
      { sinal, aoAndar: ({ parte }) => aoAndar?.(parte) },
    )
    await Promise.all(outros.map((a) => a.pedir('abrir', { video, espectro }, { sinal })))
    return { equipe, bipes }
  }

  const abrir = (audio: Audio, sinal: AbortSignal, aoAndar?: (parte: number) => void) => {
    const este: VideoAberto = {
      audio,
      numero: ++numero,
      pronto: lerVideo(audio, numero, sinal, aoAndar),
    }
    aberto = este
    // Quem não abriu até o fim não serve para um trecho marcado depois, nem segura o áudio.
    este.pronto.catch(() => esquecerVideo(este))
    return este
  }
  const esquecerVideo = (qual: VideoAberto) => {
    if (aberto === qual) aberto = null
  }

  return {
    async procurar(audio, { sinal, aoAndar, aoAchar }) {
      sinal.throwIfAborted()
      const este = abrir(audio, sinal, (parte) => aoAndar(parte * LEITURA))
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
          const media = partes.reduce((a, b) => a + b) / partes.length
          aoAndar(LEITURA + (1 - LEITURA) * media)
        }
        await pedirATodos(equipe, sinal, (a, sinal, i) =>
          a.pedir(
            'procurar',
            { video: este.numero },
            { sinal, aoAndar: ({ parte, achados }) => daEquipe(parte, i, achados) },
          ),
        )
      } catch (e) {
        if (sinal.aborted) esquecerVideo(este)
        throw e
      }
    },

    async candidatos(audio, trecho, sinal, aoAchar) {
      sinal.throwIfAborted()
      const este = aberto?.audio === audio ? aberto : abrir(audio, new AbortController().signal)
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
