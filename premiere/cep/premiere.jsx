// Roda dentro do Premiere, em ExtendScript: JavaScript de 1999, sem JSON, sem let nem const e sem as
// funcoes novas de lista. Este arquivo fica so com ASCII; os acentos chegam nos pedidos, escapados.
$.global.quale = (function () {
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

  /** O valor, ou a mensagem do erro: a prova quer saber qual funcao falhou, e seguir. */
  function tentar(ler) {
    try {
      return ler()
    } catch (e) {
      return 'erro: ' + e
    }
  }
  function sequencia() {
    if (!app.project) throw new Error('SEM_PROJETO')
    if (!app.project.activeSequence) throw new Error('SEM_SEQUENCIA')
    return app.project.activeSequence
  }
  function cada(seq, fazer) {
    var m = seq.markers.getFirstMarker()
    var todos = []
    var i
    while (m) {
      todos.push(m)
      m = seq.markers.getNextMarker(m)
    }
    for (i = 0; i < todos.length; i++) fazer(todos[i])
  }
  function comeca(nome, com) {
    return String(nome).substr(0, com.length) === com
  }

  var funcoes = {
    versao: function () {
      return { versao: app.version, build: app.build, extendscript: $.version }
    },

    clipe: function () {
      var selecao = sequencia().getSelection()
      var r = { quantos: selecao ? selecao.length : 0, itens: [], zero: sequencia().zeroPoint }
      var i
      function numeros(item) {
        return {
          midia: tentar(function () {
            return item.mediaType
          }),
          inicio: tentar(function () {
            return item.start.seconds
          }),
          fim: tentar(function () {
            return item.end.seconds
          }),
          entrada: tentar(function () {
            return item.inPoint.seconds
          }),
          saida: tentar(function () {
            return item.outPoint.seconds
          }),
          duracao: tentar(function () {
            return item.duration.seconds
          }),
          velocidade: tentar(function () {
            return item.getSpeed()
          }),
          invertido: tentar(function () {
            return item.isSpeedReversed()
          })
        }
      }
      for (i = 0; i < r.quantos && i < 4; i++) r.itens.push(numeros(selecao[i]))
      if (r.quantos) {
        var p = selecao[0].projectItem
        r.caminho = tentar(function () {
          return p.getMediaPath()
        })
        r.item = {
          semArquivo: tentar(function () {
            return p.isOffline()
          }),
          sequencia: tentar(function () {
            return p.isSequence()
          }),
          multicamera: tentar(function () {
            return p.isMulticamClip()
          }),
          mesclado: tentar(function () {
            return p.isMergedClip()
          })
        }
      }
      return r
    },

    criar: function (p) {
      var seq = sequencia()
      var erros = []
      var i
      function criar(d) {
        var m = seq.markers.createMarker(d.segundo)
        m.name = d.nome
        m.comments = d.comentario
        if (d.cor !== undefined) m.setColorByIndex(d.cor)
        if (d.link) m.setTypeAsWebLink(d.link, '')
      }
      for (i = 0; i < p.lista.length; i++) {
        try {
          criar(p.lista[i])
        } catch (e) {
          erros.push(p.lista[i].nome + ': ' + e)
        }
      }
      return { erros: erros }
    },

    marcadores: function (p) {
      var r = []
      cada(sequencia(), function (m) {
        if (!comeca(m.name, p.comeco) && !comeca(m.comments, p.comentario)) return
        r.push({
          nome: m.name,
          segundo: m.start.seconds,
          tipo: m.type,
          cor: tentar(function () {
            return m.getColorByIndex()
          }),
          comentario: m.comments,
          link: tentar(function () {
            return m.getWebLinkURL()
          }),
          guid: tentar(function () {
            return m.guid
          })
        })
      })
      return r
    },

    apagar: function (p) {
      var seq = sequencia()
      var n = 0
      cada(seq, function (m) {
        if (!comeca(m.name, p.comeco)) return
        seq.markers.deleteMarker(m)
        n++
      })
      return n
    },

    irPara: function (p) {
      var t = new Time()
      t.seconds = p.segundo
      var ok = sequencia().setPlayerPosition(t.ticks)
      return { ok: ok, onde: sequencia().getPlayerPosition().seconds }
    },

    /** So existe se o navegador do painel nao abrir AAC. Trava o Premiere ate acabar. */
    exportar: function (p) {
      var modelo = new File(new File(app.path).fsName + '/Settings/EncoderPresets/Wave48mono16.epr')
      if (!modelo.exists) throw new Error('SEM_MODELO')
      return String(sequencia().exportAsMediaDirect(p.saida, modelo.fsName, 0))
    }
  }

  return {
    /** Sempre devolve texto JSON: {"valor": ...} ou {"erro": "..."}. */
    chamar: function (nome, dados) {
      try {
        return paraJson({ valor: funcoes[nome](dados) })
      } catch (e) {
        return paraJson({ erro: String(e && e.message ? e.message : e) })
      }
    }
  }
})()
