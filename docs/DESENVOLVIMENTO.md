# Desenvolvimento

## Comandos

Precisa do Node.js 24 e, para os testes de tela, do Google Chrome.

```bash
npm ci
npm run dev        # abre em http://localhost:5173
npm run build      # gera o site em dist/
npm run tipos      # checagem de tipos
npm test           # testes de unidade
npm run premiere   # gera o painel do Premiere em dist-premiere/
npm run test:tela  # testes no Chrome sem janela (rode o build e o premiere antes)
npm run wasm       # recompila src/busca/wasm/casar.as.ts (só depois de mexer nele)
```

## Testes

Os de unidade ficam em `testes/unidade/` e rodam no Vitest. Os de tela ficam em `testes/tela/` e rodam no Playwright, que sobe sozinho o site pronto na porta 3297 e o servidor de desenvolvimento na 4297.

O painel do Premiere é testado sem o Premiere: `testes/apoio/premiere.ts` imita as funções da Adobe e roda o `premiere.jsx` de verdade. Os testes do instalador usam um registro de mentira e só rodam no Windows.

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
| `premiere/` | O [painel do Premiere](#o-painel-do-premiere) |
| `testes/apoio/casos.ts` | Vídeos de sons conhecidos, para testar as telas |
| `testes/videos/` | Vídeos de teste |

## O painel do Premiere

`premiere/` usa a busca e a leitura de áudio do site. Só `premiere/cep/` conhece o Premiere; o resto fala com ele por `premiere/adobe.ts`. A Adobe pretende aposentar este formato, o CEP, até o fim de 2029: a troca pelo seguinte, o UXP, é escrever outra pasta como `cep/` e outro empacotador.

| Arquivo | O que tem |
| --- | --- |
| `cep/premiere.jsx` | Roda dentro do Premiere, em ExtendScript (JavaScript de 1999, só com ASCII) |
| `cep/cep.ts` | Chama o `premiere.jsx`, lê o arquivo do clipe pelo Node e abre a página no navegador |
| `tempo.ts` | Do segundo do arquivo ao da linha do tempo: corte, posição e velocidade |
| `marcadores.ts` | O que já foi marcado, o que falta e quais marcadores são do Qualé |
| `remendos.ts` | O que a busca usa e o navegador do CEP 12 (Chromium 99) não tem |
| `painel/` | A tela |
| `montar.ts` | Junta tudo em uma página sem nenhum pedido de rede e faz o zip |
| `COMO-INSTALAR.txt` | O guia que vai no zip |

Medido no Premiere 26.0.0, e não documentado:

- A entrada e a saída de um clipe acelerado vêm no tempo da linha, já divididas pela velocidade. Invertido é recusado; abaixo de 100% não foi medido, e o painel avisa.
- Criar e apagar marcadores não entra no Ctrl+Z, mas `setColorByIndex` entra. Por isso o "Talvez" é um marcador de link, que já nasce laranja.
- O marcador do Qualé é reconhecido pelo comentário. Se a pessoa muda o nome ou o comentário, ele passa a ser dela.

### Versão nova do painel

1. Mude `VERSAO` em [`premiere/montar.ts`](../premiere/montar.ts) e faça o merge na `main`.
2. Na `main` atualizada, rode `npm ci` e `npm run premiere`.
3. Publique o zip, trocando `X.Y.Z` pela versão:

```bash
gh release create premiere-vX.Y.Z dist-premiere/quale-premiere.zip --title "Painel do Premiere X.Y.Z" --notes "O que mudou"
```

O link de download do README aponta para o release mais recente do repositório, então todo release precisa levar um `quale-premiere.zip`.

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
