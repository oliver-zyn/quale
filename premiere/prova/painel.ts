import '../remendos.ts'
import { barras } from '../../src/midia/onda.ts'
import videoAac from '../../testes/videos/com-som.mp4?inline'
import videoOpus from '../../testes/videos/com-som.webm?inline'
import {
  abrirArquivo,
  abrirNoNavegador,
  arquivos,
  chamar,
  pastaTemporaria,
  versaoDoCep,
  versaoDoNode,
} from '../cep/cep.ts'
import { acharConhecidos, lerSom, naMemoria, procurarNoArquivo, verAmbiente } from './motor.ts'
import { textoDoErro } from './texto.ts'

const SITE = 'https://quale.oliverzyn.com'
const MARCA = 'Teste Qualé'
const MB = 1024 * 1024
const LARANJA = 3

const pegar = (id: string) => document.getElementById(id)!
const caixa = pegar('texto') as HTMLTextAreaElement

/** Uma linha do resultado: o veredito em português e, atrás dele, os números. */
interface Linha {
  ok: boolean | null
  texto: string
  numeros?: unknown
}
interface Guardado {
  linhas: Linha[]
  /** O passo que estava em andamento: se ainda estiver aqui ao abrir, o painel fechou no meio. */
  emCurso: string | null
}
let guardado: Guardado = { linhas: [], emCurso: null }

/** Ao lado do painel, na pasta que o `tirar.cmd` apaga. */
const GUARDADO = decodeURIComponent(location.pathname)
  .replace(/^\/([A-Za-z]:)/, '$1')
  .replace(/[^/]*$/, 'resultado.json')
function guardar() {
  try {
    arquivos().writeFileSync(GUARDADO, JSON.stringify(guardado))
  } catch {
    // Sem isso a prova só perde o aviso de que o Premiere fechou no meio.
  }
}

const sinal = (ok: boolean | null) => (ok === null ? '•' : ok ? 'SIM' : 'NÃO')
const dizer = (frase: string) => {
  pegar('estado').textContent = frase
}
function mostrar() {
  pegar('linhas').replaceChildren(
    ...guardado.linhas.map(({ ok, texto }) => {
      const div = document.createElement('div')
      div.className = ok === null ? '' : ok ? 'sim' : 'nao'
      div.textContent = `${sinal(ok)} ${texto}`
      return div
    }),
  )
  caixa.value = guardado.linhas
    .map(({ ok, texto, numeros }) =>
      numeros === undefined
        ? `[${sinal(ok)}] ${texto}`
        : `[${sinal(ok)}] ${texto}\n    ${JSON.stringify(numeros)}`,
    )
    .join('\n')
}
function anotar(ok: boolean | null, texto: string, numeros?: unknown) {
  guardado.linhas.push({ ok, texto, ...(numeros === undefined ? {} : { numeros }) })
  mostrar()
  guardar()
}

const esperar = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms))
function comPrazo<T>(promessa: Promise<T>, segundos: number): Promise<T> {
  const prazo = esperar(segundos * 1000).then(() => {
    throw new Error(`Não respondeu em ${segundos} s.`)
  })
  return Promise.race([promessa, prazo])
}
async function tentar<T>(fazer: () => T | Promise<T>): Promise<T | string> {
  try {
    return await fazer()
  } catch (e) {
    return `erro: ${textoDoErro(e)}`
  }
}

/** Um passo por vez. O nome dele é guardado antes: se o Premiere fechar, a prova sabe onde foi. */
let ocupado = false
async function passo(nome: string, fazer: () => Promise<void>) {
  if (ocupado) return
  ocupado = true
  guardado.emCurso = nome
  guardar()
  dizer(`${nome}: trabalhando…`)
  try {
    await fazer()
    dizer(`${nome}: terminou. Pode ir para o próximo.`)
  } catch (e) {
    anotar(false, `${nome}: parou. ${frases[(e as Error).message] ?? textoDoErro(e)}`)
    dizer(`${nome}: parou. Leia o motivo no resultado.`)
  } finally {
    ocupado = false
    guardado.emCurso = null
    guardar()
  }
}
const frases: Record<string, string> = {
  SEM_PROJETO: 'Abra um projeto.',
  SEM_SEQUENCIA: 'Abra uma sequência na linha do tempo.',
  SEM_CLIPE: 'Selecione o clipe na linha do tempo e aperte de novo.',
  SEM_MODELO: 'O modelo de WAV do Premiere não está no lugar esperado.',
}

