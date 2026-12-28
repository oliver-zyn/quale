# Desenvolvimento

## Comandos

Precisa do Node.js 24 e, para os testes de tela, do Google Chrome.

```bash
npm ci
npm run dev        # abre em http://localhost:5173
npm run build      # gera o site em dist/
npm run tipos      # checagem de tipos
npm test           # testes de unidade
npm run test:tela  # testes no Chrome sem janela (rode o build antes)
npm run wasm       # recompila src/busca/wasm/casar.as.ts (só depois de mexer nele)
```

## Testes

Os de unidade ficam em `testes/unidade/` e rodam no Vitest. Os de tela ficam em `testes/tela/` e rodam no Playwright, que sobe sozinho o site pronto na porta 3297 e o servidor de desenvolvimento na 4297.

`testes/apoio/casos.ts` tem vídeos de sons conhecidos, para testar as telas: o teste troca o Web Worker da busca na rede. Os vídeos de teste ficam em `testes/videos/` e são refeitos por `gerar.sh`, que precisa do ffmpeg.

## Onde fica cada coisa

| Pasta | O que tem |
| --- | --- |
| `src/busca/` | A [busca](BUSCA.md): o catálogo, a comparação e os Web Workers. As telas só conhecem `contrato.ts` e `ligada.ts` |
| `src/midia/` | Abrir o vídeo, ler o áudio, tocar, o volume do site e a conta da onda |
| `src/abertura/` | Os sons da abertura: as gravações, os créditos e quem toca |
| `src/lista/` | "Meus sons": guardar no navegador, baixar e abrir a lista |
| `src/telas/` e `src/pecas/` | As telas e as peças delas: a lupa, a lista, os botões |
| `src/estilo/tokens.css` | Todas as cores e medidas |
| `src/site.ts` | O nome, a descrição e o endereço do site |
| `testes/apoio/casos.ts` | Vídeos de sons conhecidos, para testar as telas |
| `testes/videos/` | Vídeos de teste |

## Os sons da abertura

As dez ondas da primeira tela tocam gravações do SoundBible, sob a [Creative Commons Attribution 3.0](https://creativecommons.org/licenses/by/3.0/). São os únicos áudios de sons que o site hospeda, em `src/abertura/sons/`, e cada um só é baixado quando alguém aperta a onda dele. A lista, em [`src/abertura/sons.ts`](../src/abertura/sons.ts), tem o autor, a página e o desenho da onda de cada som, que um teste confere com a gravação: dela saem as ondas, a página de créditos e o trecho do `licencas.txt`.

Som novo precisa de licença que permita hospedar, do crédito na lista e de um MP3 de até 80 kB e uns 5 segundos, sem estalo nas pontas e com volume perto de -18 LUFS (o maior trecho de 400 ms). Os que são só estalos, como o da câmera, ficam em -21.

## Publicar

Cada push na `main` publica o site: o [`deploy.yml`](../.github/workflows/deploy.yml) roda os testes, gera a imagem Docker (`ghcr.io/oliver-zyn/quale`) e pede o deploy na VPS por SSH, com os segredos do ambiente `producao`. Para voltar atrás, reverta o commit na `main`: uma imagem antiga não alcança quem já abriu a nova. O cache e os cabeçalhos ficam em [`sws.toml`](../sws.toml).

Para conferir a imagem na máquina, em http://localhost:3310:

```bash
docker build -t quale .
docker run --rm -p 3310:8080 -e SERVER_PORT=8080 --memory 64m --cpus 0.5 quale
```
