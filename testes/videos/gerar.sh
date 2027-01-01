#!/usr/bin/env bash
# Refaz os vídeos de teste. Precisa do ffmpeg.
# O principal tem 6 s: ruído baixo o tempo todo e um apito forte aos 2 s e aos 4 s.
set -euo pipefail
cd "$(dirname "$0")"
imagem="testsrc=s=180x320:r=12:d=6"
som="aevalsrc='0.01*(random(0)-0.5)+0.6*sin(2*PI*880*t)*(between(t,2,2.4)+between(t,4,4.4))':s=44100:d=6"
h264=(-c:v libx264 -preset veryslow -crf 34 -pix_fmt yuv420p)
vp9=(-c:v libvpx-vp9 -crf 45 -b:v 0 -pix_fmt yuv420p)
f() { ffmpeg -v error -y "$@"; }

f -f lavfi -i "$imagem" -f lavfi -i "$som" "${h264[@]}" -c:a aac -b:a 48k -movflags +faststart com-som.mp4
f -f lavfi -i "$imagem" -f lavfi -i "$som" "${vp9[@]}" -c:a libopus -b:a 32k com-som.webm
# Gravado no navegador, o WebM sai sem a duração: escrever num cano dá o mesmo resultado.
f -f lavfi -i "$imagem" -f lavfi -i "$som" "${vp9[@]}" -c:a libopus -b:a 32k -f webm pipe:1 | cat > sem-duracao.webm
f -f lavfi -i "$imagem" "${h264[@]}" -an sem-audio.mp4
f -f lavfi -i "$imagem" -an "${vp9[@]}" sem-audio.webm
# A faixa de som começa 2 s depois da imagem, com o apito aos 4 s do vídeo.
apito="aevalsrc='0.6*sin(2*PI*880*t)*between(t,2,2.4)':s=44100:d=4"
f -f lavfi -i "$imagem" -itsoffset 2 -f lavfi -i "$apito" "${h264[@]}" -c:a aac -b:a 48k som-atrasado.mp4
f -f lavfi -i "$imagem" -itsoffset 2 -f lavfi -i "$apito" "${vp9[@]}" -c:a libopus -b:a 32k som-atrasado.webm
# Vermelho e, dos 3 s em diante, azul. O apito aos 4 s só toca no canal direito.
f -f lavfi -i "color=red:s=180x320:r=12:d=3" -f lavfi -i "color=blue:s=180x320:r=12:d=3" \
  -f lavfi -i "aevalsrc='0|0.6*sin(2*PI*880*t)*between(t,4,4.4)':s=44100:d=6" \
  -filter_complex "[0][1]concat[v]" -map "[v]" -map 2 "${h264[@]}" -c:a aac -b:a 64k canal-direito.mp4
# Áudio que o Chrome não lê.
f -f lavfi -i "$imagem" -f lavfi -i "$som" "${h264[@]}" -c:a alac -ar 8000 audio-desconhecido.mov
f -f lavfi -i "testsrc=s=320x180:r=12:d=60" -f lavfi -i "anoisesrc=a=0.02:d=60" "${h264[@]}" -crf 45 -c:a aac -b:a 24k um-minuto.mp4
f -f lavfi -i "color=s=32x32:r=1:d=301" -f lavfi -i "anullsrc=r=8000:cl=mono" -t 301 "${vp9[@]}" -c:a libopus -b:a 6k -frame_duration 60 longo.webm
# Meia hora quase muda, com um apito aos 29 min, e um minuto a mais do que o site aceita.
mudo="color=s=32x32:r=1/10"
f -f lavfi -i "$mudo:d=1799" -f lavfi -i "aevalsrc='0.6*sin(2*PI*880*t)*between(t,1740,1743)':s=8000:d=1799" \
  "${h264[@]}" -c:a aac -b:a 8k meia-hora.mp4
f -f lavfi -i "$mudo:d=1860" -f lavfi -i "anullsrc=r=8000:cl=mono" -t 1860 "${h264[@]}" -c:a aac -b:a 8k mais-de-meia-hora.mp4
# Estéreo a 48.000 Hz, com o apito dos 4 s só no canal esquerdo.
f -f lavfi -i "$imagem" -f lavfi -i "aevalsrc='0.6*sin(2*PI*880*t)*between(t,4,4.4)|0':s=48000:d=6" \
  "${h264[@]}" -c:a aac -b:a 64k estereo-48.mov
# O áudio some por 0,8 s, e os pacotes seguintes guardam a hora certa.
buraco='noise=drop=gt(pts*tb\,2.6)*lt(pts*tb\,3.4)'
f -i com-som.webm -map 0 -c copy -bsf:a "$buraco" buraco.webm
f -i com-som.mp4 -map 0 -c copy -bsf:a "$buraco" buraco.mp4
# Para os testes que dizem à busca o que responder (testes/apoio/casos.ts): só a duração importa.
f -f lavfi -i "testsrc=s=180x320:r=12:d=22.5" -f lavfi -i "anoisesrc=a=0.02:d=22.5" "${h264[@]}" -crf 45 -c:a aac -b:a 24k dez-sons.mp4
f -f lavfi -i "testsrc=s=180x320:r=6:d=35" -f lavfi -i "anoisesrc=a=0.02:d=35" "${h264[@]}" -crf 48 -c:a aac -b:a 16k meio-minuto.mp4
# Deitado e com 15:56.
f -f lavfi -i "smptebars=s=320x180:r=1/4:d=956" -f lavfi -i "aevalsrc='0.4*sin(2*PI*440*t)*lt(mod(t,47),1)':s=8000:d=956" \
  "${h264[@]}" -c:a aac -b:a 8k quinze-minutos.mp4
# MKV, que algumas ferramentas entregam com nome de MP4. O Chrome lê.
f -f lavfi -i "$imagem" -itsoffset 2 -f lavfi -i "$apito" "${h264[@]}" -c:a aac -b:a 48k -f matroska mkv-com-outro-nome.mp4
# O áudio inventado dos testes da busca, com os sons do catálogo de mentira.
node ../unidade/busca/escrever-sintetico.ts | ffmpeg -v error -y -f lavfi -i "color=0x204060:s=64x112:r=5:d=40" \
  -f f32le -ar 22050 -ac 1 -i - "${h264[@]}" -c:a aac -ar 44100 -b:a 96k sintetico.mp4
# Para o painel do Premiere, com sons do catálogo de verdade: três claros, aos 3, aos 9 e aos 22 s, e um
# quase coberto pelo ruído, aos 16 s, que a busca acha com "Talvez".
sons=../../src/abertura/sons
f -f lavfi -i "color=0x204060:s=64x112:r=5:d=30" -i $sons/air-horn.mp3 -i $sons/cha-ching-register.mp3 \
  -i $sons/dun-dun-dun.mp3 -i $sons/sad-trombone.mp3 -filter_complex "anoisesrc=a=0.1:c=pink:d=30:seed=7[r];
    [1]adelay=3000:all=1[a];[2]adelay=9000:all=1[b];[3]volume=0.15,adelay=16000:all=1[c];[4]adelay=22000:all=1[d];
    [r][a][b][c][d]amix=5:normalize=0[som]" \
  -map 0 -map "[som]" "${h264[@]}" -c:a aac -ar 44100 -ac 1 -b:a 64k -t 30 quatro-sons.mp4