// 1. O motor

const abrir = async (endereco: string) =>
  naMemoria(new Uint8Array(await (await fetch(endereco)).arrayBuffer()))

/** Os vídeos de teste têm um apito aos 2 s e outro aos 4 s. */
async function ouvirApitos(endereco: string) {
  const { medidas, numeros } = await lerSom(await abrir(endereco), () => {})
  const altos = [...barras(medidas.volumes, 6, 60)].flatMap((v, i) => (v > 0.5 ? [i / 10] : []))
  const certo =
    altos.length > 0 && altos.every((t) => (t >= 1.9 && t <= 2.5) || (t >= 3.9 && t <= 4.5))
  return { certo, altos, ...numeros }
}

async function testarMotor() {
  const premiere = await tentar(() => comPrazo(chamar<Record<string, string>>('versao'), 20))
  const respondeu = typeof premiere !== 'string'
  anotar(
    respondeu,
    `O Premiere responde ao painel${respondeu ? `: versão ${premiere.versao}` : ''}.`,
    premiere,
  )
  const ambiente = await verAmbiente()
  anotar(ambiente.audioDecoder, 'O painel tem o AudioDecoder.', {
    ...ambiente,
    cep: versaoDoCep(),
    node: await tentar(versaoDoNode),
  })
  anotar(ambiente.rede === 'fechada', 'O painel está sem acesso à internet, como deve ser.')
  const opus = await tentar(() => comPrazo(ouvirApitos(videoOpus), 60))
  anotar(
    typeof opus !== 'string' && opus.certo,
    'Lê o som de um WebM (Web Worker e AudioDecoder).',
    opus,
  )
  const aac = await tentar(() => comPrazo(ouvirApitos(videoAac), 60))
  anotar(
    typeof aac !== 'string' && aac.certo,
    'Lê o som de um MP4 com AAC, o formato mais comum.',
    aac,
  )
  const sons = await tentar(() => comPrazo(acharConhecidos(dizer), 120))
  if (typeof sons === 'string') anotar(false, 'A busca (WebAssembly) roda no painel.', sons)
  else
    anotar(
      sons.certos === sons.de,
      `A busca (WebAssembly) acha ${sons.certos} de ${sons.de} sons conhecidos, em ${(sons.ms / 1000).toFixed(1)} s.`,
      sons,
    )
}

// 2 e 4. O clipe

interface ItemLido {
  inicio: number
  fim: number
  entrada: number
  saida: number
  velocidade: number
}
interface ClipeLido {
  quantos: number
  itens: ItemLido[]
  zero: string
  caminho?: string
  item?: Record<string, unknown>
}

async function lerClipe() {
  const { caminho, ...lido } = await chamar<ClipeLido>('clipe')
  const item = lido.itens[0]
  if (!item) throw new Error('SEM_CLIPE')
  const razao = (item.saida - item.entrada) / (item.fim - item.inicio)
  return { caminho: caminho ?? '', item, lido, razao }
}
async function anotarNumeros() {
  const clipe = await lerClipe()
  anotar(
    Number.isFinite(clipe.razao),
    `Números do clipe: ${clipe.lido.quantos} item(ns), velocidade ${clipe.item.velocidade}, trecho do arquivo dividido pelo tempo na linha: ${clipe.razao.toFixed(4)}.`,
    clipe.lido,
  )
  return clipe
}

async function testarClipe() {
  const { caminho } = await anotarNumeros()
  // O erro do Node traz o caminho, e o resultado vai ser copiado para outra pessoa.
  const esconder = (e: unknown) => new Error(textoDoErro(e).split(caminho).join('…'))
  const arquivo = await abrirArquivo(caminho).catch((e: unknown) => {
    throw esconder(e)
  })
  try {
    anotar(true, `O painel abre o arquivo do clipe (${(arquivo.tamanho / MB).toFixed(1)} MB).`, {
      extensao: /\.(\w{1,5})$/.exec(caminho)?.[1] ?? null,
      foraDoAscii: /[^\x20-\x7e]/.test(caminho),
    })
    const r = await tentar(() => comPrazo(procurarNoArquivo(arquivo, dizer), 600))
    if (typeof r === 'string') anotar(false, 'Lê o som do arquivo e procura nele.', r)
    else
      anotar(
        true,
        `Lê o som do arquivo em ${(r.ms / 1000).toFixed(1)} s, com ${(r.bytes / MB).toFixed(1)} MB lidos do disco. A busca levou ${(r.msBusca / 1000).toFixed(1)} s e achou ${r.achados.length} som(ns).`,
        { ...r, achados: r.achados.slice(0, 15) },
      )
    dizer('Medindo a leitura de 100 MB…')
    const medidas = []
    for (const pedaco of [MB, 4 * MB]) {
      const tamanho = Math.min(pedaco, arquivo.tamanho)
      const inicio = performance.now()
      let lidos = 0
      for (; lidos < 100 * MB; lidos += tamanho) {
        const de = lidos % Math.max(1, arquivo.tamanho - tamanho)
        await arquivo.ler(de, de + tamanho)
      }
      const ms = Math.round(performance.now() - inicio)
      medidas.push({ pedacoKB: Math.round(tamanho / 1024), MB: Math.round(lidos / MB), ms })
    }
    const melhor = Math.min(...medidas.map((m) => m.ms))
    anotar(true, `Ler 100 MB do disco leva ${(melhor / 1000).toFixed(1)} s.`, medidas)
  } finally {
    await arquivo.fechar()
  }
}

