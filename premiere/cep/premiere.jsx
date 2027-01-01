// Roda dentro do Premiere, em ExtendScript: JavaScript de 1999, sem JSON, sem let nem const e sem as
// funcoes novas de lista. Este arquivo fica so com ASCII; os acentos chegam nos pedidos, escapados.
//
// Nao passe o formatador aqui. O ExtendScript nao separa as instrucoes como o navegador: um continue
// sem ponto e virgula junta com a linha de baixo, e o arquivo inteiro deixa de abrir. Por isso ha ponto
// e virgula em tudo, chaves em todo if e for, parenteses nas condicoes, e nenhum continue nem break.
//
// A versao vem de `cep.ts`, que confere assim se as funcoes que respondem sao mesmo estas.
$.global.comOliverzynQuale = (function () {
  var VERSAO = 'VERSAO_DAQUI';
  /** Segundos. */
  var MESMO_INSTANTE = 0.001;
  /** Mais itens do que isto nunca sao um clipe so. */
  var MAXIMO_DE_ITENS = 40;

  function escaparLetra(c) {
    return '\\u' + ('000' + c.charCodeAt(0).toString(16)).slice(-4);
  }
  function texto(s) {
    return '"' + String(s).replace(/["\\\x00-\x1f\x7f-\uffff]/g, escaparLetra) + '"';
  }
  function paraJson(v) {
    var partes = [];
    var i;
    if ((v === null) || (v === undefined)) {
      return 'null';
    }
    if (typeof v === 'number') {
      return (isFinite(v) ? String(v) : 'null');
    }
    if (typeof v === 'boolean') {
      return String(v);
    }
    if (v instanceof Array) {
      for (i = 0; i < v.length; i++) {
        partes.push(paraJson(v[i]));
      }
      return '[' + partes.join(',') + ']';
    }
    if (typeof v === 'object') {
      for (i in v) {
        if (v.hasOwnProperty(i)) {
          partes.push(texto(i) + ':' + paraJson(v[i]));
        }
      }
      return '{' + partes.join(',') + '}';
    }
    return texto(v);
  }

  function recusar(motivo) {
    throw new Error('QUALE:' + motivo);
  }
  /** A sequencia aberta. Com `id`, tem de ser aquela. */
  function sequencia(id) {
    var seq;
    if (!app.project) {
      recusar('sem-projeto');
    }
    seq = app.project.activeSequence;
    if (!seq) {
      recusar('sem-sequencia');
    }
    if (id) {
      if (seq.sequenceID !== id) {
        recusar('outra-sequencia');
      }
    }
    return seq;
  }

  function origem(p) {
    if (!p) {
      return 'sem-arquivo';
    }
    if (p.isSequence()) {
      return 'sequencia';
    }
    if (p.isMulticamClip()) {
      return 'composto';
    }
    if (p.isMergedClip()) {
      return 'composto';
    }
    if (p.isOffline()) {
      return 'sem-arquivo';
    }
    if (!p.getMediaPath()) {
      return 'sem-arquivo';
    }
    return 'arquivo';
  }
  /** Sem `nodeId`, o lugar: o clipe so nao e achado de novo se andar. */
  function idDe(item) {
    if (item.nodeId) {
      return String(item.nodeId);
    }
    return item.mediaType + '-' + item.start.ticks;
  }
  function descrever(item) {
    var de = origem(item.projectItem);
    var caminho = '';
    if (de === 'arquivo') {
      caminho = item.projectItem.getMediaPath();
    }
    return {
      id: idDe(item),
      som: (item.mediaType === 'Audio'),
      origem: de,
      caminho: caminho,
      inicio: item.start.seconds,
      fim: item.end.seconds,
      entrada: item.inPoint.seconds,
      saida: item.outPoint.seconds,
      velocidade: item.getSpeed(),
      invertido: Boolean(item.isSpeedReversed())
    };
  }
  /** Poe em `itens` os das trilhas que estao em `procurados`, um texto com os ids entre espacos. */
  function juntar(trilhas, procurados, itens) {
    var i;
    var j;
    var clipes;
    for (i = 0; i < trilhas.numTracks; i++) {
      clipes = trilhas[i].clips;
      for (j = 0; j < clipes.numItems; j++) {
        if (procurados.indexOf(' ' + idDe(clipes[j]) + ' ') >= 0) {
          itens.push(descrever(clipes[j]));
        }
      }
    }
  }

  function listar(markers) {
    var todos = [];
    var m = markers.getFirstMarker();
    while (m) {
      todos.push(m);
      m = markers.getNextMarker(m);
    }
    return todos;
  }
  function criarUm(markers, novo) {
    var m = null;
    try {
      m = markers.createMarker(novo.segundo);
      m.name = novo.nome;
      m.comments = novo.comentario;
      // O marcador de link ja nasce laranja. Mudar a cor de um comum entraria no Ctrl+Z da pessoa.
      if (novo.talvez) {
        m.setTypeAsWebLink(novo.pagina, '');
      }
      return true;
    } catch (e) {
      if (m) {
        markers.deleteMarker(m);
      }
      return false;
    }
  }
  function mesmo(m, q) {
    if (m.name !== q.nome) {
      return false;
    }
    if (m.comments !== q.comentario) {
      return false;
    }
    return (Math.abs(m.start.seconds - q.segundo) <= MESMO_INSTANTE);
  }
  /** Apaga o primeiro igual a `q` e o tira da lista. */
  function apagarUm(markers, todos, q) {
    var i;
    for (i = 0; i < todos.length; i++) {
      if (mesmo(todos[i], q)) {
        markers.deleteMarker(todos[i]);
        todos.splice(i, 1);
        return true;
      }
    }
    return false;
  }

  var funcoes = {
    selecionados: function () {
      var seq = sequencia();
      var selecao = seq.getSelection();
      var itens = [];
      var quantos = 0;
      var i;
      if (selecao) {
        quantos = Math.min(selecao.length, MAXIMO_DE_ITENS);
      }
      for (i = 0; i < quantos; i++) {
        itens.push(descrever(selecao[i]));
      }
      return { sequencia: seq.sequenceID, itens: itens };
    },

    deNovo: function (p) {
      var seq = sequencia(p.sequencia);
      var procurados = ' ' + p.ids.join(' ') + ' ';
      var itens = [];
      juntar(seq.videoTracks, procurados, itens);
      juntar(seq.audioTracks, procurados, itens);
      return { sequencia: seq.sequenceID, itens: itens };
    },

    marcadores: function (p) {
      var todos = listar(sequencia(p.sequencia).markers);
      var r = [];
      var i;
      for (i = 0; i < todos.length; i++) {
        r.push({
          segundo: todos[i].start.seconds,
          nome: todos[i].name,
          comentario: todos[i].comments
        });
      }
      return r;
    },

    criar: function (p) {
      var markers = sequencia(p.sequencia).markers;
      var criados = 0;
      var i;
      for (i = 0; i < p.novos.length; i++) {
        if (criarUm(markers, p.novos[i])) {
          criados++;
        }
      }
      return criados;
    },

    apagar: function (p) {
      var markers = sequencia(p.sequencia).markers;
      var todos = listar(markers);
      var apagados = 0;
      var i;
      for (i = 0; i < p.quais.length; i++) {
        if (apagarUm(markers, todos, p.quais[i])) {
          apagados++;
        }
      }
      return apagados;
    },

    irPara: function (p) {
      var t = new Time();
      t.seconds = p.segundo;
      sequencia(p.sequencia).setPlayerPosition(t.ticks);
      return true;
    }
  };

  return {
    /** Sempre devolve texto JSON, com a versao e mais: {"valor": ...} ou {"erro": "..."}. */
    chamar: function (nome, dados) {
      try {
        return paraJson({ versao: VERSAO, valor: funcoes[nome](dados) });
      } catch (e) {
        return paraJson({ versao: VERSAO, erro: String(e.message), linha: e.line });
      }
    }
  };
})();
