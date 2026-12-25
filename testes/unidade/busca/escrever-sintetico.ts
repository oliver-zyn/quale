// Escreve o áudio de videoSintetico() em f32le, para o gerar.sh dos vídeos de teste.
import { writeSync } from 'node:fs'
import { videoSintetico } from './sintetico.ts'

const bytes = new Uint8Array(videoSintetico().buffer)
for (let de = 0; de < bytes.length;) de += writeSync(1, bytes, de)
