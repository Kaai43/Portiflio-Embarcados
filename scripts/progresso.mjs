#!/usr/bin/env node
// CLI de progresso do pipeline (sem dependências).
import { readFileSync, writeFileSync, renameSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const JSON_P = join(RAIZ, 'progresso.json');
const JS_P = join(RAIZ, 'progresso.js');

const STATUS = ['pendente', 'em_andamento', 'concluido', 'reprovado', 'pulado'];
const ALIAS = {
  'concluído': 'concluido', 'concluida': 'concluido', 'concluída': 'concluido', 'aprovado': 'concluido',
  'andamento': 'em_andamento', 'em-andamento': 'em_andamento', 'em andamento': 'em_andamento',
  'pendente': 'pendente', 'reprovada': 'reprovado', 'pulada': 'pulado',
};
const SEG_STATUS = ['pendente', 'em_andamento', 'aprovado', 'reprovado'];

const ETAPAS = [
  ['planejamento', 'Planejamento', 'Plano', 'Orquestrador', 'Claude Sonnet 5.5', 'Entender o pedido, confirmar o modelo 3D e registrar o plano.'],
  ['programacao', 'Programação', 'Código', 'Programador', 'Claude Sonnet 5.6', 'Implementar o visualizador em HTML, CSS e JavaScript.'],
  ['revisao-a', 'Revisão A', 'Rev. A', 'Revisor A', 'Claude Haiku 5.5', 'Requisitos, código e acessibilidade (somente leitura).'],
  ['revisao-b', 'Revisão B', 'Rev. B', 'Revisor B', 'Claude Haiku 5.5', 'Render, desempenho e segurança básica (somente leitura).'],
  ['correcoes', 'Correções', 'Fix', 'Programador', 'Claude Sonnet 5.6', 'Corrigir os achados das revisões (máx. 3 rodadas).'],
  ['testes-seguranca', 'Testes de segurança', 'Segur.', 'Programador', 'Claude Sonnet 5.6', 'check-security e checklist manual, após as duas revisões.'],
  ['validacao-final', 'Validação final', 'Final', 'Orquestrador', 'Claude Sonnet 5.5', 'Conferir critérios de aceite e entregar o resumo.'],
];

const agora = () => new Date().toISOString();

function gravar(caminho, texto) {
  const tmp = `${caminho}.${process.pid}.tmp`;
  writeFileSync(tmp, texto, 'utf8');
  renameSync(tmp, caminho);
}

function inicial() {
  const t = agora();
  const d = {
    projeto: 'Visualizador 3D — Óculos assistivo para cegos',
    descricao: 'Visualizador local (HTML, CSS e JS) de um óculos assistivo para pessoas cegas, estilo Chili Beans: vibração de proximidade e áudio.',
    atualizado_em: t,
    sessao: { etapa_atual: 'programacao', status: 'em_andamento', agente: 'programador', modelo: 'Claude Sonnet 5.6', detalhe: 'Implementando o site.' },
    etapas: ETAPAS.map(([id, rotulo, curto, responsavel, modelo, descricao]) => ({
      id, rotulo, curto, responsavel, modelo, descricao, status: 'pendente', inicio: null, fim: null, resumo: '',
    })),
    rodadas_revisao: 0,
    historico: [],
    metricas: { testes_seguranca: { status: 'pendente', total: 0, aprovados: 0, atualizado_em: null } },
  };
  const p = d.etapas[0];
  p.status = 'concluido'; p.inicio = t; p.fim = t;
  p.resumo = 'Projeto definido: óculos assistivo para cegos, estilo Chili Beans; modelo 3D ainda não enviado (placeholder CSS 3D)';
  const g = d.etapas[1];
  g.status = 'em_andamento'; g.inicio = t;
  d.historico.push({ em: t, etapa: 'planejamento', status: 'concluido', nota: p.resumo });
  d.historico.push({ em: t, etapa: 'programacao', status: 'em_andamento', nota: 'Implementação iniciada.' });
  return d;
}

function carregar() {
  if (!existsSync(JSON_P)) return inicial();
  return JSON.parse(readFileSync(JSON_P, 'utf8'));
}

function salvar(d) {
  d.atualizado_em = agora();
  d.historico = (d.historico || []).slice(-80);
  gravar(JSON_P, JSON.stringify(d, null, 2) + '\n');
  snapshot(d);
}

function snapshot(d = carregar()) {
  gravar(JS_P, `window.__PROGRESSO__ = ${JSON.stringify(d)};\n`);
}

function opcoes(args) {
  const o = { _: [] };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a.startsWith('--')) {
      const k = a.slice(2);
      const prox = args[i + 1];
      if (prox === undefined || prox.startsWith('--')) o[k] = true;
      else { o[k] = prox; i++; }
    } else o._.push(a);
  }
  return o;
}

