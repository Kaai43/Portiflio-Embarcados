#!/usr/bin/env node
// Hook assíncrono: grava só progresso-atividade.json/.js. Sempre sai com 0.
import { writeFileSync, renameSync, unlinkSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const cortar = (v, n = 120) => {
  const s = String(v ?? '').replace(/\s+/g, ' ').trim();
  return s.length > n ? s.slice(0, n - 1) + '…' : s;
};

function gravar(caminho, texto) {
  const tmp = `${caminho}.${process.pid}.tmp`;
  try {
    writeFileSync(tmp, texto, 'utf8');
    renameSync(tmp, caminho);
  } catch (err) {
    try { unlinkSync(tmp); } catch { /* ignora */ }
    throw err;
  }
}

function mapear(e) {
  const ev = e.hook_event_name || 'Evento';
  const ti = e.tool_input || {};
  switch (ev) {
    case 'SessionStart': return ['Sessão iniciada', e.source || ''];
    case 'UserPromptSubmit': return ['Prompt enviado', ''];
    case 'PostToolUse':
    case 'PostToolUseFailure': {
      const nome = e.tool_name || 'ferramenta';
      // Privacidade: nunca grava comandos brutos; caminhos viram só o nome do arquivo.
      const caminho = String(ti.file_path || ti.path || '').split(/[\\/]/).pop();
      const det = caminho || ti.pattern || ti.description || ti.subagent_type || '';
      return [(ev === 'PostToolUseFailure' ? 'Falha: ' : '') + nome, det];
    }
    case 'SubagentStart': return ['Subagente iniciado', e.agent_type || e.agent_id || ''];
    case 'SubagentStop': return ['Subagente concluído', e.agent_type || e.agent_id || ''];
    case 'Stop': return ['Aguardando', ''];
    case 'SessionEnd': return ['Sessão encerrada', e.reason || ''];
    default: return [ev, ''];
  }
}

let bruto = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (c) => { bruto += c; });
process.stdin.on('end', () => {
  try {
    let e = {};
    try { e = JSON.parse(bruto || '{}'); } catch { e = {}; }
    const [rotulo, detalhe] = mapear(e);
    const ev = e.hook_event_name || 'Evento';
    const d = {
      em: new Date().toISOString(),
      evento: ev,
      sessao: cortar(e.session_id, 40),
      cwd: cortar(String(e.cwd || '').split(/[\\/]/).filter(Boolean).pop(), 60),
      agente: cortar(e.agent_type || e.agent_id || 'principal', 40),
      estado: ev === 'Stop' || ev === 'SessionEnd' ? 'ocioso' : 'trabalhando',
      rotulo: cortar(rotulo, 60),
      detalhe: cortar(detalhe),
    };
    gravar(join(RAIZ, 'progresso-atividade.json'), JSON.stringify(d, null, 2) + '\n');
    gravar(join(RAIZ, 'progresso-atividade.js'), `window.__ATIVIDADE__ = ${JSON.stringify(d)};\n`);
  } catch { /* silencioso */ }
  process.exit(0);
});
process.stdin.on('error', () => process.exit(0));
