import { acharBipes } from './bipe.ts'
import type { Achado } from './busca.ts'
import { BuscaNoVideo, nomearBipes, repartir } from './busca.ts'
import { type Casador, criarCasador } from './casador.ts'
import { type Catalogo, lerCatalogo } from './catalogo.ts'
import { calcularEspectro } from './espectro.ts'
import type { Andamento, Cancelamento, Pedido, Resposta, Servicos } from './mensagens.ts'
import { pausa } from './pausa.ts'

const escopo = self as unknown as {
  postMessage(r: Resposta, transferir?: Transferable[]): void
  onmessage: ((e: MessageEvent<Pedido | Cancelamento>) => void) | null
}

/** Milissegundos de conta entre uma pausa e outra, e entre um aviso de andamento e outro. */
const FOLEGO = 16
const AVISO = 100

let preparado: { catalogo: Catalogo; modulo: WebAssembly.Module; parte: number; partes: number }
let aberto: { video: number; busca: BuscaNoVideo } | undefined
const cancelados = new Set<number>()

class Cancelado extends Error {}

async function levar<T, R>(id: number, passos: Generator<T, R>, aoPasso?: (t: T) => void) {
  let desde = performance.now()
  for (;;) {
    if (cancelados.has(id)) throw new Cancelado()
    const p = passos.next()
    if (p.done) return p.value
    aoPasso?.(p.value)
    if (performance.now() - desde > FOLEGO) {
      await pausa()
      desde = performance.now()
    }
  }
}

/** Junta os avisos: um a cada `AVISO` milissegundos basta para a tela. */
function avisador(id: number) {
  let ultimo = -Infinity
  let achados: Achado[] = []
  return ({ parte, achados: novos }: Andamento) => {
    achados.push(...novos)
    if (parte < 1 && performance.now() - ultimo < AVISO) return
    ultimo = performance.now()
    escopo.postMessage({ tipo: 'andamento', id, andamento: { parte, achados } })
    achados = []
  }
}

function abrir(video: number, casador: Casador) {
  const { catalogo, parte, partes } = preparado
  aberto = { video, busca: new BuscaNoVideo(casador, repartir(catalogo.sons, parte, partes)) }
}

function buscaDo(video: number) {
  if (aberto?.video !== video) throw new Error('Este vídeo não está aberto.')
  return aberto.busca
}

async function atender(p: Pedido): Promise<Servicos[Pedido['servico']]['responde']> {
  // Antes de tudo: cancelar um pedido que ainda estava na fila não pode custar o vídeo aberto.
  if (cancelados.has(p.id)) throw new Cancelado()
  switch (p.servico) {
    case 'preparar': {
      const { modulo, parte, partes } = p
      preparado = { catalogo: await lerCatalogo(p.catalogo), modulo, parte, partes }
      return
    }
    case 'ler': {
      // Solta o vídeo de antes já, para os dois não ficarem na memória ao mesmo tempo.
      aberto = undefined
      const avisar = avisador(p.id)
      const casador = await levar(p.id, calcularEspectro(preparado.modulo, p.audio), (parte) =>
        avisar({ parte, achados: [] }),
      )
      abrir(p.video, casador)
      return {
        espectro: { quadros: casador.quadros, db: casador.db.slice() },
        bipes: nomearBipes(acharBipes(casador), preparado.catalogo),
      }
    }
    case 'abrir': {
      aberto = undefined
      const casador = criarCasador(preparado.modulo, p.espectro.quadros)
      casador.db.set(p.espectro.db)
      return abrir(p.video, casador)
    }
    case 'procurar':
      return levar(p.id, buscaDo(p.video).procurar(), avisador(p.id))
    case 'candidatos':
      return levar(p.id, buscaDo(p.video).candidatos(p.trecho), (achados) => {
        if (!achados) return
        const andamento = { parte: 0, achados }
        escopo.postMessage({ tipo: 'andamento', id: p.id, andamento })
      })
  }
}

/**
 * Um pedido por vez: abrir outro vídeo no meio de uma busca misturaria os dois. Só os parecidos com
 * um trecho do vídeo aberto não esperam, e dividem o tempo com a busca dele.
 */
let fila = Promise.resolve()

escopo.onmessage = ({ data: p }) => {
  if (p.servico === 'cancelar') {
    cancelados.add(p.id)
    return
  }
  const responder = async () => {
    try {
      escopo.postMessage({ tipo: 'pronto', id: p.id, resultado: await atender(p) })
    } catch (e) {
      // De um pedido cancelado ninguém espera resposta.
      if (!(e instanceof Cancelado)) {
        const mensagem = e instanceof Error ? e.message : String(e)
        escopo.postMessage({ tipo: 'erro', id: p.id, mensagem })
      }
    }
    cancelados.delete(p.id)
  }
  if (p.servico === 'candidatos' && aberto?.video === p.video) void responder()
  else fila = fila.then(responder)
}
