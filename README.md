# Qualé

**No ar:** https://quale.oliverzyn.com

Site que acha os efeitos sonoros usados em um vídeo e diz o nome e a página de cada um, para quem edita vídeos. Tudo acontece no navegador: o vídeo não sai do computador.

A busca nos vídeos da pessoa **ainda não está ligada**. Hoje o site abre o vídeo, mostra a onda, toca e marca trechos; o resultado de uma busca aparece em "Ver com um exemplo".

## Como rodar

Precisa do Node 24 e, para os testes de tela, do Google Chrome.

```bash
npm ci
npm run dev        # abre em http://localhost:5173
npm run build      # gera o site em dist/
npm run tipos      # checagem de tipos
npm test           # testes de unidade
npm run test:tela  # testes no Chrome escondido (rode o build antes)
```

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
| `src/busca/` | O contrato da busca e `ligada.ts`, o único arquivo que muda para ligar a busca de verdade |
| `src/midia/` | Abrir o vídeo, ler o áudio, tocar e desenhar a onda |
| `src/exemplo/` | O exemplo animado, com os sons gerados e a busca de mentira |
| `src/lista/` | "Meus sons": guardar no navegador, baixar e abrir a lista |
| `src/telas/` e `src/pecas/` | As telas e os botões |
| `src/estilo/tokens.css` | Todas as cores e medidas |
| `src/site.ts` | O nome, a descrição e o endereço do site |
| `testes/videos/` | Vídeos de teste, refeitos por `gerar.sh` |

## Limites

- Vídeos de até 500 MB e 10 minutos, em MP4, MOV ou WebM.
- O site pronto traz uma política de segurança que proíbe qualquer pedido para fora. Ela fica em `vite.config.ts`.

A letra é a Zilla Slab, sob a SIL Open Font License 1.1 (`src/fontes/OFL.txt`). O índice dos vídeos é lido pela [Mediabunny](https://mediabunny.dev), sob a MPL 2.0. O site pronto leva essas licenças em `licencas.txt`.
