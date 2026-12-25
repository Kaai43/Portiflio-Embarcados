// Interface: estado em #cena.dataset (lido por oculos3d.js), lista, cores e simulador.
(function () {
  'use strict';

  const COMPONENTES = [
    { id: 'lentes', nome: 'Lentes escuras', funcao: 'Protegem os olhos dos raios de sol.', onde: 'Dentro da armação frontal.' },
    { id: 'armacao', nome: 'Armação frontal', funcao: 'Sustenta lentes, câmera e sensores.', onde: 'Frente do óculos.' },
    { id: 'hastes', nome: 'Hastes', funcao: 'Guardam a eletrônica e apoiam nas orelhas.', onde: 'Laterais, ligadas por dobradiças metálicas.' },
    { id: 'sensor-frente', nome: 'Sensores de distância frontais (ToF)', funcao: 'Medem a distância até paredes e obstáculos à frente.', onde: 'Parte superior da armação, acima das lentes.' },
    { id: 'sensor-lateral', nome: 'Sensores laterais (ultrassom)', funcao: 'Detectam obstáculos ao lado, como portas e colunas.', onde: 'Início das hastes esquerda e direita.' },
    { id: 'haptico', nome: 'Motores de vibração (LRA)', funcao: 'Vibram mais forte e mais rápido quanto mais perto do obstáculo; o lado indica a direção.', onde: 'Hastes esquerda e direita, junto às têmporas.' },
    { id: 'som', nome: 'Alto-falantes (condução óssea)', funcao: 'Dão avisos e instruções em voz sem tapar os ouvidos.', onde: 'Hastes, perto das orelhas.' },
    { id: 'microfone', nome: 'Microfone', funcao: 'Recebe comandos de voz do usuário.', onde: 'Ponte do nariz, na frente da armação.' },
    { id: 'camera', nome: 'Câmera frontal', funcao: 'Captura imagens para reconhecer objetos e textos.', onde: 'Canto externo esquerdo da frente.' },
    { id: 'mcu', nome: 'Microcontrolador (ex.: ESP32-S3)', funcao: 'Lê os sensores e controla vibração e áudio.', onde: 'Placa dentro da haste direita.' },
    { id: 'bateria', nome: 'Bateria', funcao: 'Alimenta todo o sistema.', onde: 'Haste esquerda, equilibrando o peso.' },
    { id: 'usb', nome: 'Botão e carregamento USB-C', funcao: 'Liga/desliga o óculos e recarrega a bateria.', onde: 'Haste direita, parte traseira.' }
  ];
  const CORES = [['preto', 'Preto brilhante'], ['tartaruga', 'Tartaruga'], ['laranja', 'Laranja'], ['turquesa', 'Turquesa'], ['rosa', 'Rosa']];

  const $ = (id) => document.getElementById(id);
  const cena = $('cena'), btnPausa = $('btn-pausa'), btnCamadas = $('btn-camadas'), explodir = $('explodir');
  const limitar = (v, a, b) => Math.min(b, Math.max(a, v));
  const fmt = (n) => n.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const publicar = (dados) => { Object.assign(cena.dataset, dados); cena.dispatchEvent(new CustomEvent('estado')); };

  if (location.protocol === 'file:') {
    $('aviso-3d').textContent = 'O modelo 3D não carrega por duplo clique. Abra um terminal na pasta do projeto, rode "npm start" e acesse 127.0.0.1:8080.';
  }

  /* ---------- rotação e camadas ---------- */
  function definirPausa(p) {
    btnPausa.setAttribute('aria-pressed', String(!p));
    publicar({ pausado: p });
  }
  btnPausa.addEventListener('click', () => definirPausa(btnPausa.getAttribute('aria-pressed') === 'true'));
  let autoAberto = false; // abertura feita pela seleção, desfeita ao limpar
  function definirCamadas(v) {
    explodir.value = v;
    explodir.setAttribute('aria-valuetext', v + '% aberto');
    btnCamadas.setAttribute('aria-pressed', String(v > 0));
    publicar({ explodir: v });
  }
  btnCamadas.addEventListener('click', () => { autoAberto = false; definirCamadas(Number(explodir.value) > 0 ? 0 : 100); });
  explodir.addEventListener('input', () => { autoAberto = false; definirCamadas(Number(explodir.value)); });

  /* ---------- cores da armação ---------- */
  const caixaCores = $('cores');
  CORES.forEach(([id, rotulo], i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'amostra amostra-' + id;
    b.title = rotulo;
    b.setAttribute('aria-label', 'Armação ' + rotulo);
    b.setAttribute('aria-pressed', String(i === 0));
    b.addEventListener('click', () => {
      caixaCores.querySelectorAll('button').forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
      $('cor-nome').textContent = rotulo;
      publicar({ cor: id });
    });
    caixaCores.appendChild(b);
  });

  /* ---------- componentes ---------- */
  const lista = $('lista'), detalhe = $('detalhe');
  let selecionado = null;
  const botoes = [];

  function selecionar(id) {
    selecionado = selecionado === id ? null : id;
    botoes.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === selecionado)));
    detalhe.textContent = '';
    const c = COMPONENTES.find((x) => x.id === selecionado);
    if (!c) detalhe.textContent = 'Nenhum componente selecionado.';
    else {
      const h = document.createElement('h3'); h.textContent = c.nome;
      const f = document.createElement('p'); f.textContent = 'Função: ' + c.funcao;
      const o = document.createElement('p'); o.textContent = 'Onde fica: ' + c.onde;
      detalhe.append(h, f, o);
    }
    publicar({ sel: selecionado || '' });
    if (c && Number(explodir.value) === 0) { autoAberto = true; definirCamadas(35); }
    else if (!c && autoAberto) { autoAberto = false; definirCamadas(0); }
  }
  COMPONENTES.forEach((c, i) => {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button'; b.dataset.id = c.id; b.textContent = c.nome;
    b.setAttribute('aria-pressed', 'false');
    b.addEventListener('click', () => selecionar(c.id));
    b.addEventListener('keydown', (e) => {
      const n = botoes.length;
      const destino = { ArrowUp: (i + n - 1) % n, ArrowDown: (i + 1) % n, Home: 0, End: n - 1 }[e.key];
      if (destino === undefined) return;
      e.preventDefault();
      botoes[destino].focus();
    });
    botoes.push(b);
    li.appendChild(b); lista.appendChild(li);
  });
  cena.addEventListener('escolher', (e) => selecionar(e.detail));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && selecionado) selecionar(selecionado); });

  /* ---------- simulador ---------- */
  const slider = $('distancia'), distTxt = $('dist-txt'), vibTxt = $('vib-txt'), barra = $('vib-barra');
  const status = $('status'), marcador = $('marcador'), trilha = $('trilha'), btnSom = $('btn-som'), demo = $('haptico-demo');
  const anuncio = $('anuncio');
  let nivel = 0, somLigado = false, ctx = null, timer = 0, faixa = null;
  const anunciar = () => { anuncio.textContent = status.textContent; };

  function atualizar() {
    const d = parseFloat(slider.value);
    nivel = limitar((2 - d) / 1.8, 0, 1);
    const forca = nivel === 0 ? 'nenhuma' : d <= 0.8 ? 'forte' : d <= 1.2 ? 'média' : 'leve';
    const pct = Math.round(nivel * 100);
    const texto = fmt(d) + ' m';
    distTxt.textContent = texto;
    slider.setAttribute('aria-valuetext', texto.replace(' m', ' metros'));
    vibTxt.textContent = forca + ' (' + pct + '%)';
    barra.value = pct;
    demo.classList.toggle('parado', nivel === 0);
    demo.style.setProperty('--periodo', (1.1 - nivel * 0.9).toFixed(2) + 's');
    demo.style.setProperty('--amp', (1 + nivel * 0.8).toFixed(2));
    const livre = Math.max(0, trilha.clientWidth - marcador.offsetWidth - 80);
    marcador.style.setProperty('transform', 'translateX(' + Math.round(livre * (1 - (d - 0.2) / 2.8)) + 'px)');
    const frase = 'Parede a ' + texto + ' — ' + (nivel === 0 ? 'sem vibração' : 'vibração ' + forca);
    status.textContent = frase;
    if (faixa !== null && faixa !== forca) anunciar();
    faixa = forca;
    publicar({ nivel: nivel.toFixed(2) });
    if (somLigado && !timer) agendar();
  }

  /* ---------- alerta sonoro (Web Audio, local) ---------- */
  function bipe() {
    const t = ctx.currentTime;
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.frequency.value = 600 + nivel * 600;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.15, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    osc.connect(g); g.connect(ctx.destination);
    osc.start(t); osc.stop(t + 0.1);
  }
  function agendar() {
    clearTimeout(timer); timer = 0;
    if (!somLigado || document.hidden || nivel === 0 || !ctx) return;
    bipe();
    timer = setTimeout(agendar, 120 + (1 - nivel) * 900);
  }
  btnSom.addEventListener('click', () => {
    somLigado = !somLigado;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (somLigado && !AC) { somLigado = false; status.textContent = 'Áudio não suportado neste navegador.'; anunciar(); }
    btnSom.setAttribute('aria-pressed', String(somLigado));
    if (somLigado) { ctx = ctx || new AC(); ctx.resume(); agendar(); }
    else { clearTimeout(timer); timer = 0; }
  });
  slider.addEventListener('input', atualizar);
  slider.addEventListener('change', anunciar);
  let quadroResize = 0;
  window.addEventListener('resize', () => {
    quadroResize ||= requestAnimationFrame(() => { quadroResize = 0; atualizar(); });
  });
  window.addEventListener('pagehide', (e) => {
    if (e.persisted || !ctx) return;
    clearTimeout(timer); timer = 0;
    ctx.close(); ctx = null; somLigado = false;
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { clearTimeout(timer); timer = 0; } else agendar();
  });

  definirPausa(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  publicar({ cor: 'preto' });
  atualizar();
})();
