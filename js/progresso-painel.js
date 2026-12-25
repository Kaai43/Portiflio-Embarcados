// Painel de progresso: DOM só com createElement/textContent.
(function () {
  'use strict';
  var ROTULO = { pendente: 'Pendente', em_andamento: 'Em andamento', concluido: 'Concluído', reprovado: 'Reprovado', pulado: 'Pulado' };
  var $ = function (id) { return document.getElementById(id); };
  var str = function (v, d) { return typeof v === 'string' || typeof v === 'number' ? String(v) : (d === undefined ? '—' : d); };
  var arr = function (v) { return Array.isArray(v) ? v : []; };
  var obj = function (v) { return v && typeof v === 'object' ? v : {}; };

  function fmt(iso) {
    var d = new Date(iso);
    return isNaN(d) ? '—' : d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'medium' });
  }
  function duracao(a, b) {
    var i = new Date(a), f = new Date(b);
    if (isNaN(i)) return '';
    var s = Math.max(0, Math.round(((isNaN(f) ? Date.now() : f) - i) / 1000));
    return s < 60 ? s + ' s' : s < 3600 ? Math.floor(s / 60) + ' min' : Math.floor(s / 3600) + ' h ' + Math.floor((s % 3600) / 60) + ' min';
  }
  function el(tag, cls, txt) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (txt !== undefined) e.textContent = txt;
    return e;
  }
  function limpar(n) { while (n.firstChild) n.removeChild(n.firstChild); }

  function render(p) {
    p = obj(p);
    var etapas = arr(p.etapas), sessao = obj(p.sessao);
    var feitas = etapas.filter(function (e) { e = obj(e); return e.status === 'concluido' || e.status === 'pulado'; }).length;
    var total = etapas.length || 7;
    var pct = Math.round((feitas / total) * 100);
    $('projeto').textContent = str(p.projeto, 'Visualizador 3D');
    $('descricao').textContent = str(p.descricao, '');
    $('pct').textContent = pct + '%';
    $('contagem').textContent = feitas + ' de ' + total + ' etapas';
    $('barra').setAttribute('aria-valuenow', String(pct));
    $('barra-fill').style.width = pct + '%';
    var atual = etapas.filter(function (e) { return obj(e).id === sessao.etapa_atual; })[0];
    $('etapa-atual').textContent = atual ? str(atual.rotulo) + ' (' + (Object.hasOwn(ROTULO, sessao.status) ? ROTULO[sessao.status] : str(sessao.status)) + ')' : str(sessao.etapa_atual);
    $('agente').textContent = str(sessao.agente);
    $('modelo').textContent = str(sessao.modelo);
    $('rodadas').textContent = str(p.rodadas_revisao, '0');
    var seg = obj(obj(p.metricas).testes_seguranca);
    $('seguranca').textContent = str(seg.status, 'pendente') + ' (' + str(seg.aprovados, '0') + '/' + str(seg.total, '0') + ')';
    $('atualizado').textContent = p.atualizado_em ? fmt(p.atualizado_em) : '—';
    $('detalhe').textContent = str(sessao.detalhe, '');

    var lista = $('etapas'); limpar(lista);
    etapas.forEach(function (e) {
      e = obj(e);
      var st = Object.hasOwn(ROTULO, e.status) ? e.status : 'pendente';
      var li = el('li', 'etapa s-' + st);
      li.appendChild(el('span', 'selo', ROTULO[st]));
      li.appendChild(el('h3', '', str(e.rotulo, str(e.id, 'Etapa'))));
      li.appendChild(el('p', '', str(e.responsavel, '') + ' · ' + str(e.modelo, '')));
      var d = e.inicio ? duracao(e.inicio, e.fim) : '';
      li.appendChild(el('p', '', str(e.resumo, '') || str(e.descricao, '')));
      if (d) li.appendChild(el('p', '', 'Duração: ' + d));
      lista.appendChild(li);
    });

    var h = $('historico'); limpar(h);
    arr(p.historico).slice().reverse().forEach(function (x) {
      x = obj(x);
      var li = el('li');
      var t = el('time', '', x.em ? fmt(x.em) : '—');
      if (x.em) t.setAttribute('datetime', str(x.em, ''));
      li.appendChild(t);
      li.appendChild(el('span', '', str(x.etapa, '') + ' · ' + str(x.status, '') + (x.nota ? ' — ' + str(x.nota, '') : '')));
      h.appendChild(li);
    });
  }

  function renderAtividade(a) {
    a = obj(a);
    var v = $('vivo');
    if (!a.rotulo && !a.evento) { v.textContent = 'Sem atividade registrada.'; return; }
    v.textContent = (a.estado === 'ocioso' ? '💤 Ocioso' : '⚙️ Trabalhando') + ' · ' + str(a.rotulo, '') +
      (a.detalhe ? ' — ' + str(a.detalhe, '') : '') + ' · ' + str(a.agente, '') + ' · ' + (a.em ? fmt(a.em) : '');
  }

  var http = location.protocol === 'http:' || location.protocol === 'https:';
  var timer = null;

  function buscar(url, cb) {
    fetch(url + '?t=' + Date.now(), { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { if (j) cb(j); })
      .catch(function () {});
  }
  function carregarScript(src, getter, cb) {
    var s = document.createElement('script');
    s.src = src + '?t=' + Date.now();
    s.onload = function () { try { cb(window[getter]); } catch (e) {} s.remove(); };
    s.onerror = function () { s.remove(); };
    document.head.appendChild(s);
  }
  function atualizar() {
    if (http) {
      buscar('progresso.json', render);
      buscar('progresso-atividade.json', renderAtividade);
    } else {
      carregarScript('progresso.js', '__PROGRESSO__', render);
      carregarScript('progresso-atividade.js', '__ATIVIDADE__', renderAtividade);
    }
  }
  function iniciar() { if (!timer) { atualizar(); timer = setInterval(atualizar, 2000); } }
  function parar() { clearInterval(timer); timer = null; }

  document.addEventListener('visibilitychange', function () { document.hidden ? parar() : iniciar(); });
  if (!document.hidden) iniciar();
})();
