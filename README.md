# Qualé

**No ar:** https://quale.oliverzyn.com

Site que acha os efeitos sonoros usados em um vídeo e diz o nome e a página de cada um, para quem edita vídeos. Tudo acontece no navegador: o vídeo não sai do computador.

Abra um vídeo e os sons conhecidos aparecem na linha do tempo, com "Talvez" nos duvidosos. O que faltou se acha marcando o trecho: o site mostra os cinco sons mais parecidos.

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

A página lê o áudio do vídeo e o entrega a até quatro Web Workers, cada um com uma parte do catálogo. Eles contam, em cada instante, quantos pontos do som concordam com o vídeo; a nota é o quanto isso se destaca do resto do próprio vídeo. Os cortes de "certo" e de "talvez" e todos os outros números estão em `src/busca/parametros.ts`. A conta pesada é o `casar.as.ts`, em WebAssembly.

Trocar o catálogo é trocar o arquivo, desde que ele seja feito com os mesmos parâmetros. O site recusa abrir a busca se não forem. O formato está em `src/busca/catalogo.ts`.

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
| `src/exemplo/` | O exemplo animado, com os sons gerados e a busca de mentira |
| `src/lista/` | "Meus sons": guardar no navegador, baixar e abrir a lista |
| `src/telas/` e `src/pecas/` | As telas e os botões |
| `src/estilo/tokens.css` | Todas as cores e medidas |
| `src/site.ts` | O nome, a descrição e o endereço do site |
| `testes/videos/` | Vídeos de teste, refeitos por `gerar.sh` |

## Limites

- Vídeos de até 500 MB e 5 minutos, em MP4, MOV ou WebM.
- O site pronto traz uma política de segurança que proíbe qualquer pedido para fora. Ela fica em `vite.config.ts` e, para os Web Workers, no cabeçalho de `sws.toml`.

A letra é a Zilla Slab, sob a SIL Open Font License 1.1 (`src/fontes/OFL.txt`). O índice dos vídeos é lido pela [Mediabunny](https://mediabunny.dev), sob a MPL 2.0. Os nomes e as páginas dos sons são do [MyInstants](https://www.myinstants.com) e do [SoundBible](https://soundbible.com); nenhum áudio deles está aqui. O site pronto leva essas licenças em `licencas.txt`.
