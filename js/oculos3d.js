// Modelo procedural do óculos (referência de forma) + cena Three.js local.
// Estado vem de #cena.dataset (cor, sel, explodir, pausado, nivel); muda no evento "estado".
// Futuro .glb: salvar em assets/models/oculos.glb, vendorizar GLTFLoader (+ BufferGeometryUtils)
// em vendor/three/ e trocar criarModelo() por uma função loadGLB().
import * as THREE from '../vendor/three/three.module.js';
import { OrbitControls } from '../vendor/three/OrbitControls.js';
import { RoomEnvironment } from '../vendor/three/RoomEnvironment.js';

const cena = document.getElementById('cena');
const aviso = document.getElementById('aviso-3d');
const reduzir = matchMedia('(prefers-reduced-motion: reduce)');
const CURVA = 0.018; // curvatura da frente (acompanha o rosto)
const zCurva = (x) => -CURVA * x * x;

let renderer = null;
try {
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
} catch {
  aviso.textContent = 'Este navegador não conseguiu abrir o 3D (WebGL). A lista de componentes continua funcionando.';
}

/* ---------- geometria ---------- */
// Subdivide triângulos largos, suaviza normais e curva a peça.
function curvar(origem) {
  const g = origem.index ? origem.toNonIndexed() : origem;
  const p = g.attributes.position, uv = g.attributes.uv;
  const fila = [], tris = [];
  for (let i = 0; i < p.count; i += 3) {
    fila.push([0, 1, 2].map((k) => [p.getX(i + k), p.getY(i + k), p.getZ(i + k), uv.getX(i + k), uv.getY(i + k)]));
  }
  while (fila.length) {
    const t = fila.pop();
    let maior = 0.7, lado = -1;
    for (let k = 0; k < 3; k++) {
      const dx = Math.abs(t[k][0] - t[(k + 1) % 3][0]);
      if (dx > maior) { maior = dx; lado = k; }
    }
    if (lado < 0) { tris.push(t); continue; }
    const a = t[lado], b = t[(lado + 1) % 3], c = t[(lado + 2) % 3];
    const m = a.map((v, i) => (v + b[i]) / 2);
    fila.push([a, m, c], [m, b, c]);
  }
  const mapa = new Map(), dados = [];
  const va = new THREE.Vector3(), vb = new THREE.Vector3();
  for (const t of tris) {
    va.set(t[1][0] - t[0][0], t[1][1] - t[0][1], t[1][2] - t[0][2]);
    vb.set(t[2][0] - t[0][0], t[2][1] - t[0][1], t[2][2] - t[0][2]);
    const area = va.cross(vb).clone(), n = area.clone().normalize();
    for (const v of t) {
      const chave = `${v[0].toFixed(3)},${v[1].toFixed(3)},${v[2].toFixed(3)}`;
      if (!mapa.has(chave)) mapa.set(chave, []);
      mapa.get(chave).push({ area, n });
      dados.push({ v, n, chave });
    }
  }
  const pos = [], nor = [], tex = [], s = new THREE.Vector3();
  for (const { v, n, chave } of dados) {
    s.set(0, 0, 0);
    for (const f of mapa.get(chave)) if (f.n.dot(n) > 0.72) s.add(f.area);
    s.x += 2 * CURVA * v[0] * s.z;
    s.normalize();
    pos.push(v[0], v[1], v[2] + zCurva(v[0]));
    nor.push(s.x, s.y, s.z);
    tex.push(v[3], v[4]);
  }
  const saida = new THREE.BufferGeometry();
  saida.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  saida.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  saida.setAttribute('uv', new THREE.Float32BufferAttribute(tex, 2));
  origem.dispose();
  if (g !== origem) g.dispose();
  return saida;
}

const extrusao = (forma, depth, bisel) => new THREE.ExtrudeGeometry(forma, {
  depth, curveSegments: 28, bevelEnabled: bisel > 0, bevelThickness: bisel, bevelSize: bisel, bevelOffset: -bisel, bevelSegments: 6,
}).translate(0, 0, -depth / 2);

