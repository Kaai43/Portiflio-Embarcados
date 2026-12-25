#!/usr/bin/env node
// Servidor estático local, sem dependências. Somente 127.0.0.1.
import { createServer } from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import { dirname, extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json', '.bin': 'application/octet-stream', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ktx2': 'image/ktx2',
  '.svg': 'image/svg+xml', '.wasm': 'application/wasm',
};
const BLOQUEADAS = new Set(['.claude', '.git', 'tools', 'scripts', 'node_modules']);
const CABECALHOS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'DENY',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Cache-Control': 'no-store',
};

function responder(res, codigo, corpo, tipo = 'text/plain; charset=utf-8') {
  res.writeHead(codigo, { ...CABECALHOS, 'Content-Type': tipo });
  res.end(corpo);
}

export function criarServidor() {
  return createServer((req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return responder(res, 405, 'Método não permitido');
    // Anti DNS rebinding: só aceita o Host do próprio servidor local.
    const porta = req.socket.localPort;
    if (![`127.0.0.1:${porta}`, `localhost:${porta}`].includes(req.headers.host)) return responder(res, 403, 'Acesso negado');
    if (req.headers['sec-fetch-site'] === 'cross-site') return responder(res, 403, 'Acesso negado');
    let caminho;
    try { caminho = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { return responder(res, 400, 'Requisição inválida'); }
    if (caminho.includes('\0') || caminho.split(/[\\/]/).includes('..')) return responder(res, 403, 'Acesso negado');
    if (caminho.endsWith('/')) caminho += 'index.html';
    const alvo = normalize(join(RAIZ, caminho));
    if (alvo !== RAIZ && !alvo.startsWith(RAIZ + sep)) return responder(res, 403, 'Acesso negado');
    const partes = alvo.slice(RAIZ.length).split(sep).filter(Boolean);
    // Normaliza: remove pontos/espaços finais (Windows) e bloqueia nomes 8.3 (~) e *.tmp
    const bloqueada = partes.some((p) => {
      const n = p.replace(/[. ]+$/, '').toLowerCase();
      return n === '' || n.startsWith('.') || n.includes('~') || n.endsWith('.tmp') || BLOQUEADAS.has(n);
    });
    if (bloqueada) return responder(res, 403, 'Acesso negado');
    let st;
    try { st = statSync(alvo); } catch { return responder(res, 404, 'Não encontrado'); }
    if (!st.isFile()) return responder(res, 404, 'Não encontrado');
    res.writeHead(200, { ...CABECALHOS, 'Content-Type': MIME[extname(alvo).toLowerCase()] || 'application/octet-stream', 'Content-Length': st.size });
    if (req.method === 'HEAD') return res.end();
    createReadStream(alvo).on('error', () => res.destroy()).pipe(res);
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const porta = Number(process.argv[2] || process.env.PORT) || 8080;
  criarServidor().listen(porta, '127.0.0.1', () => {
    console.log(`Servindo em http://127.0.0.1:${porta}/ (Ctrl+C para parar)`);
  });
}
