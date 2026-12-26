/**
 * Tudo o que se ajusta na busca. Taxa, salto, janela, faixas e frequências também vão no arquivo do
 * catálogo e têm de bater com ele.
 */
export const PARAMETROS = {
  /** Hz do áudio com que o catálogo foi feito. Salto e janela são contados nesta taxa. */
  taxa: 22_050,
  /** Amostras entre um quadro e o seguinte (11,6 ms). */
  salto: 256,
  /** Amostras de cada quadro. Tem de ser potência de 2. */
  janela: 1024,
  /** Faixas de frequência, na escala mel. */
  faixas: 64,
  freqMin: 80,
  freqMax: 11_000,
  /** Somado à energia antes do logaritmo, para o silêncio não virar menos infinito. */
  energiaMinima: 1e-9,

  /** Quadros que um molde cobre, no máximo: 1,2 s. */
  quadrosDoMolde: 103,
  /** Silêncio: o quadro abaixo disto, em dB, ou tantos dB abaixo do mais alto do vídeo. */
  silencio: -80,
  vaoDoSilencio: 60,

  /** Caixas de 1 dB para a diferença de volume entre o vídeo e o molde. Também em `casar.as.ts`. */
  caixas: 120,

  /** O destaque compara cada instante com os que estão de 5 a 51 quadros dele, dos dois lados. */
  vizinhanca: 47,
  alcance: 51,
  folgaDispersao: 0.01,
  /** A régua da nota não passa disto vezes a dispersão dos votos sem o destaque. */
  tetoDaRegua: 1.8,
  /** Do quartil de baixo até a mediana, em desvios de uma distribuição normal. */
  quartil: 0.674,
  /** Quadros de tolerância na distância entre os dois moldes do mesmo som. */
  folgaPar: 3,
  divisorPar: 1.414,
  /** Som sustentado: quanto os votos têm de passar do nono decil do vídeo para valer nota 6. */
  sobraDoSustentado: 0.5,
  notaDoSustentado: 6,

  /** Quadros apagados de cada lado de um achado antes de procurar o mesmo som de novo. */
  quadrosRepeticao: 60,
  /** Segundos em que dois achados contam como um só; fica o de nota maior. */
  separacao: 1,
  /** Segundos de cada lado de um bipe em que o som achado é o próprio bipe, com outro nome. */
  folgaDoBipe: 0.2,
  /** Nota a partir da qual o som é dado como certo, e a partir da qual é "talvez". */
  notaCerteza: 8,
  notaTalvez: 6,
  /**
   * A nota compara com o resto do vídeo; isto olha só para o som: quanto dos pontos dele tem de
   * concordar, em média nos dois moldes. Num vídeo com muito silêncio há pouco com que comparar, e
   * a exigência sobe.
   */
  acordoCerteza: 0.4,
  acordoTalvez: 0.25,
  /** Abaixo desta fração de quadros com som, o vídeo tem muito silêncio. */
  poucoSom: 0.8,

  /** Folga em segundos de cada lado de um trecho marcado. */
  folgaTrecho: 0.3,
} as const

/** O volume é guardado em inteiros de 1/64 dB. */
export const POR_DB = 64

export const segundos = (quadros: number) => (quadros * PARAMETROS.salto) / PARAMETROS.taxa
export const quadros = (segundos: number) => (segundos * PARAMETROS.taxa) / PARAMETROS.salto