// Traça curvas [c1x, c1y, c2x, c2y, x, y]; s = -1 espelha em x.
function traco(caminho, inicio, curvas, s = 1) {
  caminho.moveTo(s * inicio[0], inicio[1]);
  for (const c of curvas) caminho.bezierCurveTo(s * c[0], c[1], s * c[2], c[3], s * c[4], c[5]);
  return caminho;
}

const LENTE = [[2.2, 1.55, 4.3, 1.75, 5.35, 1.62], [6.05, 1.52, 6.2, 1.1, 6.05, 0.4], [5.75, -1.1, 4.8, -2.05, 3.5, -2.08],
  [2.2, -2.1, 1.45, -1.3, 1.2, -0.25], [1.05, 0.5, 0.95, 1.2, 1.3, 1.3]];

function formaFrente() {
  const dir = [[1.1, 1.75, 4.8, 2.6, 6.9, 2.45], [7.5, 2.4, 7.55, 2.0, 7.4, 1.35], [7.05, 0.1, 6.6, -1.1, 5.9, -1.85],
    [5.2, -2.55, 4.4, -2.7, 3.4, -2.66], [2.0, -2.6, 1.25, -1.85, 0.95, -0.85], [0.78, -0.1, 0.6, 0.55, 0, 0.6]];
  const f = traco(new THREE.Shape(), [0, 1.65], dir);
  // metade esquerda: mesmas curvas espelhadas, percorridas ao contrário
  let fim = [0, 1.65];
  const pontos = dir.map((c) => { const ini = fim; fim = [c[4], c[5]]; return [ini, c]; });
  for (const [ini, c] of pontos.reverse()) f.bezierCurveTo(-c[2], c[3], -c[0], c[1], -ini[0], ini[1]);
  for (const s of [1, -1]) f.holes.push(traco(new THREE.Path(), [1.3, 1.3], LENTE, s));
  return f;
}

function formaHaste() {
  const f = new THREE.Shape();
  f.moveTo(0, 2.12);
  f.bezierCurveTo(3, 1.95, 6, 1.68, 9, 1.55);
  f.bezierCurveTo(11.2, 1.45, 12.2, 0.6, 13.6, -1.1);
  f.bezierCurveTo(14.1, -1.8, 13.3, -2.3, 12.8, -1.7);
  f.bezierCurveTo(11.4, 0, 10.6, 0.45, 9, 0.52);
  f.bezierCurveTo(5.5, 0.55, 2.5, 0.3, 0, 0.3);
  f.closePath();
  return f;
}

