import type { Trecho } from '../busca/contrato.ts'
import { tempo } from './texto.ts'

export const textoDoPedido = (video: string, { ini, fim }: Trecho, descricao: string) =>
  [
    'Falta um som no catálogo.',
    `Vídeo: ${video}`,
    `Trecho: ${tempo(ini)} a ${tempo(fim)}`,
    `Como é: ${descricao.trim()}`,
  ].join('\n')