// 3 e 6. Os marcadores

interface MarcadorLido {
  nome: string
  segundo: number
  tipo: string
  cor: unknown
  comentario: string
  link: unknown
}
/** Um marcador pela metade, com o nome já desfeito, ainda é achado pelo comentário. */
const lerMarcadores = () =>
  chamar<MarcadorLido[]>('marcadores', { comeco: MARCA, comentario: SITE })

/** Espera a pessoa desfazer e conta em quantos Ctrl+Z os marcadores somem. */
async function contarDesfazer() {
  const estados = [await lerMarcadores()]
  const limite = Date.now() + 120_000
  dizer('Agora clique na linha do tempo e aperte Ctrl+Z UMA vez. O painel percebe sozinho.')
  while (Date.now() < limite) {
    await esperar(400)
    const agora = await lerMarcadores()
    if (JSON.stringify(agora) === JSON.stringify(estados[estados.length - 1])) continue
    estados.push(agora)
    if (!agora.length) break
    dizer(`Mudou, mas ainda há ${agora.length} marcador(es). Aperte Ctrl+Z mais uma vez.`)
  }
  const sumiram = !estados[estados.length - 1]!.length
  return { vezes: sumiram ? estados.length - 1 : null, mudancas: estados.length - 1, estados }
}

async function lugarDoClipe() {
  const { item } = await lerClipe()
  if ((await lerMarcadores()).length)
    throw new Error('Ainda há marcadores de teste. Aperte "Apagar os marcadores de teste".')
  return { inicio: item.inicio, dura: item.fim - item.inicio }
}

async function testarMarcadores() {
  const { inicio, dura } = await lugarDoClipe()
  const lista = [
    { nome: `${MARCA} 1`, parte: 0.25 },
    { nome: `${MARCA} 2 (cor)`, parte: 0.5, cor: LARANJA },
    { nome: `${MARCA} 3 (link)`, parte: 0.75, link: SITE },
  ].map(({ parte, ...m }) => ({ ...m, segundo: inicio + dura * parte, comentario: SITE }))
  const { erros } = await chamar<{ erros: string[] }>('criar', { lista })
  const lidos = await lerMarcadores()
  const diferencas = lista.map(({ nome, segundo }) => {
    const m = lidos.find((l) => l.nome === nome)
    return m ? Math.abs(m.segundo - segundo) * 1000 : Infinity
  })
  const maior = Math.max(...diferencas)
  anotar(
    maior < 45,
    `Os 3 marcadores entraram no instante pedido (maior diferença: ${maior.toFixed(1)} ms).`,
    { erros, pedidos: lista.map((l) => l.segundo), lidos },
  )
  anotar(lidos[1]?.cor === LARANJA, 'O segundo marcador ficou laranja.', lidos[1]?.cor)
  anotar(
    lidos[2]?.tipo === 'WebLink' && lidos[2].link === SITE,
    'O terceiro marcador guarda o link.',
    { tipo: lidos[2]?.tipo, link: lidos[2]?.link },
  )
  const { segundo } = lista[1]!
  const agulha = await tentar(() => chamar<{ onde: number }>('irPara', { segundo }))
  anotar(
    typeof agulha !== 'string' && Math.abs(agulha.onde - segundo) < 0.045,
    'A agulha vai até o marcador do meio.',
    agulha,
  )
  await anotarDesfazer(3)
}