/* ---------- texturas ---------- */
function textura(w, h, pintar) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  pintar(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function tartaruga() {
  let semente = 7;
  const rnd = () => (semente = (semente * 16807) % 2147483647) / 2147483647;
  const t = textura(256, 256, (x) => {
    x.fillStyle = '#8a4b14'; x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 150; i++) {
      const px = rnd() * 256, py = rnd() * 256, r = 6 + rnd() * 24;
      const g = x.createRadialGradient(px, py, 0, px, py, r);
      g.addColorStop(0, i % 4 ? 'rgba(28,10,2,.92)' : 'rgba(230,150,45,.85)');
      g.addColorStop(1, 'rgba(60,25,5,0)');
      x.fillStyle = g; x.fillRect(px - r, py - r, r * 2, r * 2);
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(0.16, 0.16);
  return t;
}

/* ---------- modelo ---------- */
function criarModelo() {
  const raiz = new THREE.Group();
  const camadas = []; // { obj, base, desloc }
  const motores = [], halos = [];
  const fis = (o) => new THREE.MeshPhysicalMaterial(o);
  const mat = {
    armacao: fis({ color: 0x08080a, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.04 }),
    lente: fis({ color: 0x3c4a32, roughness: 0.03, metalness: 0.55, clearcoat: 1, transparent: true, opacity: 0.86 }),
    metal: fis({ color: 0xb8bcc4, roughness: 0.25, metalness: 1 }),
    escuro: fis({ color: 0x0c0c10, roughness: 0.35, metalness: 0.4 }),
    optica: fis({ color: 0x1b0c3a, roughness: 0.02, metalness: 0.7, clearcoat: 1, iridescence: 1 }),
    silicone: fis({ color: 0x1a1a1c, roughness: 0.5, transparent: true, opacity: 0.9 }),
    led: fis({ color: 0xffffff, emissive: 0x9fd8ff, emissiveIntensity: 0.7 }),
    pcb: fis({ color: 0x0f6b45, roughness: 0.5 }),
    ouro: fis({ color: 0xd9a441, roughness: 0.3, metalness: 1 }),
    bateria: fis({ color: 0x4a78b8, roughness: 0.3, metalness: 0.7 }),
    cobre: fis({ color: 0xc8703a, roughness: 0.3, metalness: 0.9 }),
    flex: fis({ color: 0xd97a12, roughness: 0.4 }),
  };

  function grupo(pai, desloc) {
    const g = new THREE.Group();
    pai.add(g);
    camadas.push({ obj: g, desloc: new THREE.Vector3(...desloc) });
    return g;
  }
  function peca(pai, id, geo, material, x = 0, y = 0, z = 0) {
    const m = new THREE.Mesh(geo, material);
    m.position.set(x, y, z);
    m.userData = { id, mat: material };
    pai.add(m);
    return m;
  }
  const caixa = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const disco = (r, h, eixo) => {
    const g = new THREE.CylinderGeometry(r, r, h, 36);
    return eixo === 'x' ? g.rotateZ(Math.PI / 2) : g.rotateX(Math.PI / 2);
  };

  // frente
  const lentes = grupo(raiz, [0, 0, 6]);
  const frente = grupo(raiz, [0, 0, 3]);
  const miolo = grupo(raiz, [0, 2.2, 0.4]);
  peca(frente, 'armacao', curvar(extrusao(formaFrente(), 0.34, 0.17)), mat.armacao);
  for (const s of [1, -1]) {
    const f = traco(new THREE.Shape(), [1.3, 1.3], LENTE, s);
    peca(lentes, 'lentes', curvar(extrusao(f, 0.1, 0)), mat.lente, 0, 0, 0.04);
    const plaqueta = peca(frente, 'armacao', new THREE.SphereGeometry(0.3, 24, 16), mat.silicone, s * 1.05, -0.75, -0.5);
    plaqueta.scale.set(0.55, 1.7, 0.7);
    plaqueta.rotation.z = s * -0.3;
  }
  // câmera (canto esquerdo) e LED (canto direito)
  for (const s of [-1, 1]) {
    const x = s * 6.62, y = 1.05, z = zCurva(x) + 0.4;
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = Math.atan(2 * CURVA * x);
    frente.add(g);
    const id = s < 0 ? 'camera' : 'armacao';
    peca(g, id, new THREE.TorusGeometry(0.43, 0.075, 16, 48), mat.metal);
    peca(g, id, disco(0.4, 0.1), mat.escuro);
    const olho = peca(g, id, new THREE.SphereGeometry(0.25, 32, 16), mat.optica, 0, 0, 0.03);
    olho.scale.z = 0.4;
    if (s > 0) peca(g, id, new THREE.SphereGeometry(0.06, 12, 8), mat.led, 0.09, 0.09, 0.13);
  }
  // furos dos sensores ToF
  for (const x of [-3.4, 3.4]) {
    peca(frente, 'sensor-frente', disco(0.11, 0.05), mat.optica, x, 1.79, zCurva(x) + 0.35);
    const g = new THREE.Group();
    g.position.set(x, 1.75, zCurva(x));
    miolo.add(g);
    peca(g, 'sensor-frente', caixa(0.95, 0.42, 0.22), mat.escuro);
    peca(g, 'sensor-frente', disco(0.1, 0.06), mat.ouro, -0.22, 0, 0.13);
    peca(g, 'sensor-frente', disco(0.1, 0.06), mat.optica, 0.22, 0, 0.13);
  }
  peca(frente, 'microfone', disco(0.07, 0.05), mat.metal, 0, 1.15, 0.35);
  peca(miolo, 'microfone', disco(0.3, 0.28), mat.ouro, 0, 1.15, 0);
  peca(miolo, 'camera', caixa(0.85, 0.85, 0.3), mat.pcb, -6.4, 1.05, zCurva(-6.4));
  peca(miolo, 'camera', disco(0.3, 0.5), mat.escuro, -6.4, 1.05, zCurva(-6.4) + 0.3);

  // logotipo genérico discreto
  const logo = textura(256, 96, (c) => {
    c.fillStyle = '#e8e8ee'; c.font = 'italic 700 54px Georgia, serif';
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('◆ visão', 128, 50);
  });
  const matLogo = new THREE.MeshStandardMaterial({ map: logo, transparent: true, metalness: 0.6, roughness: 0.3, depthWrite: false });

  // hastes
  for (const s of [1, -1]) {
    const haste = new THREE.Group();
    haste.position.set(s * 7.02, 0, -1.0);
    haste.rotation.y = s * 0.025; // leve fechamento na ponta
    raiz.add(haste);
    const interna = grupo(haste, [0, 0, -0.6]);
    const tampa = grupo(haste, [s * 3.6, 0, -0.6]);
    const dentro = grupo(haste, [s * 1.8, 0, -0.6]);
    const meia = () => extrusao(formaHaste(), 0.27, 0.08).rotateY(Math.PI / 2);
    peca(tampa, 'hastes', meia(), mat.armacao, s * 0.135);
    peca(interna, 'hastes', meia(), mat.armacao, -s * 0.135);
    // ponteira que liga a frente à dobradiça
    peca(interna, 'armacao', caixa(0.5, 1.5, 0.75), mat.armacao, -s * 0.05, 1.2, 0.2);
    for (const y of [0.75, 1.65]) peca(interna, 'hastes', new THREE.CylinderGeometry(0.13, 0.13, 0.5, 20), mat.metal, -s * 0.34, y, -0.1);
    const marca = peca(tampa, 'hastes', new THREE.PlaneGeometry(2.1, 0.8), matLogo, s * 0.36, 1.2, -1.9);
    marca.rotation.y = s * Math.PI / 2;

    const x = s * 0.02;
    peca(dentro, 'sensor-lateral', caixa(0.22, 0.6, 0.8), mat.escuro, x, 1.2, -0.75);
    peca(dentro, 'sensor-lateral', disco(0.16, 0.3, 'x'), mat.metal, x, 1.2, -0.75);
    peca(tampa, 'sensor-lateral', disco(0.1, 0.05, 'x'), mat.optica, s * 0.36, 1.55, -0.5);

    const motor = new THREE.Group();
    motor.position.set(x, 1.1, -2.7);
    dentro.add(motor);
    const matMotor = mat.cobre.clone();
    matMotor.emissive.set(0xff5a1f);
    matMotor.emissiveIntensity = 0;
    peca(motor, 'haptico', disco(0.43, 0.24, 'x'), matMotor);
    peca(motor, 'haptico', disco(0.2, 0.28, 'x'), mat.metal);
    motores.push({ obj: motor, mat: matMotor });
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.05, 8, 40).rotateY(Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xff5a1f, transparent: true, opacity: 0, depthTest: false }));
    halo.position.copy(motor.position);
    halo.visible = false;
    dentro.add(halo);
    halos.push(halo);

    if (s > 0) {
      peca(dentro, 'mcu', caixa(0.08, 0.82, 3), mat.pcb, x, 1.08, -5.2);
      peca(dentro, 'mcu', caixa(0.2, 0.56, 0.9), mat.escuro, x + 0.08, 1.08, -4.7);
      peca(dentro, 'mcu', caixa(0.16, 0.4, 0.4), mat.metal, x + 0.08, 1.08, -5.8);
      for (let i = 0; i < 6; i++) peca(dentro, 'mcu', caixa(0.12, 0.1, 0.1), mat.ouro, x + 0.04, 1.4, -4.4 - i * 0.34);
      peca(dentro, 'usb', caixa(0.3, 0.45, 0.95), mat.metal, x, 1.03, -7.7);
      peca(dentro, 'usb', caixa(0.32, 0.18, 0.6), mat.escuro, x, 1.03, -7.85);
    } else {
      const bat = peca(dentro, 'bateria', new THREE.CapsuleGeometry(0.4, 3.2, 8, 24).rotateX(Math.PI / 2), mat.bateria, x, 1.07, -6);
      bat.scale.x = 0.6;
    }
    peca(dentro, 'som', disco(0.4, 0.22, 'x'), mat.escuro, x, 1.0, -9.4);
    peca(dentro, 'som', new THREE.TorusGeometry(0.27, 0.05, 10, 32).rotateY(Math.PI / 2), mat.metal, s * 0.15, 1.0, -9.4);
    peca(dentro, 'hastes', caixa(0.04, 0.12, 8.4), mat.flex, -s * 0.06, 0.85, -4.9);
  }
  return { raiz, camadas, motores, halos, mat };
}

