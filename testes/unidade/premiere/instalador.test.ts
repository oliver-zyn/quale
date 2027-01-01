import { spawnSync } from 'node:child_process'
import {
  closeSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'

const CHAVE = 'HKCU\\Software\\Adobe\\CSXS.12'
type Registro = Record<string, Record<string, [tipo: string, dado: string]>>
/** No Windows, `Path` e `PATH` são a mesma variável, mas num objeto seriam duas. */
const ambiente = (trocas: Record<string, string>) => ({
  ...Object.fromEntries(Object.entries(process.env).filter(([n]) => !(n.toUpperCase() in trocas))),
  ...trocas,
})

// Os arquivos rodam de verdade, mas com uma pasta temporária no lugar da do usuário e um registro de
// mentira: nada desta máquina muda.
describe.runIf(process.platform === 'win32')('instalar e tirar', { timeout: 30_000 }, () => {
  let pasta: string
  const em = (...partes: string[]) => join(pasta, ...partes)
  const painel = () => em('José da Silva', 'Adobe', 'CEP', 'extensions', 'com.teste.painel')
  const registro = () => JSON.parse(readFileSync(em('registro.json'), 'utf8')) as Registro
  const comRegistro = (r: Registro) => writeFileSync(em('registro.json'), JSON.stringify(r))
  const rodar = (nome: string) => {
    const r = spawnSync('cmd.exe', ['/d', '/c', em('entrega', nome)], {
      env: ambiente({
        APPDATA: em('José da Silva'),
        'COMMONPROGRAMFILES(X86)': em('Sistema (x86)'),
        COMMONPROGRAMFILES: em('Sistema'),
        // O Windows refaz a de cima a partir desta.
        COMMONPROGRAMW6432: em('Sistema'),
      }),
      input: '\r\n',
      encoding: 'utf8',
    })
    return r.stdout
  }

  beforeEach(() => {
    pasta = mkdtempSync(join(tmpdir(), 'quale-instalador-'))
    mkdirSync(em('entrega', 'painel', 'CSXS'), { recursive: true })
    mkdirSync(em('José da Silva'))
    writeFileSync(em('entrega', 'painel', 'CSXS', 'manifest.xml'), '<versao-1/>')
    writeFileSync(em('entrega', 'painel', 'painel.html'), 'painel')
    copyFileSync(resolve('testes/apoio/reg-falso.mjs'), em('reg-falso.mjs'))
    writeFileSync(
      em('reg.cmd'),
      `@"${process.execPath}" "%~dp0reg-falso.mjs" "%~dp0registro.json" %*\r\n`,
    )
    for (const nome of ['instalar.cmd', 'tirar.cmd']) {
      const original = readFileSync(resolve('premiere/cep', nome), 'utf8')
      expect(original).toContain('set "REG=reg"')
      const trocado = original
        .replace('set "REG=reg"', () => `set "REG=call ${em('reg.cmd')}"`)
        .replaceAll('%ID%', 'com.teste.painel')
        .replaceAll('%NOME%', 'Painel de teste')
        .replace(/\r?\n/g, '\r\n')
      // Chamar o reg fora da variável mudaria o registro de quem roda os testes.
      expect(trocado).not.toMatch(/^\s*reg(\.exe)?\s/im)
      writeFileSync(em('entrega', nome), trocado)
    }
  })
  afterEach(() => rmSync(pasta, { recursive: true, force: true }))

  const ANTES: [string, Registro][] = [
    ['sem a chave', {}],
    ['com a chave vazia', { [CHAVE]: {} }],
    ['com outros valores na chave', { [CHAVE]: { LogLevel: ['REG_SZ', '1'] } }],
    ['já ligado', { [CHAVE]: { PlayerDebugMode: ['REG_SZ', '1'] } }],
    ['desligado, de outro tipo', { [CHAVE]: { PlayerDebugMode: ['REG_DWORD', '0x0'] } }],
  ]
  const PASTAS_DO_CEP: [string, string[]][] = [
    ['do usuário', ['José da Silva']],
    ['do sistema, de 64 bits', ['Sistema']],
    ['do sistema, de 32 bits', ['Sistema (x86)']],
  ]
  const outroEm = (base: string[]) => em(...base, 'Adobe', 'CEP', 'extensions', 'com.outro.painel')

  test.each(ANTES)('%s: instala, e tirar devolve tudo', (_, antes) => {
    comRegistro(antes)
    expect(rodar('instalar.cmd')).toContain('Pronto.')
    expect(readFileSync(join(painel(), 'painel.html'), 'utf8')).toBe('painel')
    expect(registro()[CHAVE]!.PlayerDebugMode).toEqual(['REG_SZ', '1'])

    expect(rodar('tirar.cmd')).toContain('Pronto.')
    expect(existsSync(painel())).toBe(false)
    expect(registro()).toEqual(antes)
  })

  test('instalar duas vezes troca a versão e ainda sabe como a chave estava', () => {
    comRegistro({})
    rodar('instalar.cmd')
    writeFileSync(join(painel(), 'sobra.txt'), 'da versão 1')
    writeFileSync(em('entrega', 'painel', 'CSXS', 'manifest.xml'), '<versao-2/>')
    expect(rodar('instalar.cmd')).toContain('Pronto.')
    expect(readFileSync(join(painel(), 'CSXS', 'manifest.xml'), 'utf8')).toBe('<versao-2/>')
    expect(readdirSync(painel()).sort()).toEqual(['CSXS', 'antes.txt', 'painel.html'])
    rodar('tirar.cmd')
    expect(registro()).toEqual({})
  })

  test('com o Premiere aberto, avisa e deixa tudo como estava', () => {
    comRegistro({})
    rodar('instalar.cmd')
    const instalado = registro()
    const arquivos = readdirSync(painel()).sort()
    for (const nome of ['instalar.cmd', 'tirar.cmd']) {
      const aberto = openSync(join(painel(), 'painel.html'), 'r')
      expect(rodar(nome)).toContain('Feche o Premiere')
      closeSync(aberto)
      expect(readdirSync(painel()).sort()).toEqual(arquivos)
      expect(registro()).toEqual(instalado)
    }
    expect(rodar('instalar.cmd')).toContain('Pronto.')
    expect(rodar('tirar.cmd')).toContain('Pronto.')
    expect(registro()).toEqual({})
    expect(readdirSync(join(painel(), '..'))).toEqual([])
  })

  test('tirar não mexe em outro painel nem no que outro programa pôs na chave', () => {
    comRegistro({})
    rodar('instalar.cmd')
    // Assinados: estes não precisam do PlayerDebugMode.
    const assinados = PASTAS_DO_CEP.map(([, base]) => outroEm(base))
    for (const pasta of assinados) {
      mkdirSync(join(pasta, 'META-INF'), { recursive: true })
      writeFileSync(join(pasta, 'META-INF', 'signatures.xml'), '')
    }
    const r = registro()
    comRegistro({ [CHAVE]: { ...r[CHAVE], LogLevel: ['REG_SZ', '4'] } })
    rodar('tirar.cmd')
    for (const pasta of assinados) expect(existsSync(pasta)).toBe(true)
    expect(registro()).toEqual({ [CHAVE]: { LogLevel: ['REG_SZ', '4'] } })
  })

  test.each(PASTAS_DO_CEP)(
    'outro painel sem assinatura na pasta %s: tirar deixa o PlayerDebugMode ligado',
    (_, base) => {
      for (const [, antes] of ANTES) {
        comRegistro(antes)
        rodar('instalar.cmd')
        mkdirSync(outroEm(base), { recursive: true })
        expect(rodar('tirar.cmd')).toMatch(/outro painel precisa dele[\s\S]*Pronto\./)
        expect(readdirSync(join(painel(), '..')).filter((n) => n !== 'com.outro.painel')).toEqual([])
        expect(existsSync(em('José da Silva', 'Adobe', 'CEP', 'com.teste.painel.saindo'))).toBe(false)
        expect(registro()[CHAVE]!.PlayerDebugMode).toEqual(['REG_SZ', '1'])
        rmSync(outroEm(base), { recursive: true })
      }
    },
  )

  test('sem a pasta do painel ao lado, ou sem nada instalado, avisa e não muda nada', () => {
    comRegistro({})
    expect(rodar('tirar.cmd')).toContain('não está instalado')
    rmSync(em('entrega', 'painel'), { recursive: true })
    expect(rodar('instalar.cmd')).toContain('extraia tudo')
    expect(registro()).toEqual({})
    expect(existsSync(painel())).toBe(false)
  })
})
