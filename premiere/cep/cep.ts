import type { Adobe, Arquivo, Marcador, MarcadorNovo, Motivo, Selecao } from '../adobe.ts'
import { ErroDoPainel } from '../adobe.ts'
import instalar from './premiere.jsx?raw'

interface Cep {
  __adobe_cep__?: { evalScript(script: string, aoAcabar: (resposta: string) => void): void }
  cep?: { util: { openURLInDefaultBrowser(endereco: string): unknown } }
  cep_node?: { require(nome: string): unknown }
  require?(nome: string): unknown
}
const janela = window as unknown as Cep

const foraDoPremiere = () => new Error('O painel está fora do Premiere.')

/** O script viaja como texto: os acentos vão escapados, para não depender da codificação. */
const escapar = (dados: unknown) =>
  JSON.stringify(dados).replace(
    /[\u007f-\uffff]/g,
    (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`,
  )

const rodar = (script: string) =>
  new Promise<string>((ok, falhou) => {
    if (!janela.__adobe_cep__) return falhou(foraDoPremiere())
    janela.__adobe_cep__.evalScript(script, ok)
  })

/** Nova a cada abertura do painel. */
const VERSAO = `${Date.now()}-${Math.random()}`
const PROGRAMA = instalar.replace('VERSAO_DAQUI', VERSAO)
/** Um erro de sintaxe responderia só "EvalScript error.": assim o Premiere diz qual é, e em que linha. */
const INSTALAR = `(function () { try { eval(${escapar(PROGRAMA)}); return 'sem erro'; } catch (e) { return e.line + ': ' + e.message; } })()`
let instalou = false

/** Para o motivo do erro: o que o Premiere disse ao instalar, com a linha de que ele reclamou. */
function trechoDaFalha(resposta: string) {
  const linha = /^\d+(?=: )/.exec(resposta)
  const trecho = linha && PROGRAMA.split('\n')[Number(linha[0]) - 1]?.trim()
  return trecho ? `${resposta} em "${trecho}"` : resposta
}

interface Resposta<T> {
  versao: string
  valor?: T
  erro?: string
  linha?: number | null
}

/**
 * Chama uma função de `premiere.jsx`. Todos os painéis dividem o mesmo ExtendScript, e outro pode trocar
 * ou apagar as nossas: a resposta traz a versão, e a que não for a nossa pede outra instalação.
 */
async function chamar<T>(nome: string, dados: unknown = {}): Promise<T> {
  const pedido = `$.global.comOliverzynQuale.chamar(${escapar(nome)}, ${escapar(dados)})`
  let texto = ''
  const pedir = async () => {
    texto = await rodar(pedido)
    try {
      const r = JSON.parse(texto) as Resposta<T> | null
      return r?.versao === VERSAO ? r : null
    } catch {
      return null
    }
  }
  let r = instalou ? await pedir() : null
  if (!r) {
    // O que o Premiere devolve aqui não diz se deu certo. Quem diz é o pedido seguinte.
    const aoInstalar = trechoDaFalha(await rodar(INSTALAR))
    r = await pedir()
    if (!r) {
      // Sem o eval, como a prova fez e funcionou.
      await rodar(PROGRAMA)
      r = await pedir()
    }
    if (!r) throw new Error(`${nome}: respondeu "${texto}"; ao instalar, ${aoInstalar}`)
    instalou = true
  }
  if (r.erro === undefined) return r.valor as T
  const motivo = /^(?:Error: )?QUALE:(.+)$/.exec(r.erro)?.[1]
  throw motivo
    ? new ErroDoPainel(motivo as Motivo)
    : new Error(`${nome}, linha ${r.linha ?? '?'}: ${r.erro}`)
}

type Retorno<T> = (e: Error | null, valor: T) => void
/** Do Node, só o que lê um arquivo. */
interface Disco {
  open(caminho: string, modo: 'r', ok: Retorno<number>): void
  close(fd: number, ok: Retorno<void>): void
  fstat(fd: number, ok: Retorno<{ size: number; mtimeMs: number }>): void
  read(fd: number, para: Uint8Array, de: number, n: number, onde: number, ok: Retorno<number>): void
}
const prometer = <T>(pedir: (ok: Retorno<T>) => void) =>
  new Promise<T>((ok, falhou) => pedir((e, valor) => (e ? falhou(e) : ok(valor))))

async function abrirArquivo(caminho: string): Promise<Arquivo> {
  const exigir = janela.cep_node?.require ?? janela.require
  if (!exigir) throw foraDoPremiere()
  const disco = exigir('fs') as Disco
  // O erro do Node traz o caminho do arquivo da pessoa, que não precisa aparecer.
  const ilegivel = () => {
    throw new ErroDoPainel('ilegivel')
  }
  const fd = await prometer<number>((ok) => disco.open(caminho, 'r', ok)).catch(ilegivel)
  const fechar = () => prometer<void>((ok) => disco.close(fd, ok)).catch(() => {})
  const { size, mtimeMs } = await prometer<{ size: number; mtimeMs: number }>((ok) =>
    disco.fstat(fd, ok),
  ).catch(async () => {
    await fechar()
    return ilegivel()
  })
  let lendo = Promise.resolve()
  let fechado = false
  return {
    versao: `${size}-${mtimeMs}`,
    tamanho: size,
    async ler(de, ate) {
      if (fechado) return ilegivel()
      const bytes = new Uint8Array(ate - de)
      const ler = async () => {
        for (let lidos = 0; lidos < bytes.length;) {
          const n = await prometer<number>((ok) =>
            disco.read(fd, bytes, lidos, bytes.length - lidos, de + lidos, ok),
          )
          if (!n) return ilegivel()
          lidos += n
        }
      }
      const esta = ler()
      lendo = Promise.allSettled([lendo, esta]).then(() => {})
      await esta
      return bytes
    },
    // O Node pode dar o número de um arquivo fechado a outro: a leitura que já saiu termina antes.
    async fechar() {
      fechado = true
      await lendo
      await fechar()
    },
  }
}

export const adobe: Adobe = {
  selecionados: () => chamar<Selecao>('selecionados'),
  deNovo: (sequencia, ids) => chamar<Selecao>('deNovo', { sequencia, ids }),
  marcadores: (sequencia) => chamar<Marcador[]>('marcadores', { sequencia }),
  criarMarcadores: (sequencia, novos: MarcadorNovo[]) =>
    chamar<number>('criar', { sequencia, novos }),
  apagarMarcadores: (sequencia, quais) => chamar<number>('apagar', { sequencia, quais }),
  async irPara(sequencia, segundo) {
    await chamar('irPara', { sequencia, segundo })
  },
  abrirPagina(endereco) {
    if (!janela.cep) throw foraDoPremiere()
    if (endereco.startsWith('https://')) janela.cep.util.openURLInDefaultBrowser(endereco)
  },
  abrirArquivo,
}
