import airHorn from '../../src/abertura/sons/air-horn.mp3?inline'
import chaChing from '../../src/abertura/sons/cha-ching-register.mp3?inline'
import sadTrombone from '../../src/abertura/sons/sad-trombone.mp3?inline'
import type { Espectro, SomAchado } from '../../src/busca/contrato.ts'
import { criarBusca } from '../../src/busca/navegador.ts'
import { type Medidas, medir, TAXA } from '../../src/midia/medidas.ts'
import type { Aberto } from '../cep/cep.ts'
import type { DoLeitor, ParaOLeitor } from './leitor.ts'
import { textoDoErro } from './texto.ts'

type Dizer = (frase: string) => void
type Resumo = Pick<SomAchado, 'nome' | 'instante' | 'certeza'>

const busca = criarBusca()
const nunca = new AbortController().signal

async function procurar(espectro: Espectro, dizer: Dizer): Promise<Resumo[]> {
  let achados: SomAchado[] = []
  await busca.procurar(espectro, {
    sinal: nunca,
    aoAndar: (parte) => dizer(`Comparando com o catálogo: ${Math.round(parte * 100)}%`),
    aoAchar: (sons) => {
      achados = sons
    },
  })
  return achados
    .sort((a, b) => a.instante - b.instante)
    .map(({ nome, instante, certeza }) => ({ nome, instante: +instante.toFixed(3), certeza }))
}

const CODECS = {
  aac: { codec: 'mp4a.40.2', sampleRate: 48_000, numberOfChannels: 2 },
  mp3: { codec: 'mp3', sampleRate: 44_100, numberOfChannels: 2 },
  opus: { codec: 'opus', sampleRate: 48_000, numberOfChannels: 2 },
}

export async function verAmbiente() {
  const codecs: Record<string, boolean | string> = {}
  if (typeof AudioDecoder !== 'undefined')
    for (const [nome, config] of Object.entries(CODECS))
      codecs[nome] = await AudioDecoder.isConfigSupported(config).then(
        (r) => !!r.supported,
        textoDoErro,
      )
  const rede = await fetch('https://quale.oliverzyn.com/', { mode: 'no-cors' }).then(
    () => 'aberta',
    () => 'fechada',
  )
  return {
    navegador: navigator.userAgent,
    seguro: isSecureContext,
    nucleos: navigator.hardwareConcurrency,
    audioDecoder: typeof AudioDecoder !== 'undefined',
    codecs,
    tocaAac: document.createElement('audio').canPlayType('audio/mp4; codecs="mp4a.40.2"'),
    rede,
  }
}

/** Três gravações do catálogo sobre um chiado baixo, em instantes sabidos. */
const MISTURA = [
  { nome: 'Air Horn', arquivo: airHorn, instante: 1.5 },
  { nome: 'Cha Ching Register', arquivo: chaChing, instante: 7 },
  { nome: 'Sad Trombone', arquivo: sadTrombone, instante: 12 },
]
const SEGUNDOS_DA_MISTURA = 24

export async function acharConhecidos(dizer: Dizer) {
  const inicio = performance.now()
  const amostras = new Float32Array(SEGUNDOS_DA_MISTURA * TAXA)
  for (let i = 0; i < amostras.length; i++) amostras[i] = 0.006 * (Math.random() - 0.5)
  for (const { arquivo, instante } of MISTURA) {
    const dados = await (await fetch(arquivo)).arrayBuffer()
    const som = await new OfflineAudioContext(1, 1, TAXA).decodeAudioData(dados)
    const canal = som.getChannelData(0)
    const de = Math.round(instante * TAXA)
    for (let i = 0; i < canal.length && de + i < amostras.length; i++)
      amostras[de + i]! += 0.7 * canal[i]!
  }
  const medidas = medir(SEGUNDOS_DA_MISTURA)
  medidas.por(amostras, TAXA, 0)
  const achados = await procurar(medidas.fim().espectro, dizer)
  const certos = MISTURA.filter(({ nome, instante }) =>
    achados.some((a) => a.nome === nome && Math.abs(a.instante - instante) < 0.1),
  ).length
  return { certos, de: MISTURA.length, achados, ms: Math.round(performance.now() - inicio) }
}

/** Um arquivo que já está na memória, com a mesma cara do que está no disco. */
export function naMemoria(bytes: Uint8Array<ArrayBuffer>): Aberto {
  return {
    tamanho: bytes.length,
    ler: async (de, ate) => bytes.slice(de, ate),
    fechar: async () => {},
  }
}

/** Lê só o som do arquivo, num Web Worker que pede os pedaços de que precisa. */
export async function lerSom(arquivo: Aberto, dizer: Dizer) {
  const inicio = performance.now()
  const worker = new Worker(new URL('./leitor.ts', import.meta.url), { type: 'module' })
  const numeros = {
    codec: '',
    canais: 0,
    taxa: 0,
    duracao: 0,
    pedidos: 0,
    maiorPedido: 0,
    bytes: 0,
  }
  const entregar = async (id: number, de: number, ate: number) => {
    const mandar = (m: ParaOLeitor, t: Transferable[] = []) => worker.postMessage(m, t)
    numeros.pedidos++
    numeros.bytes += ate - de
    numeros.maiorPedido = Math.max(numeros.maiorPedido, ate - de)
    try {
      const bytes = await arquivo.ler(de, ate)
      mandar({ id, bytes }, [bytes.buffer])
    } catch (e) {
      mandar({ id, erro: textoDoErro(e) })
    }
  }
  try {
    const medidas = await new Promise<Medidas>((ok, falhou) => {
      worker.onerror = (e) => falhou(new Error(e.message || 'O Web Worker não abriu.'))
      worker.onmessage = ({ data: m }: MessageEvent<DoLeitor>) => {
        if (m.tipo === 'ler') void entregar(m.id, m.de, m.ate)
        else if (m.tipo === 'faixa') {
          const { codec, canais, taxa, duracao } = m
          Object.assign(numeros, { codec, canais, taxa, duracao })
        } else if (m.tipo === 'andamento')
          dizer(`Lendo o som do clipe: ${Math.round(m.parte * 100)}%`)
        else if (m.tipo === 'pronto') ok(m.medidas)
        else falhou(new Error(m.mensagem))
      }
      worker.postMessage({ tamanho: arquivo.tamanho } satisfies ParaOLeitor)
    })
    return { medidas, numeros: { ...numeros, ms: Math.round(performance.now() - inicio) } }
  } finally {
    worker.terminate()
  }
}

export async function procurarNoArquivo(arquivo: Aberto, dizer: Dizer) {
  const { medidas, numeros } = await lerSom(arquivo, dizer)
  const inicio = performance.now()
  const achados = await procurar(medidas.espectro, dizer)
  return { ...numeros, msBusca: Math.round(performance.now() - inicio), achados }
}
