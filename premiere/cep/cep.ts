import instalar from './premiere.jsx?raw'

interface Cep {
  __adobe_cep__?: {
    evalScript(script: string, aoAcabar: (resposta: string) => void): void
    getCurrentApiVersion?(): string
  }
  cep?: { util: { openURLInDefaultBrowser(endereco: string): unknown } }
  cep_node?: No
  require?: No['require']
}
/** O Node do painel. Serve só para ler o arquivo do clipe e guardar o resultado da prova. */
interface No {
  require(nome: string): unknown
}
const janela = window as unknown as Cep

/** O script viaja como texto: os acentos vão escapados, para não depender da codificação. */
export const escapar = (dados: unknown) =>
  JSON.stringify(dados).replace(
    /[\u007f-\uffff]/g,
    (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`,
  )

const rodar = (script: string) =>
  new Promise<string>((ok, falhou) => {
    if (!janela.__adobe_cep__) return falhou(new Error('O painel está fora do Premiere.'))
    janela.__adobe_cep__.evalScript(script, ok)
  })

let instalado: Promise<string> | undefined

/** Chama uma função de `premiere.jsx`. */
export async function chamar<T>(nome: string, dados: unknown = {}): Promise<T> {
  await (instalado ??= rodar(`${instalar}\n;"instalado"`))
  const resposta = await rodar(`$.global.quale.chamar(${escapar(nome)}, ${escapar(dados)})`)
  let r: { valor?: T; erro?: string }
  try {
    r = JSON.parse(resposta) as typeof r
  } catch {
    throw new Error(`O Premiere respondeu: ${resposta}`)
  }
  if (r.erro !== undefined) throw new Error(r.erro)
  return r.valor as T
}

export const versaoDoCep = () => janela.__adobe_cep__?.getCurrentApiVersion?.() ?? null

export function abrirNoNavegador(endereco: string) {
  if (!janela.cep) throw new Error('O painel está fora do Premiere.')
  return janela.cep.util.openURLInDefaultBrowser(endereco)
}

type Retorno<T> = (e: Error | null, valor: T) => void
interface Arquivos {
  open(caminho: string, modo: string, ok: Retorno<number>): void
  close(fd: number, ok: Retorno<void>): void
  fstat(fd: number, ok: Retorno<{ size: number }>): void
  read(fd: number, para: Uint8Array, de: number, n: number, onde: number, ok: Retorno<number>): void
  readFileSync(caminho: string, codificacao: 'utf8'): string
  writeFileSync(caminho: string, dados: string): void
  statSync(caminho: string): { size: number }
  unlinkSync(caminho: string): void
}
const carregar = <T>(nome: string) => {
  const exigir = janela.cep_node?.require ?? janela.require
  if (!exigir) throw new Error('O painel está sem o Node.')
  return exigir(nome) as T
}
export const arquivos = () => carregar<Arquivos>('fs')
export const pastaTemporaria = () => carregar<{ tmpdir(): string }>('os').tmpdir()
export const versaoDoNode = () =>
  carregar<{ versions: Record<string, string> }>('process').versions.node

const prometer = <T>(pedir: (ok: Retorno<T>) => void) =>
  new Promise<T>((ok, falhou) => pedir((e, valor) => (e ? falhou(e) : ok(valor))))

export interface Aberto {
  tamanho: number
  ler(de: number, ate: number): Promise<Uint8Array<ArrayBuffer>>
  fechar(): Promise<void>
}

/** Abre o arquivo só para leitura, um pedaço de cada vez. */
export async function abrirArquivo(caminho: string): Promise<Aberto> {
  const fs = arquivos()
  const fd = await prometer<number>((ok) => fs.open(caminho, 'r', ok))
  const { size: tamanho } = await prometer<{ size: number }>((ok) => fs.fstat(fd, ok))
  return {
    tamanho,
    async ler(de, ate) {
      const bytes = new Uint8Array(ate - de)
      let lidos = 0
      while (lidos < bytes.length) {
        const n = await prometer<number>((ok) =>
          fs.read(fd, bytes, lidos, bytes.length - lidos, de + lidos, ok),
        )
        if (!n) throw new Error('O arquivo acabou antes do esperado.')
        lidos += n
      }
      return bytes
    },
    fechar: () => prometer<void>((ok) => fs.close(fd, ok)),
  }
}
