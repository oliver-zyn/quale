// Roda dentro do Premiere, em ExtendScript: JavaScript de 1999, sem JSON, sem let nem const e sem as
// funcoes novas de lista. Este arquivo fica so com ASCII; os acentos chegam nos pedidos, escapados.
// A versao vem de `cep.ts`, que confere assim se as funcoes que respondem sao mesmo estas.
$.global.comOliverzynQuale = (function () {
  var VERSAO = 'VERSAO_DAQUI'
  /** Segundos. */
  var MESMO_INSTANTE = 0.001
  /** Mais itens do que isto nunca sao um clipe so. */
  var MAXIMO_DE_ITENS = 40

  function texto(s) {
    return (
      '"' +
      String(s).replace(/["\\\x00-\x1f\x7f-\uffff]/g, function (c) {
        return '\\u' + ('000' + c.charCodeAt(0).toString(16)).slice(-4)
      }) +
      '"'
    )
  }
  function paraJson(v) {
    var partes = []
    var i
    if (v === null || v === undefined) return 'null'
    if (typeof v === 'number') return isFinite(v) ? String(v) : 'null'
    if (typeof v === 'boolean') return String(v)
    if (v instanceof Array) {
      for (i = 0; i < v.length; i++) partes.push(paraJson(v[i]))
      return '[' + partes.join(',') + ']'
    }
    if (typeof v === 'object') {
      for (i in v) if (v.hasOwnProperty(i)) partes.push(texto(i) + ':' + paraJson(v[i]))
      return '{' + partes.join(',') + '}'
    }
    return texto(v)
  }

  function recusar(motivo) {
    throw new Error('QUALE:' + motivo)
  }
  /** A sequencia aberta. Com `id`, tem de ser aquela. */
  function sequencia(id) {
    if (!app.project) recusar('sem-projeto')
    var seq = app.project.activeSequence
    if (!seq) recusar('sem-sequencia')
    if (id && seq.sequenceID !== id) recusar('outra-sequencia')
    return seq
  }

  function origem(p) {
    if (!p) return 'sem-arquivo'
    if (p.isSequence()) return 'sequencia'
    if (p.isMulticamClip() || p.isMergedClip()) return 'composto'
    return p.isOffline() || !p.getMediaPath() ? 'sem-arquivo' : 'arquivo'
  }
  /** Sem `nodeId`, o lugar: o clipe so nao e achado de novo se andar. */
  function idDe(item) {
    return item.nodeId ? String(item.nodeId) : item.mediaType + '-' + item.start.ticks
  }
  function descrever(item) {
    var de = origem(item.projectItem)
    return {
      id: idDe(item),
      som: item.mediaType === 'Audio',
      origem: de,
      caminho: de === 'arquivo' ? item.projectItem.getMediaPath() : '',
      inicio: item.start.seconds,
      fim: item.end.seconds,
      entrada: item.inPoint.seconds,
      saida: item.outPoint.seconds,
      velocidade: item.getSpeed(),
      invertido: !!item.isSpeedReversed()
    }
  }

  function marcadores(seq) {
    var todos = []
    var m = seq.markers.getFirstMarker()
    while (m) {
      todos.push(m)
      m = seq.markers.getNextMarker(m)
    }
    return todos
  }

  var funcoes = {
    selecionados: function () {
      var seq = sequencia()
      var selecao = seq.getSelection()
      var itens = []
      var i
      for (i = 0; selecao && i < selecao.length && i < MAXIMO_DE_ITENS; i++) {
        itens.push(descrever(selecao[i]))
      }
      return { sequencia: seq.sequenceID, itens: itens }
    },

    deNovo: function (p) {
      var seq = sequencia(p.sequencia)
      var procurados = ' ' + p.ids.join(' ') + ' '
      var itens = []
      function olhar(trilhas) {
        var i, j, clipes
        for (i = 0; i < trilhas.numTracks; i++) {
          clipes = trilhas[i].clips
          for (j = 0; j < clipes.numItems; j++) {
            if (procurados.indexOf(' ' + idDe(clipes[j]) + ' ') >= 0) {
              itens.push(descrever(clipes[j]))
            }
          }
        }
      }
      olhar(seq.videoTracks)
      olhar(seq.audioTracks)
      return { sequencia: seq.sequenceID, itens: itens }
    },

    marcadores: function (p) {
      var todos = marcadores(sequencia(p.sequencia))
      var r = []
      var i
      for (i = 0; i < todos.length; i++) {
        r.push({
          segundo: todos[i].start.seconds,
          nome: todos[i].name,
          comentario: todos[i].comments
        })
      }
      return r
    },

    criar: function (p) {
      var markers = sequencia(p.sequencia).markers
      var criados = 0
      var i, m
      for (i = 0; i < p.novos.length; i++) {
        m = null
        try {
          m = markers.createMarker(p.novos[i].segundo)
          m.name = p.novos[i].nome
          m.comments = p.novos[i].comentario
          // O marcador de link ja nasce laranja. Mudar a cor de um comum entraria no Ctrl+Z da pessoa.
          if (p.novos[i].talvez) m.setTypeAsWebLink(p.novos[i].pagina, '')
          criados++
        } catch (e) {
          if (m) markers.deleteMarker(m)
        }
      }
      return criados
    },

    apagar: function (p) {
      var markers = sequencia(p.sequencia).markers
      var todos = marcadores({ markers: markers })
      var apagados = 0
      var i, j, q
      for (i = 0; i < p.quais.length; i++) {
        q = p.quais[i]
        for (j = 0; j < todos.length; j++) {
          if (!todos[j] || todos[j].name !== q.nome || todos[j].comments !== q.comentario) continue
          if (Math.abs(todos[j].start.seconds - q.segundo) > MESMO_INSTANTE) continue
          markers.deleteMarker(todos[j])
          todos[j] = null
          apagados++
          break
        }
      }
      return apagados
    },

    irPara: function (p) {
      var t = new Time()
      t.seconds = p.segundo
      sequencia(p.sequencia).setPlayerPosition(t.ticks)
      return true
    }
  }

  return {
    /** Sempre devolve texto JSON, com a versao e mais: {"valor": ...} ou {"erro": "..."}. */
    chamar: function (nome, dados) {
      try {
        return paraJson({ versao: VERSAO, valor: funcoes[nome](dados) })
      } catch (e) {
        return paraJson({
          versao: VERSAO,
          erro: String(e && e.message ? e.message : e),
          linha: e && e.line ? e.line : null
        })
      }
    }
  }
})()
