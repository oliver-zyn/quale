# Qualé

Site que acha os efeitos sonoros usados em um vídeo e diz o nome e a página de cada um, para quem edita vídeos.

**No ar:** https://quale.oliverzyn.com

![A página inicial do Qualé, com as ondas dos sons de exemplo e o botão de escolher o vídeo](docs/demo.webp)

## Funcionalidades

- Lista dos sons achados no vídeo, na ordem em que tocam, com "Talvez" nos duvidosos.
- Apertar um som toca só aquele pedaço do vídeo, e a lupa mostra a onda dele de perto, com o nome.
- O som que se repete três vezes ou mais ocupa uma linha só, e as horas dele ficam na lupa.
- O que faltou se acha marcando o trecho: o site mostra até cinco sons mais parecidos.
- Se nenhum servir, "Pedir para incluir" copia um pedido pronto para mandar a quem cuida do site.
- Botão para abrir a página do som e, nos já certos ou confirmados, para copiar o nome e salvar.
- "Meus sons" guarda no navegador os sons salvos, sem conta, e a lista pode ser baixada e aberta de novo.

Tudo acontece no navegador: o vídeo não sai do computador.

**No Premiere:** um painel acha os efeitos sonoros do clipe selecionado na linha do tempo e cria um marcador em cada um. É para Windows e Premiere Pro 2025 ou mais novo.

- [Baixar o painel](https://github.com/oliver-zyn/quale/releases/latest/download/quale-premiere.zip) (arquivo zip: extraia tudo antes de instalar)
- [Como instalar e usar](premiere/COMO-INSTALAR.txt)

**Limites:** vídeos de até 30 minutos e 2 GB, em MP4, MOV ou WebM. Em alguns navegadores ou formatos de áudio, o limite cai para 5 minutos e 500 MB ([quando](docs/BUSCA.md#limites)).

## Stack

- React, TypeScript e Vite, num site estático, sem servidor de aplicação nem banco
- Web Workers e WebAssembly (escrito em AssemblyScript) para a busca
- Mediabunny para ler o áudio do vídeo
- CEP e ExtendScript no painel do Premiere
- Vitest e Playwright
- Docker com static-web-server

## Como rodar

Requer Node.js 24.

```bash
npm ci
npm run dev            # http://localhost:5173
npm run premiere       # o painel do Premiere, em dist-premiere/quale-premiere.zip
```

## Testes

Os testes de tela precisam do Google Chrome e usam o site e o painel prontos, por isso eles vêm antes.

```bash
npm run tipos && npm test                                  # tipos e unidade
npm run build && npm run premiere && npm run test:tela     # telas, no Chrome sem janela
```

Todos rodam em cada pull request. Detalhes em [docs/DESENVOLVIMENTO.md](docs/DESENVOLVIMENTO.md#testes).

## Publicar

Cada push na `main` roda os testes, gera a imagem Docker (`ghcr.io/oliver-zyn/quale`) e faz o deploy numa VPS por SSH. Detalhes em [docs/DESENVOLVIMENTO.md](docs/DESENVOLVIMENTO.md#publicar).

## Documentação

- [Busca](docs/BUSCA.md): como o som é reconhecido, o catálogo e os limites.
- [Desenvolvimento](docs/DESENVOLVIMENTO.md): comandos, testes, estrutura, painel do Premiere, sons da abertura e publicação.

## Créditos

- A letra é a [Familjen Grotesk](https://github.com/Familjen-Sthlm/Familjen-Grotesk), sob a SIL Open Font License 1.1 ([texto](src/fontes/OFL.txt)).
- O arquivo dos vídeos é lido pela [Mediabunny](https://mediabunny.dev), sob a MPL 2.0.
- Os nomes e as páginas dos sons são do [MyInstants](https://www.myinstants.com) e do [SoundBible](https://soundbible.com).
- O único áudio de sons que o site hospeda são dez gravações do SoundBible na abertura, sob a [Creative Commons Attribution 3.0](https://creativecommons.org/licenses/by/3.0/), com o autor de cada uma em [`src/abertura/sons.ts`](src/abertura/sons.ts).

O site pronto leva essas licenças e os créditos em `licencas.txt`. O painel do Premiere leva as licenças do que usa.

## Status

No ar e em desenvolvimento.