async function anotarDesfazer(quantos: number) {
  const { vezes, mudancas, estados } = await contarDesfazer()
  anotar(
    vezes === 1,
    vezes
      ? `Os ${quantos} marcadores somem com ${vezes} Ctrl+Z.`
      : `Os ${quantos} marcadores não sumiram em 2 minutos (${mudancas} mudança(s) vista(s)).`,
    estados.slice(0, 12).map((e) => e.slice(0, 3).map((m) => [m.nome, m.tipo, m.cor])),
  )
}

async function testarMuitos() {
  const { inicio, dura } = await lugarDoClipe()
  const quantos = 60
  const lista = Array.from({ length: quantos }, (_, i) => ({
    nome: `${MARCA} muitos ${i + 1}`,
    segundo: inicio + (dura * (i + 0.5)) / quantos,
    comentario: SITE,
    cor: i % 2 ? LARANJA : 0,
  }))
  const comeco = performance.now()
  const { erros } = await chamar<{ erros: string[] }>('criar', { lista })
  const ms = Math.round(performance.now() - comeco)
  const entraram = (await lerMarcadores()).length
  anotar(
    entraram === quantos,
    `Entraram ${entraram} de ${quantos} marcadores, em ${(ms / 1000).toFixed(1)} s.`,
    { erros: erros.slice(0, 3) },
  )
}

const apagar = () => chamar<number>('apagar', { comeco: MARCA })

// 7. O áudio em WAV, para o caso de o painel não ler AAC

async function testarWav() {
  const saida = `${pastaTemporaria()}/quale-prova.wav`.replace(/\\/g, '/')
  const inicio = performance.now()
  const resposta = await chamar<string>('exportar', { saida })
  const ms = Math.round(performance.now() - inicio)
  const fs = arquivos()
  const tamanho = await tentar(() => fs.statSync(saida).size)
  await tentar(() => fs.unlinkSync(saida))
  anotar(
    typeof tamanho === 'number' && tamanho > 1000,
    `O Premiere escreve o áudio da sequência em WAV, em ${(ms / 1000).toFixed(1)} s.`,
    { resposta, tamanho: typeof tamanho === 'number' ? tamanho : 'não criou o arquivo' },
  )
}

function copiar() {
  caixa.focus()
  caixa.select()
  const foi = document.execCommand('copy')
  dizer(
    foi
      ? 'Resultado copiado. Agora é só colar na conversa.'
      : 'Não deu para copiar. Use a caixa de texto no fim do painel.',
  )
}

const aoApertar = (id: string, fazer: () => unknown) => {
  pegar(id).addEventListener('click', () => void fazer())
}
aoApertar('b-motor', () => passo('Passo 1', testarMotor))
aoApertar('b-clipe', () => passo('Passo 2', testarClipe))
aoApertar('b-marcar', () => passo('Passo 3', testarMarcadores))
aoApertar('b-numeros', () => passo('Passo 4', async () => void (await anotarNumeros())))
aoApertar('b-pagina', () =>
  passo('Passo 5', async () =>
    anotar(null, 'Pedi ao navegador para abrir a página. Ela abriu?', abrirNoNavegador(SITE)),
  ),
)
aoApertar('b-muitos', () => passo('Passo 6', testarMuitos))
aoApertar('b-wav', () => passo('Passo 7', testarWav))
aoApertar('b-limpar', () =>
  passo('Limpeza', async () => anotar(null, `Marcadores de teste apagados: ${await apagar()}.`)),
)
aoApertar('b-copiar', copiar)
aoApertar('b-zerar', () => {
  if (ocupado) return
  guardado = { linhas: [], emCurso: null }
  mostrar()
  guardar()
  dizer('Resultado apagado. Comece pelo passo 1.')
})

async function comecar() {
  try {
    guardado = JSON.parse(arquivos().readFileSync(GUARDADO, 'utf8')) as Guardado
  } catch {
    // Na primeira vez ainda não há nada guardado.
  }
  mostrar()
  if (guardado.emCurso) {
    const nome = guardado.emCurso
    guardado.emCurso = null
    anotar(false, `O Premiere ou o painel fechou durante: ${nome}.`)
  }
  const v = await tentar(() => comPrazo(chamar<Record<string, string>>('versao'), 20))
  pegar('versao').textContent =
    typeof v === 'string' ? `O Premiere não respondeu. ${v}` : `Premiere ${v.versao}`
  dizer('Pronto. Comece pelo passo 1.')
}
void comecar()
