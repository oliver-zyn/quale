# Busca

## Como a busca funciona

O catálogo, [`src/busca/catalogo.qcat`](../src/busca/catalogo.qcat), tem de cada som o nome, a página e uma impressão digital: até 440 pontos do espectro, que não dão para ouvir nem para refazer o som. Ele e a busca só são baixados quando alguém abre um vídeo.

Um Web Worker lê o áudio do vídeo aos poucos e guarda só o que o site usa dele: o volume por frequência e instante, uns 10 MB a cada 15 minutos, e o volume geral, para desenhar a onda. A página entrega a primeira medida a até quatro outros Web Workers, cada um com uma parte do catálogo. Eles contam, em cada instante, quantos pontos do som concordam com o vídeo; a nota é o quanto isso se destaca do resto do próprio vídeo. Os cortes de "certo" e de "talvez" e os outros ajustes da busca estão em [`src/busca/parametros.ts`](../src/busca/parametros.ts). A conta pesada é o [`casar.as.ts`](../src/busca/wasm/casar.as.ts), em WebAssembly.

Trocar o catálogo é trocar o arquivo, desde que ele seja feito com os mesmos parâmetros. O site recusa abrir a busca se não forem. O formato está em [`src/busca/catalogo.ts`](../src/busca/catalogo.ts).

## Limites

- Vídeos de até 2 GB e 30 minutos, em MP4, MOV ou WebM.
- No navegador que não tem `AudioDecoder`, ou que não lê aos poucos o tipo de áudio do arquivo, o limite é de 500 MB e 5 minutos: o arquivo e o áudio inteiros passam pela memória.

- No [painel do Premiere](DESENVOLVIMENTO.md#o-painel-do-premiere), 2 GB e 30 minutos contam o arquivo inteiro, mesmo que o clipe use só um pedaço: a nota compara cada som com o resto do vídeo, e um pedaço curto teria pouco resto. Os outros clipes do mesmo arquivo respondem na hora.

Os números estão em [`src/midia/limites.ts`](../src/midia/limites.ts) e [`src/midia/leitura.ts`](../src/midia/leitura.ts).

## O que o site pode pedir

O site pronto traz uma política de segurança que proíbe qualquer pedido para fora dele. Ela fica em [`vite.config.ts`](../vite.config.ts) e, para os Web Workers, no cabeçalho de [`sws.toml`](../sws.toml). No `npm run dev` ela não vale.
