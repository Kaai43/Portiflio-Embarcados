#!/usr/bin/env node
// Testes simples de segurança (seção 8). Exit 1 se algum FALHOU.
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { dirname, join, relative, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { request } from 'node:http';
import { criarServidor } from './servir.mjs';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const OBRIGATORIOS = ['index.html', 'styles.css', 'progresso.html', 'progresso.css', 'js/progresso-painel.js',
  'progresso.json', 'package.json', 'scripts/servir.mjs', 'scripts/progresso.mjs', 'scripts/progresso-hook.mjs'];
const PULAR = new Set(['.claude', '.git', 'tools', 'node_modules', 'vendor']);
const GERADOS = /^progresso(-atividade)?\.js$/;

let total = 0, ok = 0;
function r(nome, passou, msg = '') {
  total++; if (passou) ok++;
  console.log(`${passou ? 'OK    ' : 'FALHOU'} ${nome}${msg ? ' — ' + msg : ''}`);
}
const ler = (p) => { try { return readFileSync(join(RAIZ, p), 'utf8'); } catch { return null; } };

function listar(dir, acc = []) {
  for (const n of readdirSync(dir)) {
    if (PULAR.has(n) || n.startsWith('.')) continue;
    const p = join(dir, n);
    if (statSync(p).isDirectory()) listar(p, acc); else acc.push(p);
  }
  return acc;
}
const arquivos = listar(RAIZ).map((p) => relative(RAIZ, p).replace(/\\/g, '/'));
const htmls = arquivos.filter((f) => f.endsWith('.html'));
const css = arquivos.filter((f) => f.endsWith('.css'));
const jsApp = arquivos.filter((f) => /\.(m?js)$/.test(f) && !f.startsWith('scripts/') && !GERADOS.test(f));
const jsTodos = arquivos.filter((f) => /\.(m?js)$/.test(f));
const fontes = [...htmls, ...css, ...jsApp];

// 1. arquivos obrigatórios
for (const f of OBRIGATORIOS) r(`arquivo obrigatório ${f}`, existsSync(join(RAIZ, f)), existsSync(join(RAIZ, f)) ? '' : 'ausente (site ainda não criado?)');

// 2. CSP
for (const h of htmls) {
  const t = ler(h) || '';
  const m = t.match(/<meta[^>]+http-equiv=["']Content-Security-Policy["'][^>]*content=["']([^"']+)["']/i);
  r(`CSP presente em ${h}`, !!m, m ? '' : 'meta CSP ausente');
  if (m) r(`CSP sem unsafe-inline/unsafe-eval em ${h}`, !/unsafe-(inline|eval)/.test(m[1]));
  r(`sem <script>/<style> inline em ${h}`, !/<script(?![^>]*\bsrc=)[^>]*>\s*\S/i.test(t.replace(/<script[^>]*type=["']importmap["'][^>]*>[\s\S]*?<\/script>/gi, '')) && !/<style[\s>]/i.test(t));
  r(`sem handlers inline/javascript: em ${h}`, !/\son[a-z]+\s*=|javascript:|style\s*=/i.test(t));
  r(`target=_blank com noopener em ${h}`, [...t.matchAll(/<a\b[^>]*target=["']_blank["'][^>]*>/gi)].every((x) => /noopener/.test(x[0])));
  r(`sem recursos remotos em ${h}`, !/(src|href)=["']\s*(https?:)?\/\//i.test(t.replace(/<a\b[^>]*>/gi, '')));
}

// 3. padrões proibidos em JS do app
const proib = [
  ['innerHTML/outerHTML/insertAdjacentHTML/document.write', /\b(innerHTML|outerHTML|insertAdjacentHTML)\b|document\.write\s*\(/],
  ['eval/new Function', /\beval\s*\(|new\s+Function\s*\(/],
  ['cookies/storage/telemetria', /document\.cookie|localStorage|sessionStorage|sendBeacon|indexedDB/],
  ['URLs http(s) em tempo de execução', /["'`]https?:\/\//],
];
for (const [nome, re] of proib) {
  const bad = jsApp.filter((f) => re.test((ler(f) || '').replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '')));
  r(`JS sem ${nome}`, !bad.length, bad.join(', '));
}
const remCss = css.filter((f) => /url\(\s*["']?(https?:)?\/\//i.test(ler(f) || '') || /@import\s+["']?https?:/i.test(ler(f) || ''));
r('CSS sem recursos remotos', !remCss.length, remCss.join(', '));

// 4. segredos
const segre = /(AKIA[0-9A-Z]{16}|sk-[A-Za-z0-9]{20,}|-----BEGIN [A-Z ]*PRIVATE KEY-----|api[_-]?key["']?\s*[:=]\s*["'][^"']{8,}|password["']?\s*[:=]\s*["'][^"']+)/i;
const comSeg = [...fontes, 'package.json', 'progresso.json'].filter((f) => segre.test(ler(f) || ''));
r('sem segredos/chaves', !comSeg.length, comSeg.join(', '));

// 5. recursos locais referenciados existem
const faltam = [];
for (const h of htmls) {
  const t = ler(h) || '';
  for (const m of t.matchAll(/(?:src|href)=["']([^"'#?]+)["']/gi)) {
    const u = m[1];
    if (/^(https?:|data:|mailto:|blob:)/i.test(u)) continue;
    if (!existsSync(join(RAIZ, dirname(h), u))) faltam.push(`${h}→${u}`);
  }
}
r('recursos locais existem', !faltam.length, faltam.join(', '));

// 6. sintaxe JS
const ruins = jsTodos.filter((f) => spawnSync(process.execPath, ['--check', join(RAIZ, f)]).status !== 0);
r(`sintaxe JS (${jsTodos.length} arquivos)`, !ruins.length, ruins.join(', '));

// 7. servidor local
await new Promise((resolve) => {
  const srv = criarServidor();
  srv.listen(0, '127.0.0.1', async () => {
    const porta = srv.address().port;
    const get = (path, metodo = 'GET') => new Promise((res) => {
      const rq = request({ host: '127.0.0.1', port: porta, path, method: metodo }, (rs) => { rs.resume(); res(rs); });
      rq.on('error', () => res({ statusCode: 0, headers: {} }));
      rq.end();
    });
    const h = await get('/index.html', 'HEAD');
    const hd = h.headers || {};
    r('servidor: cabeçalhos de segurança', hd['x-content-type-options'] === 'nosniff' && hd['referrer-policy'] === 'no-referrer' && hd['x-frame-options'] === 'DENY' && /no-store/.test(hd['cache-control'] || ''),
      h.statusCode === 200 ? '' : `HTTP ${h.statusCode} em /index.html`);
    for (const p of ['/scripts/servir.mjs', '/.claude/statusline.mjs', '/.git/config', '/node_modules/x']) {
      const x = await get(p);
      r(`servidor bloqueia ${p}`, x.statusCode === 403 || x.statusCode === 404, `HTTP ${x.statusCode}`);
    }
    srv.close(resolve);
  });
});

console.log(`\n${ok}/${total} verificações OK`);
process.exit(ok === total ? 0 : 1);
