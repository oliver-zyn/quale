import type { Espectro } from '../busca/contrato.ts'
import { criarEspectro } from '../busca/espectro.ts'
import type { Conversor } from './conversor.ts'
import { criarConversor } from './conversor.ts'
import { criarVolumes } from './onda.ts'

/** O que fica do áudio de um vídeo depois de lido: o áudio mesmo não é guardado. */
export interface Medidas {
  espectro: Espectro
  volumes: Float32Array<ArrayBuffer>
}

/**
 * O dobro da taxa da busca, que lê as duas sem converter. Ao converter para 22.050 Hz, o Chrome tira
 * até 5 dB acima de 8 kHz, onde estão muitos dos pontos que reconhecem um som.
 */
export const TAXA = 44_100
/** Segundos. O instante de um bloco vem arredondado; só uma diferença maior é um buraco no áudio. */
const FOLGA = 0.04
/** Segundos de áudio aceitos depois do fim do vídeo. */
const SOBRA = 1

/** Mede um áudio que chega em blocos, cada um com o seu instante no vídeo. */
export function medir(duracao: number) {
  const espectro = criarEspectro(TAXA)
  const volumes = criarVolumes(TAXA)
  let conversor: Conversor | undefined
  let taxa = 0
  /** Amostras já medidas, a `TAXA`. */
  let medidas = 0
  /** O trecho convertido de uma vez só: onde ele começa, em segundos, e quantas amostras já tem. */
  let origem = 0
  let recebidas = 0
  /** No começo e depois de um pedaço que saiu inteiro, o próximo entra no instante exato. */
  let acertando = true

  const guardar = (amostras: Float32Array) => {
    medidas += amostras.length
    espectro.por(amostras)
    volumes.por(amostras)
  }
  const converter = (amostras: Float32Array) => {
    recebidas += amostras.length
    guardar(conversor!.por(amostras))
  }

  return {
    /** Um bloco em um canal. `instante` é o segundo do vídeo em que ele começa. */
    por(amostras: Float32Array, taxaDoBloco: number, instante: number) {
      // Um instante absurdo num arquivo estragado viraria horas de silêncio.
      if (instante > duracao + SOBRA) return
      if (taxaDoBloco !== taxa) {
        if (conversor) guardar(conversor.fim())
        conversor = criarConversor(taxaDoBloco, TAXA)
        taxa = taxaDoBloco
        origem = medidas / TAXA
        recebidas = 0
      }
      const falta = instante - (origem + recebidas / taxa)
      let bloco = amostras
      if (acertando || Math.abs(falta) > FOLGA) {
        let silencio = Math.round(falta * taxa)
        // O que se repete, ou vem antes do começo do vídeo, sai.
        if (silencio < 0) bloco = amostras.subarray(Math.min(-silencio, amostras.length))
        for (; silencio > 0; silencio -= taxa)
          converter(new Float32Array(Math.min(silencio, taxa)))
      }
      acertando = !bloco.length
      converter(bloco)
    },
    fim(): Medidas {
      if (conversor) guardar(conversor.fim())
      return { espectro: espectro.fim(), volumes: volumes.fim() }
    },
  }
}