/* ---------- cena ---------- */
function iniciar() {
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  cena.prepend(renderer.domElement);
  renderer.domElement.setAttribute('aria-hidden', 'true');
  aviso.hidden = true;

  const mundo = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const sala = new RoomEnvironment();
  const ambiente = pmrem.fromScene(sala, 0.04);
  mundo.environment = ambiente.texture;
  sala.dispose();
  pmrem.dispose();
  const luz = new THREE.DirectionalLight(0xffffff, 1.4);
  luz.position.set(-10, 14, 12);
  mundo.add(luz);

  const modelo = criarModelo();
  modelo.raiz.position.z = 5.5;
  mundo.add(modelo.raiz);

  const sombra = new THREE.Mesh(new THREE.PlaneGeometry(26, 22).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({
    map: textura(128, 128, (x) => {
      const g = x.createRadialGradient(64, 64, 4, 64, 64, 64);
      g.addColorStop(0, 'rgba(20,14,10,.34)'); g.addColorStop(1, 'rgba(20,14,10,0)');
      x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    }),
    transparent: true, depthWrite: false,
  }));
  sombra.position.y = -3.8;
  mundo.add(sombra);

  const camera = new THREE.PerspectiveCamera(28, 1, 1, 200);
  const controles = new OrbitControls(camera, renderer.domElement);
  controles.enableDamping = true;
  controles.enablePan = false;
  controles.autoRotateSpeed = 1.6;
  let distancia = 45;
  function vistaInicial() {
    foco = null;
    controles.target.set(0, 0, 0);
    camera.position.setFromSphericalCoords(distancia, 1.38, 0.55);
    controles.update();
    sujo = true;
  }

  const tortoise = tartaruga();
  const CORES = { preto: 0x08080a, tartaruga: 0xffffff, laranja: 0xe4500f, turquesa: 0x058f8c, rosa: 0xd81e68 };
  const fantasma = new THREE.MeshStandardMaterial({ color: 0x8d93a0, transparent: true, opacity: 0.18, depthWrite: false });
  const destaques = new Map();
  let sel = '', alvo = 0, atual = 0, nivel = 0, fase = 0, sujo = true;
  let foco = null, chave = '|0', distAntes = 0;

  const posicionar = (v) => { for (const c of modelo.camadas) c.obj.position.copy(c.desloc).multiplyScalar(v); };

  // enquadra a peça isolada (na abertura final); sem seleção, volta à vista anterior
  function enquadrar() {
    if (!sel) {
      if (distAntes) foco = { centro: new THREE.Vector3(), d: distAntes };
      distAntes = 0;
      return;
    }
    if (!distAntes) distAntes = camera.position.distanceTo(controles.target);
    posicionar(alvo);
    modelo.raiz.updateMatrixWorld(true);
    const total = new THREE.Box3(), lados = [new THREE.Box3(), new THREE.Box3()];
    modelo.raiz.traverse((o) => {
      if (o.userData.id !== sel || !o.isMesh) return;
      const b = new THREE.Box3().setFromObject(o);
      total.union(b);
      lados[b.min.x + b.max.x > 0 ? 1 : 0].union(b);
    });
    posicionar(atual);
    if (total.isEmpty()) return;
    let s = total.getBoundingSphere(new THREE.Sphere());
    // par de peças pequenas e afastadas: foca o lado voltado para a câmera
    const lado = lados[camera.position.x > 0 ? 1 : 0];
    if (!lado.isEmpty()) {
      const l = lado.getBoundingSphere(new THREE.Sphere());
      if (l.radius < s.radius * 0.4) s = l;
    }
    const d = Math.max(s.radius, 1.6) * 1.3 / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2)) / Math.min(1, camera.aspect);
    foco = { centro: s.center, d: Math.min(d, distancia) };
  }

  function destaque(m) {
    if (!destaques.has(m)) {
      const c = m.clone();
      if (c.emissive) { c.emissive.set(0xff5a1f); c.emissiveIntensity = 0.45; }
      destaques.set(m, c);
    }
    return destaques.get(m);
  }
  function aplicar() {
    const d = cena.dataset;
    const a = modelo.mat.armacao;
    a.map = d.cor === 'tartaruga' ? tortoise : null;
    a.color.set(CORES[d.cor] ?? CORES.preto);
    a.needsUpdate = true;
    sel = d.sel || '';
    alvo = Number(d.explodir || 0) / 100;
    nivel = Number(d.nivel || 0);
    controles.autoRotate = d.pausado !== 'true';
    destaques.forEach((c) => c.dispose());
    destaques.clear();
    modelo.raiz.traverse((o) => {
      if (!o.userData.mat) return;
      o.material = !sel ? o.userData.mat : o.userData.id === sel ? destaque(o.userData.mat) : fantasma;
    });
    sujo = true;
    if (chave !== sel + '|' + alvo) {
      const mudou = sel || !chave.startsWith('|');
      chave = sel + '|' + alvo;
      if (mudou) enquadrar();
    }
  }
  cena.addEventListener('estado', aplicar);
  controles.addEventListener('start', () => { if (foco) foco.d = 0; });

  // clique em peça
  const raio = new THREE.Raycaster(), ponteiro = new THREE.Vector2();
  let inicioX = 0, inicioY = 0;
  renderer.domElement.addEventListener('pointerdown', (e) => { inicioX = e.clientX; inicioY = e.clientY; });
  renderer.domElement.addEventListener('pointerup', (e) => {
    if (Math.hypot(e.clientX - inicioX, e.clientY - inicioY) > 6) return;
    const r = renderer.domElement.getBoundingClientRect();
    ponteiro.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
    raio.setFromCamera(ponteiro, camera);
    const hits = raio.intersectObject(modelo.raiz, true).filter((h) => h.object.userData.id);
    const hit = hits.find((h) => h.object.material !== fantasma) || hits[0];
    if (hit) cena.dispatchEvent(new CustomEvent('escolher', { detail: hit.object.userData.id }));
  });

  // teclado: setas giram, + e - aproximam
  const esf = new THREE.Spherical();
  cena.addEventListener('keydown', (e) => {
    const p = { ArrowLeft: [-0.25, 0, 1], ArrowRight: [0.25, 0, 1], ArrowUp: [0, -0.18, 1], ArrowDown: [0, 0.18, 1], '+': [0, 0, 0.88], '=': [0, 0, 0.88], '-': [0, 0, 1.14] }[e.key];
    if (!p) return;
    e.preventDefault();
    foco = null;
    esf.setFromVector3(camera.position.clone().sub(controles.target));
    esf.theta += p[0];
    esf.phi = THREE.MathUtils.clamp(esf.phi + p[1], 0.15, Math.PI - 0.4);
    esf.radius = THREE.MathUtils.clamp(esf.radius * p[2], controles.minDistance, controles.maxDistance);
    camera.position.setFromSpherical(esf).add(controles.target);
    sujo = true;
  });
  document.getElementById('btn-vista').addEventListener('click', vistaInicial);
  controles.maxPolarAngle = Math.PI - 0.4;

  // enquadramento pelo Box3
  const esfera = new THREE.Box3().setFromObject(modelo.raiz).getBoundingSphere(new THREE.Sphere());
  let primeira = true;
  function redimensionar() {
    const w = cena.clientWidth, h = cena.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    distancia = esfera.radius * 0.76 / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2)) / Math.min(1, camera.aspect * 0.8);
    controles.minDistance = distancia * 0.15;
    controles.maxDistance = distancia * 1.6;
    if (primeira) { primeira = false; vistaInicial(); }
    if (sel) { distAntes = distancia; enquadrar(); }
    sujo = true;
  }
  new ResizeObserver(redimensionar).observe(cena);
  let pendente = 0; // mudança só de DPR não dispara o ResizeObserver
  addEventListener('resize', () => { pendente ||= requestAnimationFrame(() => { pendente = 0; redimensionar(); }); });

  let ultimo = 0, naTela = true;
  function quadro(t) {
    const dt = Math.max(0, Math.min((t - ultimo) / 1000, 0.05));
    ultimo = t;
    if (Math.abs(alvo - atual) > 0.001) {
      atual = reduzir.matches ? alvo : atual + (alvo - atual) * (1 - Math.exp(-7 * dt));
      posicionar(atual);
      sombra.position.y = -3.8 - atual;
      sujo = true;
    }
    const k = reduzir.matches ? 1 : 1 - Math.exp(-6 * dt);
    const zoom = sel ? 1 : 1 - 0.28 * atual;
    if (Math.abs(camera.zoom - zoom) > 0.001) {
      camera.zoom += (zoom - camera.zoom) * k;
      camera.updateProjectionMatrix();
      sujo = true;
    }
    if (foco) {
      const v = camera.position.sub(controles.target);
      const raioAtual = v.length();
      controles.target.lerp(foco.centro, k);
      if (foco.d) v.setLength(raioAtual + (foco.d - raioAtual) * k);
      v.add(controles.target);
      if (controles.target.distanceTo(foco.centro) < 0.01 && (!foco.d || Math.abs(raioAtual - foco.d) < 0.05)) foco = null;
      sujo = true;
    }
    const pulsando = nivel > 0 && !reduzir.matches;
    fase = pulsando ? (fase + dt / (1.1 - nivel * 0.9)) % 1 : 0;
    const onda = pulsando ? Math.sin(fase * Math.PI) : 0;
    for (const m of modelo.motores) {
      m.obj.scale.setScalar(1 + onda * nivel * 0.45);
      m.mat.emissiveIntensity = nivel * (0.25 + onda);
    }
    for (const h of modelo.halos) {
      h.visible = nivel > 0 && (!sel || sel === 'haptico');
      h.scale.setScalar(1 + fase * 1.6 * nivel);
      h.material.opacity = nivel * (pulsando ? 1 - fase : 0.7);
    }
    if (controles.update(dt) || pulsando || sujo) renderer.render(mundo, camera);
    sujo = false;
  }
  function ligar() {
    const ativo = naTela && !document.hidden;
    ultimo = performance.now();
    renderer.setAnimationLoop(ativo ? quadro : null);
  }
  new IntersectionObserver(([e]) => { naTela = e.isIntersecting; ligar(); }).observe(cena);
  document.addEventListener('visibilitychange', ligar);
  renderer.domElement.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    aviso.hidden = false;
    aviso.textContent = 'O 3D foi interrompido pelo navegador. Recarregue a página.';
  });
  renderer.domElement.addEventListener('webglcontextrestored', () => { aviso.hidden = true; sujo = true; });
  addEventListener('pagehide', (e) => {
    if (e.persisted) return;
    renderer.setAnimationLoop(null);
    mundo.traverse((o) => {
      o.geometry?.dispose();
      if (o.material) { o.material.map?.dispose(); o.material.dispose(); }
    });
    Object.values(modelo.mat).forEach((m) => m.dispose());
    tortoise.dispose(); ambiente.dispose(); fantasma.dispose(); controles.dispose(); renderer.dispose();
  });

  aplicar();
  ligar();
}

if (renderer) iniciar();
