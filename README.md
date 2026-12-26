# Qualé

**No ar:** https://quale.oliverzyn.com

Site que acha os efeitos sonoros usados em um vídeo e diz o nome e a página de cada um, para quem edita vídeos. Tudo acontece no navegador: o vídeo não sai do computador.

Abra um vídeo e cada som conhecido vira um botão de uma mesa de sons, com "Talvez" nos duvidosos. Apertar o botão toca só aquele pedaço do vídeo. A cor é o tom do som, do grave (roxo) ao agudo (amarelo), e a mesma cor pinta a onda onde ele toca. O que faltou se acha marcando o trecho: o site mostra os cinco sons mais parecidos.

## Como rodar

Precisa do Node 24 e, para os testes de tela, do Google Chrome.

```bash
npm ci
npm run dev        # abre em http://localhost:5173
npm run build      # gera o site em dist/
npm run tipos      # checagem de tipos
npm test           # testes de unidade
npm run test:tela  # testes no Chrome escondido (rode o build antes)
npm run wasm       # recompila src/busca/wasm/casar.as.ts (só depois de mexer nele)
```

## Como a busca funciona

O catálogo, `src/busca/catalogo.qcat`, tem de cada som o nome, a página e uma impressão digital: 440 pontos do espectro, que não dão para ouvir nem para refazer o som. Ele e a busca só são baixados quando alguém abre um vídeo.

Um Web Worker lê o áudio do vídeo aos poucos e guarda só o volume por frequência e instante, uns 11 MB a cada 15 minutos. A página entrega essa medida a até quatro outros, cada um com uma parte do catálogo. Eles contam, em cada instante, quantos pontos do som concordam com o vídeo; a nota é o quanto isso se destaca do resto do próprio vídeo. Os cortes de "certo" e de "talvez" e todos os outros números estão em `src/busca/parametros.ts`. A conta pesada é o `casar.as.ts`, em WebAssembly.

Trocar o catálogo é trocar o arquivo, desde que ele seja feito com os mesmos parâmetros. O site recusa abrir a busca se não forem. O formato está em `src/busca/catalogo.ts`.

## De onde vem a cor de cada som

O tom foi medido no áudio de cada som do catálogo, fora daqui: a média, em oitavas, das frequências dos primeiros 5 segundos, pesadas pelo que o ouvido escuta (curva A). Os cortes entre as cinco cores são 800, 1.100, 1.400 e 1.900 Hz. O resultado é o `src/tons/tons.bin`, de 6 kB, com três bytes por som: o resumo do endereço da página dele. Som que não está lá fica na cor neutra. O formato está em `src/tons/tons.ts`.

Trocar o catálogo pede um `tons.bin` novo. Sem ele, os sons novos ficam na cor neutra.

## Os sons da abertura

Os dez botões da primeira tela tocam gravações do SoundBible, sob a Creative Commons Attribution 3.0. São os únicos áudios que o site hospeda, em `src/abertura/sons/`, e cada um só é baixado quando alguém aperta o botão dele. A lista, em `src/abertura/sons.ts`, tem o autor e a página de cada som: dela saem os botões, a página de créditos e o trecho do `licencas.txt`.

Som novo precisa de licença que permita hospedar, do crédito na lista e de um MP3 de até 80 kB e uns 5 segundos, sem estalo nas pontas e com volume perto de -18 LUFS (o maior trecho de 400 ms). Os que são só estalos, como o da câmera, ficam em -21.

## Como publicar

Cada merge na `main` publica o site: o `deploy.yml` roda os testes, gera a imagem Docker (`ghcr.io/oliver-zyn/quale`) e pede o deploy na VPS por SSH, com os segredos do ambiente `producao`. Para voltar atrás, reverta o commit na `main`: uma imagem antiga não alcança quem já abriu a nova. O cache e os cabeçalhos ficam em `sws.toml`.

Para conferir a imagem na máquina, em http://localhost:3310:

```bash
docker build -t quale .
docker run --rm -p 3310:8080 -e SERVER_PORT=8080 --memory 64m --cpus 0.5 quale
```

## Onde fica cada coisa

| Pasta | O que tem |
| --- | --- |
| `src/busca/` | A busca: o catálogo, a comparação e os Web Workers. As telas só conhecem `contrato.ts` e `ligada.ts` |
| `src/midia/` | Abrir o vídeo, ler o áudio, tocar e desenhar a onda |
| `src/tons/` | O tom de cada som, que dá a cor dos botões |
| `src/abertura/` | Os sons dos botões da abertura: as gravações, os créditos e quem toca |
| `src/lista/` | "Meus sons": guardar no navegador, baixar e abrir a lista |
| `src/telas/` e `src/pecas/` | As telas e os botões |
| `src/estilo/tokens.css` | Todas as cores e medidas |
| `src/site.ts` | O nome, a descrição e o endereço do site |
| `testes/apoio/casos.ts` | Vídeos de sons conhecidos, para testar as telas: o teste troca o Web Worker da busca na rede |
| `testes/videos/` | Vídeos de teste, refeitos por `gerar.sh` |

## Limites

- Vídeos de até 2 GB e 30 minutos, em MP4, MOV ou WebM. No navegador que não tem `AudioDecoder`, ou que não lê aos poucos o tipo de áudio do arquivo, 500 MB e 5 minutos.
- O site pronto traz uma política de segurança que proíbe qualquer pedido para fora. Ela fica em `vite.config.ts` e, para os Web Workers, no cabeçalho de `sws.toml`.

A letra é a Gabarito, sob a SIL Open Font License 1.1 (`src/fontes/OFL.txt`). O arquivo dos vídeos é lido pela [Mediabunny](https://mediabunny.dev), sob a MPL 2.0. Os nomes e as páginas dos sons são do [MyInstants](https://www.myinstants.com) e do [SoundBible](https://soundbible.com); o único áudio deles aqui são as dez gravações da abertura. O site pronto leva essas licenças e os créditos em `licencas.txt`.