const falha = (m) => { console.error(`Erro: ${m}`); process.exit(1); };
const normStatus = (s) => { const k = String(s || '').toLowerCase(); return ALIAS[k] || k; };
const texto = (v) => (typeof v === 'string' ? v : '');

function show(d) {
  const feitas = d.etapas.filter((e) => e.status === 'concluido' || e.status === 'pulado').length;
  console.log(`${d.projeto}\nProgresso: ${feitas}/${d.etapas.length} · rodadas de revisão: ${d.rodadas_revisao}`);
  for (const e of d.etapas) console.log(`  [${e.status.padEnd(12)}] ${e.id} — ${e.rotulo} (${e.modelo})${e.resumo ? ' · ' + e.resumo : ''}`);
  const s = d.metricas?.testes_seguranca;
  if (s) console.log(`Segurança: ${s.status} (${s.aprovados}/${s.total})`);
}

const [cmd, ...resto] = process.argv.slice(2);
const o = opcoes(resto);

switch (cmd) {
  case 'show': show(carregar()); break;
  case 'snapshot': snapshot(); console.log('progresso.js atualizado.'); break;
  case 'reset':
    if (!o.confirmar) falha('use: reset --confirmar');
    salvar(inicial()); console.log('Progresso reiniciado.'); break;
  case 'etapa': {
    const [id, st] = o._;
    const d = carregar();
    const e = d.etapas.find((x) => x.id === id);
    if (!e) falha(`etapa inválida: ${id}. Use: ${d.etapas.map((x) => x.id).join(', ')}`);
    const status = normStatus(st);
    if (!STATUS.includes(status)) falha(`status inválido: ${st}. Use: ${STATUS.join(', ')}`);
    if (id === 'testes-seguranca' && (status === 'em_andamento' || status === 'concluido') && !o.forcar) {
      const ab = ['revisao-a', 'revisao-b'].filter((r) => d.etapas.find((x) => x.id === r).status !== 'concluido');
      if (ab.length) falha(`bloqueado: ${ab.join(' e ')} precisa(m) estar concluido (use --forcar com justificativa).`);
    }
    if (id === 'correcoes' && status === 'em_andamento' && e.status !== 'em_andamento') d.rodadas_revisao = (d.rodadas_revisao || 0) + 1;
    const t = agora();
    if (status === 'em_andamento' && !e.inicio) e.inicio = t;
    if (status === 'em_andamento') e.fim = null;
    if (status === 'concluido' || status === 'reprovado' || status === 'pulado') { e.inicio = e.inicio || t; e.fim = t; }
    e.status = status;
    if (texto(o.resumo)) e.resumo = o.resumo;
    d.sessao = { etapa_atual: id, status, agente: e.responsavel, modelo: e.modelo, detalhe: texto(o.resumo) || texto(o.nota) || e.descricao };
    d.historico.push({ em: t, etapa: id, status, nota: texto(o.nota) || texto(o.resumo) || (o.forcar ? 'forçado' : '') });
    salvar(d); console.log(`${id} → ${status}`); break;
  }
  case 'nota': {
    const t = o._.join(' ');
    if (!t) falha('use: nota "texto" [--etapa id]');
    const d = carregar();
    d.historico.push({ em: agora(), etapa: texto(o.etapa) || d.sessao?.etapa_atual || '', status: 'nota', nota: t });
    salvar(d); console.log('Nota registrada.'); break;
  }
  case 'seguranca': {
    const d = carregar();
    const st = normStatus(o.status || 'em_andamento');
    const status = st === 'concluido' ? 'aprovado' : st;
    if (!SEG_STATUS.includes(status)) falha(`status inválido: ${o.status}. Use: ${SEG_STATUS.join(', ')}`);
    const n = (v) => Math.max(0, parseInt(v, 10) || 0);
    d.metricas = d.metricas || {};
    d.metricas.testes_seguranca = { status, total: n(o.total), aprovados: n(o.aprovados), atualizado_em: agora() };
    d.historico.push({ em: agora(), etapa: 'testes-seguranca', status: 'nota', nota: `Segurança ${status}: ${n(o.aprovados)}/${n(o.total)}${texto(o.resumo) ? ' · ' + o.resumo : ''}` });
    salvar(d); console.log('Segurança registrada.'); break;
  }
  default:
    console.log('Uso: show | etapa <id> <status> [--resumo --nota --forcar] | nota "texto" [--etapa id] | seguranca --status S --total N --aprovados N [--resumo] | reset --confirmar | snapshot');
    process.exit(cmd ? 1 : 0);
}
