// 平安割烹 〜千年前の一番出汁〜  — deterministic 3D animation (render any time t)
import * as THREE from './node_modules/three/build/three.module.js';

const W = 1280, H = 720;
const FONT = '"Noto Serif JP", serif';

// ---------- utils ----------
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const win = (t, a, b, f = 0.3) => ss(a, a + f, t) * (1 - ss(b - f, b, t)); // window with fades
const backOut = (x) => { x = clamp(x); const c = 2.2; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// ---------- renderer ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(W, H);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.domElement.id = 'gl';
document.body.appendChild(renderer.domElement);

const out = document.createElement('canvas');
out.width = W; out.height = H;
document.body.appendChild(out);
const ctx = out.getContext('2d');

const camera = new THREE.PerspectiveCamera(40, W / H, 0.05, 400);

// ---------- builders ----------
const matCache = new Map();
function M(c, o = {}) {
  if (typeof c === 'object') return c;
  const key = c + JSON.stringify(o);
  if (!o.unique && matCache.has(key)) return matCache.get(key);
  const m = new THREE.MeshStandardMaterial({
    color: c, flatShading: o.flat ?? true, roughness: o.r ?? 0.85, metalness: o.m ?? 0,
    emissive: o.e ?? 0x000000, emissiveIntensity: o.ei ?? 1,
    transparent: o.op != null, opacity: o.op ?? 1, side: o.side ?? THREE.FrontSide,
  });
  if (!o.unique) matCache.set(key, m);
  return m;
}
function mesh(geo, mat, x = 0, y = 0, z = 0, p) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z);
  m.castShadow = true; m.receiveShadow = true; if (p) p.add(m); return m;
}
const B = (w, h, d, c, x, y, z, p) => mesh(new THREE.BoxGeometry(w, h, d), M(c), x, y, z, p);
const C = (rt, rb, h, c, x, y, z, p, seg = 10) => mesh(new THREE.CylinderGeometry(rt, rb, h, seg), M(c), x, y, z, p);
const S = (r, c, x, y, z, p, seg = 12) => mesh(new THREE.SphereGeometry(r, seg, Math.max(6, (seg * 0.75) | 0)), M(c), x, y, z, p);
const G = (p, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); if (p) p.add(g); return g; };

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function skyTex(top, mid, bot) {
  return canvasTex(4, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, top); gr.addColorStop(0.6, mid); gr.addColorStop(1, bot);
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
}
const softTex = canvasTex(64, 64, (g) => {
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.4, 'rgba(255,255,255,0.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
});

// vertical Japanese text drawing (right-to-left columns)
function vText(g, str, x, y, size, gap = 1.12) {
  let cy = y;
  for (const ch of str) {
    if (ch === '\n') continue;
    const rot = 'ー〜—…'.includes(ch);
    g.save(); g.translate(x, cy + size * 0.5);
    if (rot) g.rotate(Math.PI / 2);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ch, 0, 0); g.restore();
    cy += size * gap;
  }
}

// ---------- particle "steam" ----------
function makeSteam(n, o) {
  const grp = new THREE.Group();
  const sprites = [];
  const R = rng(o.seed ?? 7);
  for (let i = 0; i < n; i++) {
    const m = new THREE.SpriteMaterial({ map: softTex, color: o.color ?? 0xffffff, transparent: true, opacity: 0, depthWrite: false, blending: o.add ? THREE.AdditiveBlending : THREE.NormalBlending });
    const s = new THREE.Sprite(m); grp.add(s);
    sprites.push({ s, ph: R(), a: R() * Math.PI * 2, sp: 0.7 + R() * 0.6, sz: 0.6 + R() * 0.8 });
  }
  grp.position.copy(o.pos);
  return {
    obj: grp,
    update(t, k = 1, extra = {}) {
      const rise = (extra.height ?? o.height) * (extra.hmul ?? 1);
      const spread = o.spread * (extra.smul ?? 1);
      for (const p of sprites) {
        const ph = (t * o.speed * p.sp + p.ph) % 1;
        const r = spread * (0.2 + ph) ;
        p.s.position.set(Math.cos(p.a + ph * 3) * r * 0.6 + Math.sin(t * 0.7 + p.a) * 0.03, ph * rise, Math.sin(p.a + ph * 2) * r * 0.6);
        const sz = o.size * p.sz * (0.4 + ph * 1.4) * (extra.szmul ?? 1);
        p.s.scale.set(sz, sz, sz);
        p.s.material.opacity = clamp(Math.sin(ph * Math.PI) * (o.alpha ?? 0.35) * k, 0, 1);
      }
    },
  };
}

// ---------- characters ----------
function makeChar(o) {
  const g = new THREE.Group();
  const sk = o.skin ?? 0xf0c9a2;
  const body = G(g);
  const robeM = M(o.robe);
  if (o.seated) {
    body.position.y = -0.42;
    C(0.5, 0.62, 0.32, o.robe2 ?? o.robe, 0, 0.16 + 0.42, 0.05, body, 12);
  }
  C(0.25, 0.44, 1.0, robeM, 0, 0.5, 0, body, 10);
  if (o.robe2 && !o.seated) C(0.4, 0.5, 0.35, o.robe2, 0, 0.18, 0, body, 10);
  C(0.13, 0.2, 0.09, o.collar ?? 0xf6f2e8, 0, 1.02, 0, body, 10);
  if (o.obi) C(0.335, 0.35, 0.1, o.obi, 0, 0.64, 0, body, 10);
  if (o.apron) { const a = B(0.44, 0.62, 0.04, o.apron, 0, 0.5, 0.37, body); a.rotation.x = -0.16; }
  // head
  const headG = G(body, 0, 1.27, 0);
  const headM = new THREE.MeshStandardMaterial({ color: sk, flatShading: true, roughness: 0.8 });
  mesh(new THREE.SphereGeometry(0.22, 14, 10), headM, 0, 0, 0, headG);
  const eyes = [];
  for (const s of [-1, 1]) {
    const e = S(0.032, 0x161616, s * 0.08, 0.02, 0.195, headG, 8); eyes.push(e);
    const br = B(0.085, 0.018, 0.015, o.hairC ?? 0x1c1c1c, s * 0.085, 0.095, 0.2, headG);
    br.rotation.z = s * (o.browTilt ?? 0); br.userData.s = s;
    eyes.push(br);
  }
  const mouth = B(0.07, 0.016, 0.012, 0x7a3428, 0, -0.085, 0.205, headG);
  if (o.cheek) for (const s of [-1, 1]) S(0.035, 0xf0a0a0, s * 0.13, -0.04, 0.16, headG, 8);
  if (o.mustache) { const m1 = B(0.18, 0.03, 0.02, 0x111111, 0, -0.05, 0.212, headG); m1.rotation.z = 0; S(0.03, 0x111111, 0, -0.17, 0.17, headG, 8); }
  // hats / hair
  const hair = o.hairC ?? 0x161616;
  if (o.hat === 'wabo') { C(0.19, 0.215, 0.17, 0xfbfbf8, 0, 0.2, -0.005, headG, 14); }
  if (o.hat === 'eboshi') { const e = C(0.1, 0.2, 0.46, 0x141414, 0, 0.34, -0.04, headG, 10); e.rotation.x = -0.18; S(0.215, hair, 0, 0.03, -0.03, headG, 12).scale.set(1, 0.8, 1); }
  if (o.hat === 'kanmuri') {
    C(0.17, 0.21, 0.13, 0x141414, 0, 0.2, 0, headG, 12); C(0.065, 0.075, 0.2, 0x141414, 0, 0.33, -0.07, headG, 8);
    const ei = B(0.07, 0.6, 0.012, 0x141414, 0, 0.12, -0.27, headG); ei.rotation.x = 0.45;
  }
  if (o.hat === 'kid') { S(0.232, hair, 0, 0.05, -0.04, headG, 12); S(0.075, hair, 0, 0.27, -0.03, headG, 8); }
  if (o.hat === 'cap') { const e = C(0.12, 0.2, 0.26, 0x2a2a2a, 0, 0.24, -0.02, headG, 8); e.rotation.x = -0.35; }
  if (o.hat === 'lady') { S(0.235, hair, 0, 0.04, -0.04, headG, 12); B(0.42, 1.05, 0.1, hair, 0, -0.45, -0.2, headG); }
  // arms (pivot at shoulder)
  const arms = [];
  for (const s of [-1, 1]) {
    const pv = G(body, s * 0.3, 0.95, 0);
    C(0.09, o.wide ? 0.2 : 0.13, 0.5, robeM, 0, -0.25, 0, pv, 8);
    const hand = S(0.065, sk, 0, -0.53, 0, pv, 8);
    pv.userData.hand = hand;
    arms.push(pv);
  }
  g.userData = { body, headG, headM, armL: arms[0], armR: arms[1], mouth, eyes, seated: !!o.seated };
  if (o.scale) g.scale.setScalar(o.scale);
  return g;
}
function pose(ch, p = {}) {
  const u = ch.userData;
  const wph = p.walk;
  u.body.position.y = (u.seated ? -0.42 : 0) + (wph != null ? Math.abs(Math.sin(wph)) * 0.05 : 0) + (p.dy ?? 0);
  u.body.rotation.x = p.lean ?? 0;
  u.body.rotation.z = p.tilt ?? 0;
  const sw = wph != null ? Math.sin(wph) * 0.45 : 0;
  u.armL.rotation.set(p.aL ?? sw, 0, p.aLz ?? -0.08);
  u.armR.rotation.set(p.aR ?? -sw, 0, p.aRz ?? 0.08);
  u.headG.rotation.set(p.hx ?? 0, p.hy ?? 0, p.hz ?? 0);
  const ey = p.eyes ?? 1;
  u.eyes.forEach((e, i) => { if (i % 2 === 0) e.scale.set(1, ey, 1); else { e.rotation.z = e.userData.s * (p.brow ?? 0); e.position.y = 0.095 + (p.browY ?? 0); } });
  u.mouth.scale.set(p.mw ?? 1, p.mo ?? 1, 1);
}
const NPC_ROBES = [0x7a8f6a, 0x8a5a3c, 0x5c6f8a, 0xb59a6a, 0x6a4a6a, 0x9a7a4a, 0x4e6a5a, 0xa06a50, 0x6f7f9f, 0x8f8f6a];

function makeBowl(o = {}) {
  const g = new THREE.Group();
  const r = o.r ?? 0.1;
  const outer = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), M(o.out ?? 0x5a3a24, { side: THREE.DoubleSide, r: 0.4, flat: false }));
  outer.scale.y = 0.75; outer.position.y = r * 0.75; g.add(outer); outer.castShadow = true;
  const inner = new THREE.Mesh(new THREE.SphereGeometry(r * 0.96, 18, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), M(o.in ?? 0x3a2214, { side: THREE.BackSide, r: 0.3, flat: false }));
  inner.scale.y = 0.72; inner.position.y = r * 0.75; g.add(inner);
  C(r * 0.45, r * 0.5, r * 0.18, o.out ?? 0x5a3a24, 0, r * 0.06, 0, g, 14);
  const broth = new THREE.Mesh(new THREE.CircleGeometry(r * 0.88, 24), M(o.broth ?? 0xd9b45a, { e: o.brothE ?? 0x4a3410, r: 0.2, flat: false, unique: true }));
  broth.rotation.x = -Math.PI / 2; broth.position.y = r * 0.62; g.add(broth);
  g.userData.broth = broth;
  return g;
}

// ---------- textures ----------
let TX = {};
function buildTextures() {
  TX.noren = canvasTex(512, 160, (g, w, h) => {
    g.fillStyle = '#1f3358'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#16264a'; for (const x of [w / 3, 2 * w / 3]) g.fillRect(x - 3, 30, 6, h);
    g.fillStyle = '#f4efe2'; g.font = `900 92px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    ['割', '烹', '健'].forEach((c, i) => g.fillText(c, w / 6 + i * w / 3, h / 2 + 10));
  });
  TX.blind = canvasTex(256, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    for (let y = 0; y < h; y += 4) { g.fillStyle = `rgba(${170 + (y % 12)},${140 + (y % 8)},80,0.85)`; g.fillRect(0, y, w, 2); }
    g.fillStyle = 'rgba(40,80,60,0.95)'; g.fillRect(0, 0, w, 18); g.fillRect(0, 0, 10, h); g.fillRect(w - 10, 0, 10, h);
    g.fillStyle = 'rgba(200,160,60,0.9)'; for (let x = 6; x < w; x += 24) g.fillRect(x, 5, 10, 8);
    g.fillStyle = 'rgba(40,80,60,0.95)'; for (const x of [w * 0.3, w * 0.7]) g.fillRect(x - 4, 0, 8, h);
  });
  TX.byobu = canvasTex(512, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#d9b04a'); gr.addColorStop(1, '#c9982f');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = '#3f6a4a'; g.beginPath(); g.moveTo(0, h * 0.8); g.quadraticCurveTo(w * 0.2, h * 0.2, w * 0.4, h * 0.7); g.quadraticCurveTo(w * 0.6, h * 0.35, w * 0.8, h * 0.75); g.lineTo(w, h * 0.6); g.lineTo(w, h); g.lineTo(0, h); g.fill();
    g.strokeStyle = '#2d5a8a'; g.lineWidth = 6; for (let i = 0; i < 5; i++) { g.beginPath(); for (let x = 0; x <= w; x += 8) g.lineTo(x, h * 0.85 + Math.sin(x * 0.05 + i) * 6 + i * 8); g.stroke(); }
    g.fillStyle = 'rgba(255,255,255,0.6)'; for (let i = 0; i < 6; i++) { g.beginPath(); g.ellipse(60 + i * 80, 40 + (i % 2) * 20, 40, 10, 0, 0, Math.PI * 2); g.fill(); }
    g.strokeStyle = '#111'; g.lineWidth = 3; for (let x = 0; x <= w; x += w / 4) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
  });
  TX.washi = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#efe4c8'; g.fillRect(0, 0, w, h);
    const R = rng(3); for (let i = 0; i < 3000; i++) { g.fillStyle = `rgba(120,90,40,${R() * 0.06})`; g.fillRect(R() * w, R() * h, 1 + R() * 3, 1); }
  });
  TX.page = canvasTex(768, 552, (g, w, h) => {
    g.fillStyle = '#e8d9b4'; g.fillRect(0, 0, w, h);
    const R = rng(11); for (let i = 0; i < 4000; i++) { g.fillStyle = `rgba(110,80,30,${R() * 0.08})`; g.fillRect(R() * w, R() * h, 1 + R() * 3, 1 + R() * 2); }
    g.fillStyle = 'rgba(140,100,40,0.18)'; g.beginPath(); g.ellipse(w * 0.25, h * 0.75, 70, 40, 0.3, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#1b130c';
    g.font = `900 54px ${FONT}`; vText(g, '出汁之引方', w - 70, 40, 54, 1.1);
    g.font = `700 30px ${FONT}`;
    const cols = ['昆布ハ水ニ浸シ置キ', '沸ク手前ニテ引キ上グ', '煮立テルベカラズ', '素材ノ力ヲ引キ出スベシ', '豪華ナルハ道ニ非ズ'];
    cols.forEach((s, i) => vText(g, s, w - 150 - i * 58, 60, 30, 1.18));
    g.font = `700 28px ${FONT}`; vText(g, '師・健ヨリ伝フ', 150, 200, 28, 1.15);
    g.font = `900 34px ${FONT}`; vText(g, '小鷹', 92, 300, 34, 1.1);
    g.fillStyle = '#b5281e'; g.fillRect(70, 395, 46, 46); g.fillStyle = '#e8d9b4'; g.font = `900 30px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('鷹', 93, 419);
  });
  TX.planks = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#6a4a30'; g.fillRect(0, 0, w, h);
    const R = rng(5);
    for (let x = 0; x < w; x += 32) { g.fillStyle = `rgba(${90 + R() * 30},${60 + R() * 20},${35 + R() * 10},1)`; g.fillRect(x, 0, 31, h); g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(x + 31, 0, 1, h); }
  });
  TX.planks.wrapS = TX.planks.wrapT = THREE.RepeatWrapping;
  TX.dirt = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#cbb68a'; g.fillRect(0, 0, w, h);
    const R = rng(9); for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(${100 + R() * 60},${80 + R() * 40},50,${R() * 0.18})`; g.fillRect(R() * w, R() * h, 2 + R() * 4, 2 + R() * 3); }
  });
  TX.dirt.wrapS = TX.dirt.wrapT = THREE.RepeatWrapping; TX.dirt.repeat.set(30, 30);
}

// ---------- camera keyframes ----------
function camKeys(t, keys) {
  let i = 0; while (i < keys.length - 2 && t >= keys[i + 1][0]) i++;
  const a = keys[i], b = keys[Math.min(i + 1, keys.length - 1)];
  const u = a === b ? 0 : ss(0, 1, (t - a[0]) / (b[0] - a[0]));
  camera.position.set(lerp(a[1][0], b[1][0], u), lerp(a[1][1], b[1][1], u), lerp(a[1][2], b[1][2], u));
  camera.lookAt(lerp(a[2][0], b[2][0], u), lerp(a[2][1], b[2][1], u), lerp(a[2][2], b[2][2], u));
  const fa = a[3] ?? 40, fb = b[3] ?? 40;
  camera.fov = lerp(fa, fb, u); camera.updateProjectionMatrix();
}
function dirLight(sc, color, I, pos, size = 12) {
  const d = new THREE.DirectionalLight(color, I); d.position.set(...pos); d.castShadow = true;
  d.shadow.mapSize.set(2048, 2048); const c = d.shadow.camera; c.left = -size; c.right = size; c.top = size; c.bottom = -size; c.near = 0.5; c.far = 120; d.shadow.bias = -0.0005; d.shadow.normalBias = 0.02;
  sc.add(d); sc.add(d.target); return d;
}
function lathePot(color, opts = {}) {
  const pts = [[0, 0], [0.3, 0], [0.32, 0.03], [0.32, 0.27], [0.345, 0.29], [0.34, 0.3]].map(([x, y]) => new THREE.Vector2(x, y));
  const m = new THREE.Mesh(new THREE.LatheGeometry(pts, 28), M(color, { m: opts.m ?? 0.6, r: 0.35, flat: false, side: THREE.DoubleSide }));
  m.castShadow = true; m.receiveShadow = true; return m;
}

// =====================================================================
// SCENE: modern kitchen (intro + ending)
// =====================================================================
function buildKitchen() {
  const sc = new THREE.Scene();
  sc.background = new THREE.Color(0x150e09);
  sc.fog = new THREE.Fog(0x150e09, 9, 22);
  B(20, 0.1, 20, 0x2b2119, 0, -0.05, 0, sc);
  B(12, 5, 0.2, 0x4a3526, 0, 2.5, -2.2, sc);
  for (let i = -6; i <= 6; i++) B(0.06, 5, 0.05, 0x5f4632, i * 0.9, 2.5, -2.08, sc);
  B(4, 0.08, 0.45, 0x9a7a52, -2.6, 2.1, -1.9, sc);
  const R = rng(2);
  for (let i = 0; i < 9; i++) { const c = [0xe8e2d4, 0x2a4a6a, 0x8a3a2a, 0x3a5a3a][i % 4]; C(0.08 + R() * 0.05, 0.1, 0.1 + R() * 0.25, c, -4.2 + i * 0.4, 2.2 + 0.08, -1.9, sc, 10); }
  const nor = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 0.65), new THREE.MeshStandardMaterial({ map: TX.noren, roughness: 0.9 }));
  nor.position.set(2.2, 2.55, -2.08); sc.add(nor);
  // stove & pot
  B(1.3, 0.6, 0.8, 0x3a3a3c, 0, 0.3, 0.8, sc); B(1.32, 0.04, 0.82, 0x1e1e1e, 0, 0.61, 0.8, sc);
  const flame = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.025, 6, 20), M(0x3a7bff, { e: 0x2a5bff, ei: 2, unique: true }));
  flame.rotation.x = -Math.PI / 2; flame.position.set(0, 0.64, 0.8); sc.add(flame);
  const pot = lathePot(0xb87333); pot.position.set(0, 0.63, 0.8); sc.add(pot);
  const water = new THREE.Mesh(new THREE.CircleGeometry(0.315, 28), M(0xd8c27a, { e: 0x5a4518, r: 0.15, flat: false, unique: true }));
  water.rotation.x = -Math.PI / 2; water.position.set(0, 0.63 + 0.25, 0.8); sc.add(water);
  // side counters
  B(1.3, 0.9, 0.9, 0xd9bf94, 1.4, 0.45, 0.75, sc); B(1.3, 0.9, 0.9, 0xd9bf94, -1.4, 0.45, 0.75, sc);
  B(0.5, 0.05, 0.35, 0xe8dcc8, -1.4, 0.93, 0.75, sc); // cutting board
  const knife = B(0.36, 0.01, 0.05, 0xd8dde0, -1.35, 0.965, 0.75, sc); knife.material = M(0xd8dde0, { m: 0.9, r: 0.2 });
  // book (ending)
  const book = G(sc, 1.4, 0.9, 0.75);
  B(0.5, 0.06, 0.36, 0xe0d0aa, 0, 0.035, 0, book);
  B(0.52, 0.015, 0.38, 0x4a2e18, 0, 0.005, 0, book);
  const pageM = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.36), new THREE.MeshStandardMaterial({ map: TX.page, roughness: 0.95 }));
  pageM.rotation.x = -Math.PI / 2; pageM.position.y = 0.066; book.add(pageM);
  const coverP = G(book, 0.26, 0.07, 0);
  B(0.52, 0.015, 0.38, 0x5a3a20, -0.26, 0.0, 0, coverP);
  const lbl = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.26), new THREE.MeshStandardMaterial({ map: canvasTex(80, 220, (g, w, h) => { g.fillStyle = '#e8dcc0'; g.fillRect(0, 0, w, h); g.fillStyle = '#222'; g.font = `900 48px ${FONT}`; vText(g, '料理書', w / 2, 20, 48, 1.3); }) }));
  lbl.rotation.x = -Math.PI / 2; lbl.position.set(-0.12, 0.009, 0); coverP.add(lbl);
  const inside = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.36), new THREE.MeshStandardMaterial({ map: TX.washi, roughness: 0.95 }));
  inside.rotation.x = Math.PI / 2; inside.position.set(-0.26, -0.009, 0); coverP.add(inside);
  const bookGlow = new THREE.PointLight(0xffd890, 0, 2, 2); bookGlow.position.set(1.4, 1.3, 0.75); sc.add(bookGlow);
  // pendants
  const pend = [];
  for (const x of [-1.6, 0, 1.6]) {
    C(0.005, 0.005, 1.2, 0x111111, x, 3.5, 0.6, sc, 4); C(0.06, 0.32, 0.26, 0x2a1a10, x, 2.85, 0.6, sc, 12);
    S(0.07, 0xffe0a0, x, 2.72, 0.6, sc, 8).material = M(0xffe0a0, { e: 0xffc060, ei: 3 });
    const pl = new THREE.PointLight(0xffb468, 7, 7, 1.6); pl.position.set(x, 2.6, 0.6); sc.add(pl); pend.push(pl);
  }
  const hemi = new THREE.HemisphereLight(0xffe2c0, 0x201510, 0.55); sc.add(hemi);
  const key = dirLight(sc, 0xffd9a8, 1.1, [3, 6, 6], 5);
  // window light (ending morning)
  const winL = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.4), new THREE.MeshBasicMaterial({ color: 0xdfefff }));
  winL.position.set(-2.0, 2.6, -2.09); sc.add(winL); winL.visible = false;
  const morning = dirLight(sc, 0xdfe8ff, 0, [-4, 5, 3], 5);

  const chef = makeChar({ robe: 0xf6f6f2, apron: 0x1d2c4c, obi: 0x1d2c4c, hat: 'wabo', browTilt: -0.1 });
  chef.position.set(0, 0, 0.08); sc.add(chef);
  const kP = G(chef.userData.armR.userData.hand);
  const kombu = B(0.17, 0.45, 0.02, 0x2c3a1e, 0, -0.2, 0.02, kP); B(0.02, 0.45, 0.17, 0x2c3a1e, 0, 0, 0, kombu);
  kombu.material = M(0x2a381c, { r: 0.5 });
  const steam = makeSteam(40, { pos: new THREE.Vector3(0, 0.9, 0.8), spread: 0.35, height: 1.6, speed: 0.22, size: 0.45, alpha: 0.32 });
  sc.add(steam.obj);
  const ending = makeSteam(30, { pos: new THREE.Vector3(1.4, 1.0, 0.75), spread: 0.4, height: 0.9, speed: 0.15, size: 0.022, alpha: 0.9, add: true, color: 0xffd070, seed: 21 });
  sc.add(ending.obj);

  return {
    scene: sc,
    update(t) {
      const end = t >= 150;
      book.visible = end;
      winL.visible = end;
      if (!end) {
        // intro: chef simmering kombu, lifts at 9.5s
        const lift = ss(9.3, 11.6, t);
        const aR = lerp(-1.32, -2.35, lift) + Math.sin(t * 1.3) * 0.02;
        pose(chef, { aR, aRz: 0.15, aL: -0.15, hx: 0.28 - lift * 0.12, eyes: 1, brow: 0.05 });
        kP.rotation.x = -aR;
        const k = 1 + ss(10.5, 13.8, t) * 6;
        steam.update(t, Math.min(k, 2.4), { hmul: 1 + ss(11, 14, t) * 0.6, smul: 1 + ss(11, 14, t) * 2.5, szmul: 1 + ss(11, 14, t) * 3 });
        water.material.emissive.setHex(0x5a4518); water.material.emissiveIntensity = 1 + ss(10, 14, t) * 5;
        ending.update(t, 0);
        hemi.intensity = 0.55; key.intensity = 1.1; morning.intensity = 0; pend.forEach(p => p.intensity = 7);
        sc.background.setHex(0x150e09);
        camKeys(t, [[0, [0, 2.3, 6.2], [0, 1.1, 0.4], 40], [4, [1.3, 1.7, 3.9], [0, 1.05, 0.6], 38], [8.2, [0.9, 1.45, 2.5], [0, 0.98, 0.75], 36], [11.2, [0.45, 1.32, 1.85], [0, 1.0, 0.8], 40], [14, [0.04, 1.02, 1.05], [0, 1.0, 0.8], 75]]);
      } else {
        // ending: morning, chef back in kitchen, book appears
        const look = ss(150.2, 152.6, t);
        const turn = ss(152.4, 153.8, t);
        chef.rotation.y = -turn * 0.75;
        pose(chef, { aR: lerp(-0.6, -0.2, look), aL: -0.15, hy: Math.sin((t - 150) * 2.2) * 0.5 * (1 - turn) , hx: turn * 0.35, eyes: 1, brow: -0.1, mo: 2 });
        kP.rotation.x = 0.6; kombu.visible = t < 152;
        coverP.rotation.z = -Math.PI * ss(153.6, 155.4, t) * 0.97;
        bookGlow.intensity = 1.2 * ss(153.6, 155, t);
        steam.update(t, 0.35);
        ending.update(t, ss(153.8, 155.5, t));
        water.material.emissiveIntensity = 1;
        hemi.intensity = 0.9; key.intensity = 0.5; morning.intensity = 1.6; pend.forEach(p => p.intensity = 2.5);
        sc.background.setHex(0x2a2018);
        camKeys(t, [[150, [0, 1.75, 4.2], [0.2, 1.15, 0.4], 40], [152.4, [1.7, 1.65, 2.9], [1.2, 1.0, 0.75], 40], [155, [1.55, 1.95, 1.2], [1.52, 0.9, 0.72], 40], [161, [1.53, 1.62, 0.98], [1.52, 0.9, 0.72], 40]]);
      }
    },
  };
}

// =====================================================================
// SCENE: Suzaku-oji street
// =====================================================================
function makeRoof(w, d, h, color) {
  const m = mesh(new THREE.ConeGeometry(0.7071, 1, 4, 1), M(color));
  m.rotation.y = Math.PI / 4; m.scale.set(w, h, d); return m;
}
function makeGate(sc, z) {
  const g = G(sc, 0, 0, z);
  const red = 0xc4422c;
  B(18, 0.9, 7, 0xd2c6ae, 0, 0.45, 0, g);
  for (let i = -3; i <= 3; i++) for (const zz of [-2.2, 2.2]) C(0.28, 0.3, 5, red, i * 2.4, 3.4, zz, g, 10);
  B(17.4, 0.5, 0.5, red, 0, 5.9, 2.2, g); B(17.4, 0.5, 0.5, red, 0, 5.9, -2.2, g);
  for (let i = -3; i < 3; i++) B(1.9, 1.2, 0.2, 0xf2ece0, i * 2.4 + 1.2, 5.3, -2.2, g);
  const r1 = makeRoof(1, 1, 1, 0x4c5853); r1.scale.set(22, 2.4, 9.5); r1.position.set(0, 7.3, 0); g.add(r1);
  B(13, 1.6, 4.4, 0xf2ece0, 0, 9.2, 0, g);
  for (let i = -2; i <= 2; i++) C(0.22, 0.24, 1.8, red, i * 2.8, 9.2, 2.25, g, 8);
  const r2 = makeRoof(1, 1, 1, 0x4c5853); r2.scale.set(18, 3.2, 8); r2.position.set(0, 11.5, 0); g.add(r2);
  for (const s of [-1, 1]) B(0.4, 0.9, 0.3, 0xd8b040, s * 4.6, 12.6, 0, g).material = M(0xd8b040, { m: 0.6, r: 0.3 });
  return g;
}
function makeWillow(p, x, z, seed) {
  const g = G(p, x, 0, z);
  C(0.12, 0.2, 2.6, 0x5a4030, 0, 1.3, 0, g, 6);
  const R = rng(seed);
  const crown = S(1.1, 0x7d9c52, 0, 2.9, 0, g, 8); crown.scale.set(1, 0.7, 1);
  const hangs = [];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + R();
    const pv = G(g, Math.cos(a) * 0.85, 2.7, Math.sin(a) * 0.85);
    const c = mesh(new THREE.ConeGeometry(0.28, 1.8 + R() * 0.6, 5), M(0x8aab5a), 0, -0.9, 0, pv); c.rotation.x = Math.PI;
    hangs.push(pv);
  }
  g.userData.hangs = hangs; return g;
}
function makeOxCart(p) {
  const g = G(p);
  const cab = G(g, 0, 0, 0);
  B(1.4, 1.2, 2.0, 0xc8a46a, 0, 1.55, 0, cab);
  B(1.45, 0.08, 2.05, 0x3a2414, 0, 1.0, 0, cab);
  const roof = B(1.7, 0.18, 2.5, 0x2a1e18, 0, 2.22, 0, cab);
  B(1.0, 0.7, 0.05, 0x8a2a2a, 0, 1.55, 1.02, cab);
  const wheels = [];
  for (const s of [-1, 1]) {
    const w = mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.12, 18), M(0x3a2618), s * 0.82, 0.9, 0, g);
    w.rotation.z = Math.PI / 2; wheels.push(w);
    for (let i = 0; i < 4; i++) { const sp = B(0.06, 1.7, 0.06, 0x5a3a22, 0, 0, 0, w); sp.rotation.x = (i / 4) * Math.PI; }
    B(0.06, 0.06, 2.6, 0x3a2414, s * 0.45, 0.95, 2.0, g);
  }
  const ox = G(g, 0, 0, 3.5);
  B(0.8, 0.8, 1.6, 0x2a2522, 0, 1.05, 0, ox);
  B(0.5, 0.5, 0.55, 0x2a2522, 0, 1.25, 1.0, ox);
  for (const s of [-1, 1]) { const h = mesh(new THREE.ConeGeometry(0.05, 0.3, 5), M(0xe8e0cc), s * 0.25, 1.55, 1.0, ox); h.rotation.z = -s * 0.6; }
  const legs = [];
  for (const [x, z] of [[-0.28, 0.6], [0.28, 0.6], [-0.28, -0.6], [0.28, -0.6]]) { const lg = G(ox, x, 0.75, z); B(0.18, 0.75, 0.18, 0x231e1b, 0, -0.37, 0, lg); legs.push(lg); }
  g.userData = { wheels, legs }; return g;
}
function buildStreet() {
  const sc = new THREE.Scene();
  sc.background = skyTex('#7fb2de', '#cfe0e8', '#f2e4c4');
  sc.fog = new THREE.Fog(0xe8dcc0, 30, 120);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(300, 300), new THREE.MeshStandardMaterial({ map: TX.dirt, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; sc.add(ground);
  for (const s of [-1, 1]) {
    B(1.0, 2.2, 140, 0xe6d8b8, s * 10, 1.1, -40, sc);
    B(1.7, 0.3, 140, 0x4a504c, s * 10, 2.35, -40, sc);
    for (let z = 20; z > -95; z -= 10) B(1.1, 2.2, 0.15, 0xb8a888, s * 10, 1.1, z, sc);
    // houses beyond walls
    for (let z = 10; z > -90; z -= 9) { const h = G(sc, s * 15, 0, z); B(6, 3, 6, 0xd8c8a6, 0, 1.5, 0, h); const r = makeRoof(1, 1, 1, 0x5a5048); r.scale.set(8.5, 2.2, 8.5); r.position.y = 4.1; h.add(r); }
  }
  const willows = [];
  for (let z = 14; z > -50; z -= 7) for (const s of [-1, 1]) willows.push(makeWillow(sc, s * 7.5, z + (s > 0 ? 3 : 0), (z * 7 + s * 13) | 0));
  makeGate(sc, -62);
  for (let i = 0; i < 7; i++) { const m = mesh(new THREE.ConeGeometry(30 + i * 6, 22 + (i % 3) * 8, 6), M(0x6f8ba0), -90 + i * 30, 10, -170 - (i % 2) * 20, sc); m.castShadow = false; }
  const hemi = new THREE.HemisphereLight(0xdfefff, 0xb09060, 0.9); sc.add(hemi);
  const sun = dirLight(sc, 0xfff1d8, 2.2, [12, 22, 14], 18);
  // chef
  const chef = makeChar({ robe: 0xf6f6f2, apron: 0x1d2c4c, obi: 0x1d2c4c, hat: 'wabo' });
  sc.add(chef);
  // walkers
  const walkers = [];
  const R = rng(42);
  const types = ['eboshi', 'cap', 'lady', 'eboshi', 'cap', 'kid', 'eboshi', 'cap'];
  for (let i = 0; i < 8; i++) {
    const ty = types[i];
    const ch = makeChar({ robe: NPC_ROBES[i], robe2: ty === 'lady' ? 0xc85a6a : null, hat: ty, wide: ty !== 'cap', scale: ty === 'kid' ? 0.75 : 1 });
    sc.add(ch);
    const dir = R() < 0.5 ? 1 : -1;
    walkers.push({ ch, x: (R() < 0.5 ? -1 : 1) * (2.5 + R() * 3.5), z0: -30 + R() * 40, sp: (0.8 + R() * 0.6) * dir });
  }
  const cart = makeOxCart(sc);
  const attendant = makeChar({ robe: 0xe8e0d0, hat: 'cap' }); sc.add(attendant);
  return {
    scene: sc,
    update(t) {
      const lt = t - 20;
      for (const w of willows) w.userData.hangs.forEach((h, i) => { h.rotation.x = Math.sin(t * 1.2 + i) * 0.08; h.rotation.z = Math.cos(t * 0.9 + i * 1.7) * 0.08; });
      for (const w of walkers) {
        const z = w.z0 + w.sp * lt; w.ch.position.set(w.x, 0, z); w.ch.rotation.y = w.sp > 0 ? 0 : Math.PI;
        pose(w.ch, { walk: t * 5 + w.z0 });
      }
      const cz = -26 + lt * 1.1; cart.position.set(-4.2, 0, cz);
      cart.userData.wheels.forEach(wh => wh.rotation.x = cz / 0.9);
      cart.userData.legs.forEach((l, i) => l.rotation.x = Math.sin(t * 4 + i * Math.PI) * 0.35);
      attendant.position.set(-2.9, 0, cz + 3.3); pose(attendant, { walk: t * 5 });
      // chef wakes up
      const up = ss(23.0, 25.4, t);
      chef.position.set(0, lerp(0.22, 0, up), lerp(-0.6, 0, up));
      chef.rotation.x = lerp(-Math.PI / 2, 0, up);
      const surprise = ss(25.4, 26.2, t);
      pose(chef, {
        aL: -0.3 * surprise, aR: -0.3 * surprise, aLz: -0.08 - 0.5 * surprise, aRz: 0.08 + 0.5 * surprise,
        hy: surprise * Math.sin((t - 25.4) * 1.6) * 0.7, hx: -0.1 * surprise,
        eyes: t < 22.6 ? 0.15 : 1 + 0.4 * surprise, brow: -0.2 * surprise, browY: 0.02 * surprise, mo: 1 + 2.5 * win(t, 27.2, 31.6, 0.3), mw: 0.8,
      });
      camKeys(t, [[20, [0, 7.5, -0.2], [0, 0, -1.0], 40], [22.6, [0, 4.5, -0.3], [0, 0, -0.9], 40], [24.2, [0, 1.5, 4.8], [0, 1.4, -10], 45], [27, [0.4, 1.35, 3.2], [0, 1.6, -20], 45], [28.4, [0.55, 1.45, 2.1], [0, 1.3, 0], 35], [32, [0.45, 1.42, 1.7], [0, 1.32, 0], 32]]);
    },
  };
}

// =====================================================================
// SCENE: Banquet
// =====================================================================
function makeZen(p, x, z, opts = {}) {
  const g = G(p, x, 0, z);
  B(1.05, 0.32, 0.7, 0x1a1210, 0, 0.16, 0, g);
  B(0.95, 0.02, 0.6, 0x8b1e1e, 0, 0.33, 0, g);
  const rice = C(0.11, 0.13, opts.rice ?? 0.55, 0xfbfaf2, 0, 0.34 + (opts.rice ?? 0.55) / 2, -0.12, g, 12);
  rice.material = M(0xfbfaf2, { flat: false, r: 0.9 });
  const cols = [0xe0806a, 0x6a9a4a, 0x9a6a3a, 0xd8c86a, 0xb04a3a, 0x7a5a8a];
  for (let i = 0; i < 6; i++) { const xx = -0.38 + (i % 3) * 0.12 + (i > 2 ? 0.56 : 0); const zz = -0.15 + (i % 2) * 0.1; C(0.06, 0.045, 0.035, 0xf0ece0, xx, 0.355, zz, g, 10); C(0.04, 0.04, 0.03, cols[i], xx, 0.38, zz, g, 8); }
  const yo = [0xffffff, 0xe8e0a0, 0x3a2212, 0xe0e8ea];
  const dishes = [];
  for (let i = 0; i < 4; i++) { const d = G(g, -0.24 + i * 0.16, 0.345, 0.2); C(0.05, 0.035, 0.03, 0xf4f0e6, 0, 0, 0, d, 10); C(0.04, 0.04, 0.01, yo[i], 0, 0.016, 0, d, 10); dishes.push(d); }
  g.userData.dishes = dishes;
  return g;
}
function buildBanquet() {
  const sc = new THREE.Scene();
  sc.background = new THREE.Color(0x2a1d14);
  sc.fog = new THREE.Fog(0x2a1d14, 12, 28);
  const fl = new THREE.Mesh(new THREE.BoxGeometry(18, 0.2, 14), new THREE.MeshStandardMaterial({ map: TX.planks, roughness: 0.6 }));
  TX.planks.repeat.set(4, 4); fl.position.y = -0.1; fl.receiveShadow = true; sc.add(fl);
  B(18, 5, 0.2, 0xefe6d2, 0, 2.5, -4.2, sc);
  for (const x of [-7, -3.5, 0, 3.5, 7]) C(0.16, 0.16, 5, 0x6b4a2e, x, 2.5, -4.0, sc, 8);
  B(18, 0.3, 0.3, 0x6b4a2e, 0, 4.6, -4.0, sc);
  const by = new THREE.Mesh(new THREE.PlaneGeometry(6, 2.2), new THREE.MeshStandardMaterial({ map: TX.byobu, roughness: 0.5, metalness: 0.3 }));
  by.position.set(0, 1.15, -3.9); sc.add(by);
  // side screen where chef hides
  const sideBy = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.9, 2.2), [M(0x3a2416), M(0x3a2416), M(0x3a2416), M(0x3a2416), new THREE.MeshStandardMaterial({ map: TX.byobu }), new THREE.MeshStandardMaterial({ map: TX.byobu })]);
  sideBy.position.set(5.0, 0.95, 0.55); sideBy.castShadow = true; sc.add(sideBy);
  // blind top
  const bl = new THREE.Mesh(new THREE.PlaneGeometry(18, 1.0), new THREE.MeshStandardMaterial({ map: TX.blind, transparent: true, side: THREE.DoubleSide }));
  bl.position.set(0, 4.3, 3); sc.add(bl);
  const nobles = [];
  const cfg = [[-3, 0x3a4f7a], [0, 0x6a2a4a], [3, 0x2f5a4a]];
  const zens = [];
  for (const [x, col] of cfg) {
    B(1.7, 0.08, 1.3, 0xc8b878, x, 0.04, -1.4, sc); B(1.75, 0.07, 1.35, 0x2a5a3a, x, 0.02, -1.4, sc);
    const n = makeChar({ robe: col, robe2: col, hat: 'eboshi', wide: true, seated: true, mustache: x === 0 });
    n.position.set(x, 0, -1.55); sc.add(n); nobles.push(n);
    zens.push(makeZen(sc, x, -0.55, { rice: x === 0 ? 0.62 : 0.5 }));
  }
  // lamps
  for (const x of [-5.5, 5.5]) { C(0.03, 0.05, 1.2, 0x2a1a10, x, 0.6, -2.5, sc, 6); const l = S(0.14, 0xfff0c0, x, 1.25, -2.5, sc, 8); l.material = M(0xffe0a0, { e: 0xffb040, ei: 3 }); const pl = new THREE.PointLight(0xffb060, 5, 8, 1.5); pl.position.set(x, 1.4, -2.3); sc.add(pl); }
  const hemi = new THREE.HemisphereLight(0xffe8cc, 0x3a2818, 0.9); sc.add(hemi);
  dirLight(sc, 0xfff0d8, 1.6, [2, 8, 7], 8);
  const chef = makeChar({ robe: 0xf6f6f2, apron: 0x1d2c4c, obi: 0x1d2c4c, hat: 'wabo' });
  chef.position.set(5.6, 0, -0.9); chef.rotation.y = -1.2; sc.add(chef);
  B(0.2, 5, 14, 0xefe6d2, 8.6, 2.5, 0, sc);
  // dipping item held by center noble
  const morsel = B(0.06, 0.03, 0.04, 0xe8907a, 0, 0, 0, sc);
  return {
    scene: sc,
    update(t) {
      // nobles idle; center noble dips
      nobles.forEach((n, i) => {
        const ph = t * 0.8 + i * 2;
        if (i !== 1) pose(n, { aR: -0.6 + Math.sin(ph) * 0.3, aL: -0.2, hy: Math.sin(ph * 0.5) * 0.2, eyes: 0.8 });
      });
      const n = nobles[1];
      // cycle: reach dish (z), dip in 醤, bring to mouth — loop each 4s
      const c = ((t - 33) % 4.2) / 4.2;
      const reach = ss(0, 0.25, c) * (1 - ss(0.45, 0.6, c));
      const mouth = ss(0.45, 0.65, c) * (1 - ss(0.85, 1, c));
      const aR = -0.9 * reach - 2.3 * mouth;
      pose(n, { aR, aRz: 0.08 + 0.35 * mouth, aL: -0.3, hx: 0.3 * reach - 0.1 * mouth, mo: 1 + 2 * mouth * (Math.sin(t * 14) * 0.5 + 0.5), eyes: mouth > 0.5 ? 0.3 : 0.85 });
      n.updateMatrixWorld(true);
      const hp = new THREE.Vector3(); n.userData.armR.userData.hand.getWorldPosition(hp);
      morsel.position.copy(hp); morsel.position.y -= 0.02;
      morsel.material = M(c > 0.32 && c < 0.85 ? 0x6a3a22 : 0xe8907a);
      // chef peek
      const peek = ss(37.5, 38.6, t);
      chef.position.set(lerp(5.9, 5.3, peek), 0, -0.95);
      const shock = ss(45.8, 46.2, t);
      pose(chef, { tilt: 0.25 * peek, hy: 0.1, eyes: 1 + shock * 0.8, brow: -0.25 * shock, browY: 0.03 * shock, mo: 1 + 3 * shock, mw: 1 + 0.5 * shock, aL: -1.2 * peek, aLz: -0.3 });
      camKeys(t, [[32, [-4.2, 2.3, 5.2], [-0.8, 0.8, -1], 40], [37, [1.2, 2.1, 4.6], [0.5, 0.8, -1], 40], [40.5, [0.7, 1.25, 1.05], [0, 0.5, -0.6], 38], [44.8, [0.35, 1.2, 0.9], [0, 0.55, -0.7], 34], [45.6, [2.6, 1.5, 0.2], [5.2, 1.38, -0.95], 38], [46.2, [3.7, 1.45, -0.35], [5.2, 1.38, -0.95], 30], [50, [3.85, 1.44, -0.42], [5.2, 1.38, -0.95], 28]]);
    },
  };
}

// =====================================================================
// SCENE: Market (day / night / day + queue)
// =====================================================================
function makeStall(p, x, z, ry, goods, seed) {
  const g = G(p, x, 0, z); g.rotation.y = ry;
  for (const [px, pz] of [[-1, -0.6], [1, -0.6], [-1, 0.6], [1, 0.6]]) C(0.05, 0.05, 2.0, 0x6a4a2e, px, 1.0, pz, g, 6);
  const r = B(2.5, 0.08, 1.7, 0xa08a58, 0, 2.05, 0, g); r.rotation.x = 0.22;
  B(2.0, 0.6, 0.7, 0x7a5a3a, 0, 0.3, 0.3, g);
  const R = rng(seed);
  for (let i = 0; i < 6; i++) {
    const c = goods[i % goods.length];
    if (R() < 0.5) S(0.1 + R() * 0.05, c, -0.75 + i * 0.3, 0.7, 0.3 + (R() - 0.5) * 0.3, g, 8);
    else C(0.1, 0.12, 0.18, c, -0.75 + i * 0.3, 0.7, 0.3 + (R() - 0.5) * 0.3, g, 8);
  }
  return g;
}
function buildMarket() {
  const sc = new THREE.Scene();
  const daySky = skyTex('#80b4e0', '#cfe2ea', '#f0e2c0');
  const nightSky = skyTex('#060c22', '#18203e', '#3a3050');
  sc.background = daySky;
  sc.fog = new THREE.Fog(0xe8dcc0, 25, 80);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ map: TX.dirt, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; sc.add(ground);
  const goods = [[0xd04a3a, 0xe8a040, 0x6a9a3a], [0x9aa0a8, 0x6a7078, 0xd0d4d8], [0xe8e0c8, 0x9a7a5a], [0x7a4a8a, 0x3a6a2a, 0xe0c050]];
  let s = 1;
  for (let x = -9; x <= 9; x += 3.2) { if (Math.abs(x) < 2) continue; makeStall(sc, x, -4, 0, goods[s % 4], s++); }
  for (const sd of [-1, 1]) for (let z = -1; z <= 6; z += 3.4) makeStall(sc, sd * 9, z, -sd * Math.PI / 2, goods[s % 4], s++);
  for (let x = -24; x <= 24; x += 7) { const h = G(sc, x, 0, -12 - (Math.abs(x) % 3)); B(5.5, 2.6, 4, 0xd6c6a2, 0, 1.3, 0, h); const r = makeRoof(1, 1, 1, 0x8a7448); r.scale.set(7.5, 2.4, 6); r.position.y = 3.7; h.add(r); }
  for (let i = 0; i < 6; i++) { const tr = G(sc, -20 + i * 8, 0, -18); C(0.2, 0.3, 3, 0x5a4030, 0, 1.5, 0, tr, 6); S(1.8, 0x5f8a4a, 0, 4, 0, tr, 7); }
  // --- chef stall
  const st = G(sc, 0, 0, 0);
  for (const [px, pz] of [[-1.3, -0.95], [1.3, -0.95], [-1.3, 0.95], [1.3, 0.95]]) C(0.06, 0.06, 2.3, 0x5a3a22, px, 1.15, pz, st, 6);
  const roof = B(3.0, 0.1, 2.4, 0x8a7448, 0, 2.38, 0, st); roof.rotation.x = 0.18;
  B(2.7, 0.08, 0.08, 0x5a3a22, 0, 2.15, 0.95, st);
  const noren = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 0.62), new THREE.MeshStandardMaterial({ map: TX.noren, side: THREE.DoubleSide, roughness: 0.9 }));
  noren.position.set(0, 1.82, 0.97); st.add(noren);
  B(2.4, 0.75, 0.7, 0x8a6a46, 0, 0.375, 0.55, st);
  B(2.5, 0.05, 0.78, 0xb08a5c, 0, 0.775, 0.55, st);
  B(0.75, 0.6, 0.65, 0xa8988a, 0.85, 0.3, -0.45, st);
  C(0.12, 0.12, 0.05, 0x1a0e08, 0.85, 0.3, -0.12, st, 10).rotation.x = Math.PI / 2;
  const pot = lathePot(0x2e2a28, { m: 0.3 }); pot.scale.setScalar(0.8); pot.position.set(0.85, 0.6, -0.45); st.add(pot);
  const water = new THREE.Mesh(new THREE.CircleGeometry(0.25, 24), M(0xd8b858, { e: 0x5a4010, r: 0.15, flat: false, unique: true }));
  water.rotation.x = -Math.PI / 2; water.position.set(0.85, 0.6 + 0.2, -0.45); st.add(water);
  const fire = new THREE.PointLight(0xff7a30, 0, 3, 2); fire.position.set(0.85, 0.3, 0.0); st.add(fire);
  // payments shelf (stack)
  const payItems = [];
  const rice = G(sc); C(0.14, 0.18, 0.28, 0xefe6cc, 0, 0.14, 0, rice, 10); C(0.05, 0.1, 0.08, 0xd8ccaa, 0, 0.31, 0, rice, 8);
  const cloth = G(sc); const cl = C(0.08, 0.08, 0.45, 0x2b4c7e, 0, 0.08, 0, cloth, 12); cl.rotation.z = Math.PI / 2;
  const daikon = G(sc); const dk = mesh(new THREE.ConeGeometry(0.07, 0.5, 8), M(0xf6f3ea), 0, 0, 0, daikon); dk.rotation.z = Math.PI / 2; dk.position.y = 0.07;
  for (let i = 0; i < 3; i++) { const lf = mesh(new THREE.ConeGeometry(0.04, 0.3, 5), M(0x5a9a3a), -0.35, 0.07, (i - 1) * 0.04, daikon); lf.rotation.z = Math.PI / 2 + (i - 1) * 0.3; }
  payItems.push(rice, cloth, daikon);
  // lanterns
  const lanterns = [];
  for (const x of [-1.1, 1.1]) {
    C(0.005, 0.005, 0.25, 0x111111, x, 2.0, 1.02, st, 4);
    const l = S(0.16, 0xf8e8c8, x, 1.75, 1.02, st, 10); l.scale.y = 1.3; l.material = M(0xf8e8c8, { e: 0xff9a40, ei: 0, unique: true });
    const pl = new THREE.PointLight(0xff9a40, 0, 7, 1.5); pl.position.set(x, 1.6, 1.3); st.add(pl);
    lanterns.push({ l, pl });
  }
  const moon = S(2.2, 0xfff8e0, -25, 26, -70, sc, 16); moon.material = new THREE.MeshBasicMaterial({ color: 0xfff6d8 }); moon.castShadow = false;
  const hemi = new THREE.HemisphereLight(0xdfefff, 0xb09060, 0.9); sc.add(hemi);
  const sun = dirLight(sc, 0xfff1d8, 2.1, [10, 18, 12], 14);
  // chef, kombu
  const chef = makeChar({ robe: 0xf6f6f2, apron: 0x1d2c4c, obi: 0x1d2c4c, hat: 'wabo' });
  sc.add(chef);
  const kP = G(chef.userData.armR.userData.hand);
  const kombu = B(0.16, 0.4, 0.02, 0x2a381c, 0, -0.18, 0.02, kP); B(0.02, 0.4, 0.16, 0x2a381c, 0, 0, 0, kombu);
  const bowl = makeBowl({ out: 0x6a4428, in: 0x3a2214, broth: 0xe0bc60, brothE: 0x6a4a10 }); sc.add(bowl);
  const steam = makeSteam(26, { pos: new THREE.Vector3(0.85, 0.85, -0.45), spread: 0.25, height: 1.2, speed: 0.22, size: 0.35, alpha: 0.28 });
  sc.add(steam.obj);
  const gold = makeSteam(30, { pos: new THREE.Vector3(0.85, 0.82, -0.45), spread: 0.3, height: 1.3, speed: 0.18, size: 0.06, alpha: 1, add: true, color: 0xffc860, seed: 33 });
  sc.add(gold.obj);
  const bowlSteam = makeSteam(14, { pos: new THREE.Vector3(), spread: 0.08, height: 0.5, speed: 0.3, size: 0.14, alpha: 0.3, seed: 5 });
  sc.add(bowlSteam.obj);
  // customers
  const custs = [0, 1, 2].map(i => { const c = makeChar({ robe: NPC_ROBES[i + 3], hat: ['cap', 'lady', 'cap'][i], robe2: i === 1 ? 0xb0604a : null }); sc.add(c); return c; });
  const boy = makeChar({ robe: 0xa88a5a, hat: 'kid', cheek: true, scale: 0.8 }); sc.add(boy);
  const tears = makeSteam(16, { pos: new THREE.Vector3(), spread: 0.01, height: -0.25, speed: 0.9, size: 0.07, alpha: 1, color: 0xc8ecff, seed: 8, add: true });
  const tears2 = makeSteam(16, { pos: new THREE.Vector3(), spread: 0.01, height: -0.25, speed: 0.9, size: 0.07, alpha: 1, color: 0xc8ecff, seed: 9, add: true });
  sc.add(tears.obj); sc.add(tears2.obj);
  // queue
  const queue = [];
  for (let i = 0; i < 12; i++) { const q = makeChar({ robe: NPC_ROBES[i % 10], hat: ['cap', 'eboshi', 'lady', 'kid', 'cap'][i % 5], robe2: i % 5 === 2 ? 0xc06a7a : null, scale: i % 5 === 3 ? 0.75 : 1, wide: i % 5 !== 0 }); sc.add(q); queue.push(q); }
  const tmp = new THREE.Vector3();

  function customer(ch, item, t, t0, idx) {
    // walk in from +x (t0..t0+1.8), pay (..+4.2), walk out to -x (..+6)
    const lt = t - t0;
    if (lt < 0 || lt > 6.2) { ch.visible = false; return; }
    ch.visible = true;
    const inP = ss(0, 1.8, lt), outP = ss(4.4, 6.2, lt);
    const x = lerp(7.6, 0.75, inP) + lerp(0, -8.4, outP);
    ch.position.set(x, 0, 1.4);
    const walking = (lt < 1.8) || lt > 4.4;
    ch.rotation.y = lt < 1.8 ? -Math.PI / 2 : lt > 4.4 ? -Math.PI / 2 : Math.PI;
    const give = ss(2.0, 2.6, lt) * (1 - ss(3.2, 3.6, lt));
    pose(ch, { walk: walking ? t * 6 : null, aR: -1.3 * give, aL: -1.3 * give, hx: 0.15 });
    // item
    const handOff = ss(2.6, 3.3, lt);
    ch.updateMatrixWorld(true);
    ch.userData.armR.userData.hand.getWorldPosition(tmp);
    const hold = new THREE.Vector3(tmp.x - 0.15, tmp.y - 0.05, tmp.z);
    const dest = new THREE.Vector3(-0.85 + idx * 0.35, 0.8, 0.45);
    if (lt < 2.6) { item.position.copy(hold); }
    else { item.position.lerpVectors(hold, dest, handOff); item.position.y += Math.sin(handOff * Math.PI) * 0.25; }
  }

  return {
    scene: sc,
    update(t) {
      const night = t >= 80 && t < 100;
      const day2 = t >= 100;
      sc.background = night ? nightSky : daySky;
      sc.fog.color.setHex(night ? 0x141a30 : 0xe8dcc0);
      hemi.intensity = night ? 0.25 : 0.9; hemi.color.setHex(night ? 0x6070b0 : 0xdfefff);
      sun.intensity = night ? 0.25 : 2.1; sun.color.setHex(night ? 0x8090ff : 0xfff1d8);
      sun.position.set(night ? -10 : 10, 18, 12);
      moon.visible = night;
      lanterns.forEach(o => { o.l.material.emissiveIntensity = night ? 2.5 : 0; o.pl.intensity = night ? 6 : 0; });
      fire.intensity = night ? 4 : 1.2;
      noren.rotation.x = Math.sin(t * 1.3) * 0.05;
      water.material.emissiveIntensity = night ? 1.5 + ss(81, 84, t) * 3 : 0.6;

      // ---- chef
      let chefP = { aR: -0.2, aL: -0.2 };
      if (t < 80) {
        chef.position.set(-0.3, 0, -0.2); chef.rotation.y = 0;
        const think = ss(67, 68.5, t);
        chefP = { aR: lerp(-0.25, -2.0, think), aRz: lerp(0.08, -0.65, think), aL: lerp(-0.6, -1.0, think), aLz: -0.08, hx: -0.15 * think, hz: 0.15 * think, eyes: 1, brow: 0.15 * think };
        if (t < 67) { const rcv = Math.sin(t * 1.6) * 0.15; chefP = { aR: -0.9 + rcv, aL: -0.9 - rcv, hx: 0.1, mo: 1 + Math.max(0, Math.sin(t * 5)) * 1.5 }; }
      } else if (t < 100) {
        const turn = ss(86, 87.2, t);
        chef.position.set(lerp(0.3, -0.1, turn), 0, lerp(-0.45, -0.25, turn));
        chef.rotation.y = lerp(Math.PI / 2, 0, turn);
        const lift = ss(81.5, 84.5, t);
        const aR = lerp(-1.25, -2.45, lift);
        chefP = turn < 0.5 ? { aR, aRz: 0.1, aL: -0.3, hx: 0.35 } : { aR: -1.1, aL: -1.1, hx: 0.25, eyes: t > 93 ? 0.3 : 1, mo: t > 93 ? 1.5 : 1, mw: 1.6 };
        kP.rotation.x = -aR;
      } else {
        chef.position.set(-0.2, 0, -0.2); chef.rotation.y = 0;
        chefP = { aR: -1.0 + Math.sin(t * 6) * 0.3, aL: -0.9 - Math.sin(t * 6) * 0.3, hx: 0.15, eyes: 0.9 };
      }
      pose(chef, chefP);
      kombu.visible = t >= 80 && t < 86.5;

      // ---- payments
      customer(custs[0], payItems[0], t, 51.5, 0);
      customer(custs[1], payItems[1], t, 57.5, 1);
      customer(custs[2], payItems[2], t, 63.5, 2);
      payItems.forEach((it, i) => { it.visible = t >= 51.5 + i * 6 && t < 80; });

      // ---- bowl & boy
      bowl.visible = t >= 86.6 && t < 100;
      const boyIn = ss(84, 87, t);
      boy.visible = t >= 84 && t < 100;
      boy.position.set(lerp(-5, -0.05, boyIn), 0, 1.3); boy.rotation.y = boyIn < 1 ? Math.PI / 2 : Math.PI;
      const drink = ss(89, 90.5, t) * (1 - ss(95.5, 96.5, t));
      const happy = ss(92.6, 93.2, t);
      pose(boy, { walk: boyIn < 1 ? t * 7 : null, aR: -1.5 * drink, aL: -1.5 * drink, aRz: -0.3 * drink, aLz: 0.3 * drink, hx: -0.25 * drink, eyes: happy > 0.5 ? 0.22 : 1, mo: 1 + happy * 2.5, mw: 1 + happy * 0.6, brow: 0.2 * happy });
      boy.updateMatrixWorld(true);
      const counterPos = new THREE.Vector3(0.0, 0.8, 0.62);
      const mouthPos = new THREE.Vector3(); boy.userData.headG.getWorldPosition(mouthPos); mouthPos.y -= 0.17; mouthPos.z -= 0.17;
      const fromChef = new THREE.Vector3(0.0, 1.05, 0.0);
      const place = ss(86.6, 88, t);
      bowl.position.lerpVectors(fromChef, counterPos, place);
      if (drink > 0) bowl.position.lerpVectors(counterPos, mouthPos, drink);
      bowl.rotation.x = -0.5 * ss(90, 91, t) * (1 - ss(94.5, 95.5, t));
      bowlSteam.obj.position.copy(bowl.position); bowlSteam.obj.position.y += 0.08;
      bowlSteam.update(t, bowl.visible ? 1 : 0);
      const hp = new THREE.Vector3(); boy.userData.headG.getWorldPosition(hp);
      tears.obj.position.set(hp.x - 0.065, hp.y + 0.0, hp.z - 0.15);
      tears2.obj.position.set(hp.x + 0.065, hp.y + 0.0, hp.z - 0.15);
      const cry = ss(93.2, 94, t) * (1 - ss(99, 100, t));
      tears.update(t, cry); tears2.update(t + 0.37, cry);

      steam.update(t, night ? 1 : 0.6);
      gold.update(t, night ? ss(81, 83, t) * (1 - ss(88, 90, t)) : 0);

      // ---- queue
      queue.forEach((q, i) => {
        if (!day2) { q.visible = false; return; }
        q.visible = true;
        const arrive = 100.3 + i * 0.55;
        const p = ss(arrive, arrive + 2.2, t);
        const tx = 1.3 + i * 0.85;
        q.position.set(lerp(tx + 9, tx, p), 0, 1.5 + Math.sin(i * 2.3) * 0.12);
        q.rotation.y = -Math.PI / 2;
        pose(q, { walk: p < 1 ? t * 6 + i : null, hy: p >= 1 ? Math.sin(t * 1.5 + i) * 0.3 : 0, aL: -0.1, aR: -0.1 });
      });

      // ---- camera
      camKeys(t, [
        [50, [9, 5.5, 11], [0, 1, 0], 40], [55.5, [4.6, 2.6, 7], [0, 1.1, 0], 40], [60, [-2.6, 1.7, 4.6], [0.1, 1.0, 0.3], 40], [66.6, [-2.1, 1.6, 3.9], [0.1, 1.0, 0.3], 40],
        [67.6, [0.9, 1.22, 2.5], [0.35, 1.2, -0.2], 38], [79.9, [0.8, 1.22, 2.25], [0.35, 1.2, -0.2], 36],
        [80, [2.1, 1.35, 1.0], [0.75, 1.0, -0.5], 40], [85.5, [1.85, 1.3, 0.85], [0.75, 1.0, -0.5], 38],
        [86.2, [2.4, 1.9, 3.6], [-0.6, 0.9, 0.6], 40], [88.4, [1.8, 1.6, 3.2], [-0.2, 0.9, 0.9], 40],
        [89.2, [0.75, 1.1, -0.15], [-0.05, 0.98, 1.3], 40], [99.9, [0.6, 1.08, 0.05], [-0.05, 0.98, 1.3], 34],
        [100, [3.0, 1.9, 5.5], [1, 1.1, 0.5], 40], [109.9, [11, 6.5, 15], [3.5, 0.8, 0.5], 40],
      ]);
    },
  };
}

// =====================================================================
// SCENE: Palace (confrontation)
// =====================================================================
function buildPalace() {
  const sc = new THREE.Scene();
  sc.background = new THREE.Color(0x1c130d);
  sc.fog = new THREE.Fog(0x1c130d, 16, 40);
  const fl = new THREE.Mesh(new THREE.BoxGeometry(30, 0.3, 26), new THREE.MeshStandardMaterial({ map: TX.planks, roughness: 0.35, metalness: 0.05 }));
  fl.position.y = -0.15; fl.receiveShadow = true; sc.add(fl);
  const red = 0xc0392b;
  B(24, 7, 0.3, 0xf2ece0, 0, 3.5, -8.6, sc);
  for (let x = -10.5; x <= 10.5; x += 3) C(0.25, 0.25, 7, red, x, 3.5, -7.9, sc, 10);
  for (const s of [-1, 1]) for (let z = -5; z <= 5; z += 3.3) C(0.25, 0.25, 7, red, s * 8, 3.5, z, sc, 10);
  B(24, 0.5, 0.5, red, 0, 6.6, -7.9, sc);
  for (const s of [-1, 1]) B(0.5, 0.5, 16, red, s * 8, 6.6, -1, sc);
  // dais
  B(4.4, 0.8, 3.2, 0x1a1410, 0, 0.4, -6.3, sc);
  B(2.2, 0.4, 0.7, 0x2a2018, 0, 0.2, -4.4, sc);
  for (const [x, z] of [[-1.9, -7.7], [1.9, -7.7], [-1.9, -4.9], [1.9, -4.9]]) C(0.07, 0.07, 3.0, 0x111111, x, 2.3, z, sc, 8);
  const canopy = mesh(new THREE.ConeGeometry(2.8, 1.2, 8), M(0x141414), 0, 4.2, -6.3, sc);
  const phoenix = S(0.22, 0xe0b040, 0, 4.95, -6.3, sc, 8); phoenix.material = M(0xe0b040, { m: 0.8, r: 0.3 });
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; S(0.09, 0xe0b040, Math.cos(a) * 2.6, 3.6, -6.3 + Math.sin(a) * 2.6, sc, 6).material = phoenix.material; }
  for (const s of [-1, 1]) { const cur = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 2.6), M(0xf4f0e8, { side: THREE.DoubleSide, op: 0.92 })); cur.position.set(s * 1.92, 2.1, -6.3); cur.rotation.y = Math.PI / 2; sc.add(cur); }
  const blind = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 2.3), new THREE.MeshStandardMaterial({ map: TX.blind, transparent: true, side: THREE.DoubleSide }));
  blind.position.set(0, 1.95, -4.85); sc.add(blind);
  const emperor = makeChar({ robe: 0xb5863a, robe2: 0xb5863a, hat: 'kanmuri', wide: true, seated: true });
  emperor.position.set(0, 0.8, -6.2); sc.add(emperor);
  // side nobles
  const side = [];
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
    const n = makeChar({ robe: NPC_ROBES[(i * 3 + (s > 0 ? 1 : 0)) % 10], robe2: NPC_ROBES[(i * 3 + 2) % 10], hat: i === 2 ? 'lady' : 'eboshi', wide: true, seated: true });
    n.position.set(s * 5.6, 0, -4 + i * 2.2); n.rotation.y = -s * Math.PI / 2; sc.add(n); side.push(n);
    B(1.4, 0.07, 1.4, 0xc8b878, s * 5.6, 0.035, -4 + i * 2.2, sc);
  }
  // lights
  const hemi = new THREE.HemisphereLight(0xffeedd, 0x3a2818, 0.8); sc.add(hemi);
  dirLight(sc, 0xfff0d8, 1.7, [4, 12, 10], 12);
  for (const x of [-4, 4]) { const pl = new THREE.PointLight(0xffb060, 5, 10, 1.5); pl.position.set(x, 2.5, -3); sc.add(pl); C(0.04, 0.06, 1.6, 0x2a1a10, x, 0.8, -3.5, sc, 6); S(0.16, 0xffe0a0, x, 1.7, -3.5, sc, 8).material = M(0xffe0a0, { e: 0xffb040, ei: 3 }); }
  const spot = new THREE.SpotLight(0xffe0a0, 0, 12, 0.35, 0.6, 1); spot.position.set(0.6, 6, -2.5); spot.target.position.set(0.6, 0.3, -4.0); sc.add(spot); sc.add(spot.target);
  // rivals
  const rival = makeChar({ robe: 0x4b2c5e, robe2: 0x3a2048, hat: 'eboshi', mustache: true, wide: true, scale: 1.12, browTilt: 0.3 });
  sc.add(rival);
  const chef = makeChar({ robe: 0xf6f6f2, apron: 0x1d2c4c, obi: 0x1d2c4c, hat: 'wabo' });
  sc.add(chef);
  const puffs = makeSteam(18, { pos: new THREE.Vector3(), spread: 0.2, height: 0.9, speed: 0.6, size: 0.25, alpha: 0.6, seed: 77 });
  sc.add(puffs.obj);
  // tower of trays
  const tower = []; const R = rng(123);
  const foodC = [0xd84a3a, 0xf0a040, 0x5a9a3a, 0xf4e8c0, 0xe87060, 0x8a5a3a, 0xe0c040];
  for (let i = 0; i < 12; i++) {
    const g = G(sc); B(1.0 - i * 0.03, 0.06, 0.7 - i * 0.02, 0x1a1210, 0, 0, 0, g); B(0.9 - i * 0.03, 0.01, 0.6 - i * 0.02, 0x8b1e1e, 0, 0.035, 0, g);
    for (let k = 0; k < 4; k++) { const c = foodC[(R() * foodC.length) | 0]; const sh = R(); const xx = (k - 1.5) * 0.2, zz = (R() - 0.5) * 0.3; if (sh < 0.4) S(0.07, c, xx, 0.09, zz, g, 8); else if (sh < 0.7) B(0.14, 0.06, 0.08, c, xx, 0.07, zz, g); else C(0.06, 0.07, 0.1, c, xx, 0.09, zz, g, 8); }
    for (const s of [-1, 1]) C(0.025, 0.025, 0.22, 0x1a1210, s * 0.38, -0.14, 0, g, 6);
    tower.push(g);
  }
  const sideDishes = [];
  for (let i = 0; i < 26; i++) {
    const a = R() * Math.PI * 2, r = 0.9 + R() * 1.3;
    const g = G(sc, -1.6 + Math.cos(a) * r, 0, -2.6 + Math.sin(a) * r * 0.6);
    C(0.16, 0.12, 0.06, 0xf0ece0, 0, 0.03, 0, g, 12); S(0.09, foodC[i % foodC.length], 0, 0.09, 0, g, 8);
    sideDishes.push(g);
  }
  const sparkle = makeSteam(30, { pos: new THREE.Vector3(-1.6, 0.2, -2.6), spread: 1.4, height: 4.5, speed: 0.12, size: 0.08, alpha: 1, add: true, color: 0xffe080, seed: 55 });
  sc.add(sparkle.obj);
  // the soup
  const stand = B(0.5, 0.35, 0.5, 0x1a1210, 0.6, 0.175, -4.0, sc);
  const bowl = makeBowl({ out: 0x111111, in: 0x8b1e1e, broth: 0xf0d890, brothE: 0x7a5a20, r: 0.13 });
  sc.add(bowl);
  // garnish inside bowl
  const garn = G(bowl, 0, 0.13 * 0.64, 0);
  B(0.07, 0.04, 0.05, 0xfaf6ee, 0, 0.01, 0, garn); B(0.05, 0.006, 0.012, 0xe8c030, 0.03, 0.035, 0.01, garn);
  for (let i = 0; i < 3; i++) { const l = B(0.06, 0.004, 0.012, 0x4a9a3a, -0.035, 0.034 + i * 0.002, -0.02 + i * 0.015, garn); l.rotation.y = i * 0.6; }
  const lid = G(sc);
  const lidM = new THREE.Mesh(new THREE.SphereGeometry(0.13, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2), M(0x111111, { flat: false, r: 0.25 })); lidM.scale.y = 0.55; lid.add(lidM);
  C(0.04, 0.05, 0.03, 0x111111, 0, 0.075, 0, lid, 12);
  const lidGold = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.006, 4, 24), M(0xd8b040, { m: 0.8, r: 0.3 })); lidGold.rotation.x = Math.PI / 2; lidGold.position.y = 0.04; lid.add(lidGold);
  const tray = B(0.5, 0.03, 0.35, 0x1a1210, 0, 0, 0, sc);
  const bowlSteam = makeSteam(22, { pos: new THREE.Vector3(), spread: 0.1, height: 0.9, speed: 0.25, size: 0.12, alpha: 0.25, seed: 15 });
  sc.add(bowlSteam.obj);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.9, 5, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0xffd890, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  sc.add(beam);
  const tmp = new THREE.Vector3();

  return {
    scene: sc,
    update(t) {
      // --- rival
      const angry = win(t, 110, 118.6, 0.8);
      const toDais = ss(121.5, 123, t);
      const bow = ss(158.6, 160.2, t);
      rival.position.set(-1.6 + (angry > 0.1 ? Math.sin(t * 60) * 0.015 * angry : 0), 0, lerp(0, -0.2, toDais));
      rival.rotation.y = lerp(Math.PI / 2, Math.PI, toDais) + bow * (-Math.PI * 0.5) * 0 ;
      if (t > 158) rival.rotation.y = lerp(Math.PI, Math.PI / 2 + 0.2, ss(158, 158.8, t));
      rival.userData.headM.emissive.setHex(0xaa1100); rival.userData.headM.emissiveIntensity = angry * (0.6 + Math.sin(t * 8) * 0.2);
      const shock = ss(146.5, 147.5, t) * (1 - ss(156, 158, t));
      pose(rival, {
        aR: -1.45 * angry + (-0.3 * shock), aRz: 0.08, aL: -0.4 * angry, aLz: -0.4 * angry,
        brow: 0.35 * angry - 0.3 * shock - 0.2 * bow, eyes: 1 + 0.5 * shock, mo: 1 + angry * 2.5 * (0.6 + Math.abs(Math.sin(t * 9)) * 0.4) + 2 * shock, mw: 1 + angry * 0.6,
        lean: bow * 0.9, hx: bow * 0.3,
      });
      rival.updateMatrixWorld(true);
      rival.userData.headG.getWorldPosition(tmp);
      puffs.obj.position.set(tmp.x, tmp.y + 0.3, tmp.z);
      puffs.update(t, angry * 1.4);
      // --- chef
      const walk = ss(140.2, 144, t);
      const kneel = ss(144, 145, t);
      const cx = lerp(1.6, 0.6, walk), cz = lerp(0, -3.4, walk);
      chef.position.set(cx, 0, cz);
      chef.rotation.y = t < 121.5 ? -Math.PI / 2 : lerp(-Math.PI / 2, Math.PI, ss(121.5, 123, t));
      if (t > 158) chef.rotation.y = lerp(Math.PI, Math.PI * 1.5 - 0.2, ss(158.4, 159.2, t));
      const holdTray = t > 133.5 && t < 145.6;
      const cbow = ss(160.5, 161.5, t);
      pose(chef, {
        walk: walk > 0 && walk < 1 ? t * 5 : null, aR: holdTray ? -1.2 : -0.15, aL: holdTray ? -1.2 : -0.15, aRz: holdTray ? -0.25 : 0.08, aLz: holdTray ? 0.25 : -0.08,
        dy: -0.38 * kneel * (1 - ss(157, 158.4, t)), lean: 0.25 * kneel * (1 - ss(157, 158.4, t)) + cbow * 0.5, hx: 0.1, eyes: t > 146 && t < 158 ? 0.6 : 1,
      });
      chef.updateMatrixWorld(true);
      // tray + bowl
      tray.visible = holdTray;
      const hl = new THREE.Vector3(), hr = new THREE.Vector3();
      chef.userData.armL.userData.hand.getWorldPosition(hl); chef.userData.armR.userData.hand.getWorldPosition(hr);
      const mid = hl.clone().add(hr).multiplyScalar(0.5);
      tray.position.set(mid.x, mid.y + 0.02, mid.z); tray.rotation.y = chef.rotation.y;
      const standTop = new THREE.Vector3(0.6, 0.35, -4.0);
      const place = ss(145, 145.8, t);
      const bowlBase = new THREE.Vector3().lerpVectors(new THREE.Vector3(mid.x, mid.y + 0.035, mid.z), standTop, t > 145 ? place : 0);
      // to emperor
      const sip = ss(152.6, 153.6, t) * (1 - ss(157, 158, t));
      // emperor
      pose(emperor, { aR: -1.1 - 0.9 * sip * (t > 152 ? 1 : 0), aL: -1.1 - 0.9 * sip * (t > 152 ? 1 : 0), aRz: -0.35, aLz: 0.35, hx: -0.15 * sip, eyes: lerp(1, 0.2, ss(153.4, 154, t)), mo: 1 + ss(153.8, 154.2, t) * (Math.sin(t * 6) > 0 ? 1.4 : 0.6) * (t < 158.6 ? 1 : 0) });
      const toEmp = ss(151.6, 152.3, t);
      emperor.updateMatrixWorld(true);
      const eh = new THREE.Vector3(); emperor.userData.armR.userData.hand.getWorldPosition(eh);
      const el = new THREE.Vector3(); emperor.userData.armL.userData.hand.getWorldPosition(el);
      const emid = eh.clone().add(el).multiplyScalar(0.5);
      bowl.position.copy(t < 151.6 ? bowlBase : emid.clone().add(new THREE.Vector3(0, 0.0, 0.14)));
      bowl.visible = t > 133.5 && !(toEmp > 0 && toEmp < 1);
      bowl.rotation.set(0, 0, 0);
      if (t > 152) { bowl.rotation.x = -0.6 * sip; }
      // lid
      const open = ss(146.6, 147.6, t);
      lid.visible = bowl.visible && t < 151.6;
      lid.position.set(bowl.position.x - open * 0.24, bowl.position.y + 0.13 * 0.7 + open * 0.25, bowl.position.z + open * 0.05);
      lid.rotation.z = open * 1.0;
      bowlSteam.obj.position.set(bowl.position.x, bowl.position.y + 0.08, bowl.position.z);
      bowlSteam.update(t, t > 147 ? 1.2 : 0);
      beam.position.set(bowl.position.x, bowl.position.y + 2.5, bowl.position.z);
      beam.material.opacity = 0.1 * ss(147, 148.5, t) * (1 - ss(151, 151.6, t));
      spot.intensity = 30 * ss(146.8, 148, t) * (1 - ss(151.3, 151.6, t));
      bowl.userData.broth.material.emissiveIntensity = 1 + 3 * ss(147, 148, t);
      // blind rises
      const rise = ss(149.5, 151.2, t);
      const sY = lerp(1, 0.08, rise); blind.scale.y = sY; blind.position.y = 3.1 - 1.15 * sY;
      // tower
      tower.forEach((g, i) => {
        const td = 123.2 + i * 0.75;
        const p = clamp((t - td) / 0.5);
        g.visible = t >= td - 0.01;
        g.position.set(-1.6, 0.3 + i * 0.3 + (1 - backOut(p)) * 3 * (p < 1 ? 1 : 0), -2.6);
        g.rotation.y = i * 0.25;
      });
      sideDishes.forEach((g, i) => { const p = backOut(clamp((t - 126 - i * 0.25) / 0.4)); g.visible = t > 126 + i * 0.25; g.scale.setScalar(Math.max(0.001, p)); });
      sparkle.update(t, t > 126 ? 1 : 0);
      // side nobles react
      side.forEach((n, i) => { const wow = win(t, 129.5, 134, 0.4) + win(t, 147.5, 152, 0.5); pose(n, { lean: -0.12 * wow, eyes: 1 + 0.4 * wow, mo: 1 + 2 * wow, hy: Math.sin(t + i) * 0.15, aR: -0.4 - 0.4 * wow, aL: -0.3 }); });

      camKeys(t, [
        [110, [-0.2, 1.75, 1.9], [-1.6, 1.4, 0], 38], [117.9, [-0.5, 1.6, 1.4], [-1.6, 1.45, 0], 32],
        [118, [0, 3.5, 10], [0, 1.2, -3], 42], [122.9, [0, 3.0, 8.5], [0, 1.2, -3], 42],
        [123, [-0.1, 1.5, 0.7], [-1.6, 1.3, -2.6], 42], [127.8, [-0.4, 2.0, 0.3], [-1.6, 1.9, -2.6], 42],
        [128, [0.5, 0.3, -1.0], [-1.6, 2.6, -2.6], 55], [133.9, [0.7, 0.4, -0.7], [-1.6, 3.4, -2.6], 52],
        [134, [3.3, 1.6, 1.8], [1.6, 1.25, 0], 38], [140, [3.0, 1.6, 1.0], [1.4, 1.2, -0.6], 38],
        [143.5, [2.6, 1.4, -1.6], [0.7, 0.8, -3.6], 40], [146, [1.6, 1.15, -3.0], [0.6, 0.5, -4.0], 40],
        [147, [1.2, 1.3, -4.75], [0.55, 0.62, -3.7], 44], [151.4, [0.85, 0.85, -4.55], [0.6, 0.45, -3.85], 34],
        [151.5, [0.0, 1.75, -3.4], [0, 1.65, -6.2], 38], [158.3, [0.0, 1.7, -4.0], [0, 1.7, -6.2], 32],
        [158.4, [4.6, 2.2, 2.0], [-0.4, 0.9, -2.5], 42], [164, [5.4, 2.6, 3.2], [-0.4, 0.9, -2.5], 42],
      ]);
    },
  };
}

// =====================================================================
// 2D overlay (telops, title cards)
// =====================================================================
const SUBS = [
  [0.6, 4.6, 'loc', '東京・とある割烹', '午前五時'],
  [4.4, 8.3, 'sub', '凄腕の和食料理人・健（けん）。\nこの道三十年。'],
  [8.5, 11.8, 'sub', '今朝も、一番出汁を引く——'],
  [21, 26.5, 'loc', '平安京・朱雀大路', '西暦1000年ごろ'],
  [27.2, 31.6, 'sub', '……ここ、どこだ？', '健'],
  [32.6, 37, 'loc', '貴族の宴', '大饗料理（だいきょうりょうり）'],
  [37, 41, 'sub', '料理には、ほとんど味がついていない。'],
  [41.1, 45.6, 'sub', '塩・酢・醤（ひしお）・酒。小皿の「四種器」で\n自分で味をつけて食べるのが、平安の流儀。'],
  [45.9, 49.7, 'sub', '……え、味、ないの！？', '健'],
  [50.6, 55, 'loc', '平安京・東市（ひがしのいち）', '健、店を開く'],
  [55.2, 60.8, 'sub', 'この時代、お金はほとんど使われていない。'],
  [61, 66.6, 'sub', '代金は——米一合。布。大根。'],
  [67.5, 73, 'sub', '米一合で、何を出す？\n原価は？ 手間は？'],
  [73.1, 79.4, 'sub', '“価値”をどう伝えるか。\n現代の飲食経営の腕が試される。'],
  [80.8, 85.8, 'sub', '献上品の昆布で引いた、一番出汁。'],
  [86, 91, 'sub', '“旨味”を引き出す料理は、\nまだこの国になかった。'],
  [86.5, 91.5, 'loc', '市の少年', '小鷹（こたか）'],
  [93.2, 98.6, 'sub', '……おいしい……！', '小鷹'],
  [100.8, 105.2, 'sub', '噂は、またたく間に京じゅうへ。'],
  [105.3, 109.6, 'sub', '市の片隅に、長い行列ができた。'],
  [110.6, 116.5, 'loc', '大膳職 料理長', '藤原膳麻呂（ふじわらのかしわでまろ）'],
  [112.6, 117.8, 'sub', '格式を乱す市井の料理人め……！\n帝の御前で、白黒つけてくれよう！', '膳麻呂'],
  [123.5, 128.4, 'sub', '膳麻呂の料理——山海の珍味、百品。'],
  [129.8, 133.6, 'sub', 'おお……！', '貴族たち'],
  [134.6, 139.6, 'sub', '対する、健は——'],
  [140.6, 145.8, 'sub', '差し出したのは、一椀の吸い物だけ。'],
  [153.9, 158.3, 'sub', '……これは、心の味じゃ。', '帝'],
  [159.4, 163.4, 'sub', '……参りました。', '膳麻呂'],
  [165.4, 168.4, 'sub', '……夢、か？', '健'],
  [169.4, 172.2, 'sub', '手元に、千年前の料理書。'],
  [172.3, 175, 'sub', '書き残したのは、あの少年だった。'],
];

function textStroke(text, x, y, fill = '#fff', stroke = 'rgba(0,0,0,0.85)', lw = 7) {
  ctx.lineJoin = 'round'; ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.strokeText(text, x, y);
  ctx.fillStyle = fill; ctx.fillText(text, x, y);
}
function drawSub(text, speaker, a, t0, t) {
  ctx.save(); ctx.globalAlpha = a;
  const lines = text.split('\n');
  const fs = 36, lh = 52;
  const baseY = H - 46 - (lines.length - 1) * lh;
  const g = ctx.createLinearGradient(0, H - 190, 0, H);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.55)');
  ctx.fillStyle = g; ctx.fillRect(0, H - 190, W, 190);
  ctx.font = `700 ${fs}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  lines.forEach((l, i) => textStroke(l, W / 2, baseY + i * lh));
  if (speaker) {
    ctx.font = `700 24px ${FONT}`;
    const tw = ctx.measureText(speaker).width + 34;
    const y = baseY - fs - 22;
    ctx.fillStyle = 'rgba(180,40,30,0.92)'; ctx.fillRect(W / 2 - tw / 2, y - 26, tw, 36);
    ctx.fillStyle = '#fff'; ctx.fillText(speaker, W / 2, y + 1);
  }
  ctx.restore();
}
function drawLoc(l1, l2, a, lt) {
  ctx.save(); ctx.globalAlpha = a;
  const x = 64 + (1 - ss(0, 0.5, lt)) * -30, y = 70;
  ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.font = `900 40px ${FONT}`;
  const w1 = Math.max(ctx.measureText(l1).width, 0) + 60;
  ctx.font = `700 22px ${FONT}`; const w2 = ctx.measureText(l2).width + 60;
  ctx.fillRect(x - 20, y - 26, Math.max(w1, w2) + 10, 108);
  ctx.fillStyle = '#c8382c'; ctx.fillRect(x - 20, y - 26, 8, 108);
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.font = `900 40px ${FONT}`; textStroke(l1, x + 8, y + 10, '#fff', 'rgba(0,0,0,0.6)', 5);
  ctx.font = `700 22px ${FONT}`; textStroke(l2, x + 10, y + 58, '#f0d890', 'rgba(0,0,0,0.6)', 4);
  ctx.restore();
}
let washiCanvas;
function washiBG(alpha = 1) {
  ctx.save(); ctx.globalAlpha = alpha; ctx.drawImage(washiCanvas, 0, 0, W, H); ctx.restore();
}
function drawTitle(t) {
  const lt = t - 14;
  washiBG(1);
  ctx.save();
  // sun
  const r = 230 * backOut(ss(0.2, 1.4, lt));
  ctx.fillStyle = '#c8382c'; ctx.beginPath(); ctx.arc(W / 2, H / 2 - 10, Math.max(0, r), 0, Math.PI * 2); ctx.fill();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.globalAlpha = ss(0.6, 1.3, lt);
  ctx.font = `700 30px ${FONT}`; ctx.fillStyle = '#2a1a10';
  ctx.fillText('もしも、凄腕の和食料理人が', W / 2, 110 - (1 - ss(0.6, 1.3, lt)) * 20);
  ctx.globalAlpha = ss(1.1, 1.8, lt);
  ctx.fillText('平安時代でお店を開いたら——', W / 2, 156 - (1 - ss(1.1, 1.8, lt)) * 20);
  const k = ss(2.0, 2.5, lt);
  ctx.globalAlpha = k;
  const sc = lerp(1.6, 1, backOut(k));
  ctx.translate(W / 2, H / 2 + 20); ctx.scale(sc, sc);
  ctx.font = `900 140px ${FONT}`;
  ctx.lineWidth = 14; ctx.strokeStyle = '#f4ead4'; ctx.strokeText('平安割烹', 0, 0);
  ctx.fillStyle = '#16100a'; ctx.fillText('平安割烹', 0, 0);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = ss(2.8, 3.4, lt);
  ctx.font = `900 44px ${FONT}`; ctx.lineWidth = 10; ctx.strokeStyle = '#f4ead4';
  ctx.strokeText('〜 千年前の一番出汁 〜', W / 2, H / 2 + 175); ctx.fillStyle = '#8a1e14'; ctx.fillText('〜 千年前の一番出汁 〜', W / 2, H / 2 + 175);
  ctx.restore();
}
function drawVS(t) {
  const lt = t - 118;
  const a = win(t, 118, 122.9, 0.3);
  ctx.save();
  ctx.fillStyle = `rgba(0,0,0,${0.55 * a})`; ctx.fillRect(0, 0, W, H);
  ctx.globalAlpha = a; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = `700 38px ${FONT}`; textStroke('帝の御前にて——', W / 2, H / 2 - 120, '#f0d890', 'rgba(0,0,0,0.8)', 6);
  const k = clamp((lt - 1.0) / 0.35);
  if (k > 0) {
    const s = lerp(2.4, 1, backOut(k));
    ctx.translate(W / 2 + (lt < 1.6 ? Math.sin(lt * 90) * 8 * (1 - clamp((lt - 1.35) / 0.25)) : 0), H / 2 + 30); ctx.scale(s, s);
    ctx.font = `900 150px ${FONT}`; ctx.globalAlpha = a * k;
    ctx.lineWidth = 18; ctx.strokeStyle = '#8a1208'; ctx.strokeText('料理対決', 0, 0);
    ctx.fillStyle = '#fff'; ctx.fillText('料理対決', 0, 0);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }
  const k2 = ss(2.0, 2.3, lt);
  if (k2 > 0) {
    ctx.globalAlpha = a * k2;
    ctx.translate(W / 2 + 330, H / 2 + 120); ctx.rotate(-0.15); ctx.scale(lerp(1.8, 1, k2), lerp(1.8, 1, k2));
    ctx.fillStyle = '#c8281c'; ctx.fillRect(-55, -55, 110, 110);
    ctx.fillStyle = '#fff'; ctx.font = `900 46px ${FONT}`; ctx.fillText('勝', 0, -22); ctx.fillText('負', 0, 26);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }
  ctx.restore();
}
function drawPanel(t) {
  const a = win(t, 67.8, 79.8, 0.5);
  if (a <= 0) return;
  ctx.save(); ctx.globalAlpha = a;
  const x = 760, y = 90, w = 450, h = 380;
  ctx.shadowColor = 'rgba(0,0,0,0.4)'; ctx.shadowBlur = 20;
  ctx.drawImage(washiCanvas, 0, 0, 400, 300, x, y, w, h);
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#3a2414'; ctx.lineWidth = 4; ctx.strokeRect(x + 8, y + 8, w - 16, h - 16);
  ctx.fillStyle = '#2a1a10'; ctx.font = `900 34px ${FONT}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText('米一合で、何を出す？', x + 36, y + 56);
  const rows = [['原価', 0.28, '#7a7a7a', 68.8], ['手間', 0.5, '#a07a40', 70.0], ['価値', 0.95, '#c8382c', 74.0]];
  rows.forEach(([lab, v, col, st], i) => {
    const yy = y + 130 + i * 72;
    ctx.font = `700 28px ${FONT}`; ctx.fillStyle = '#2a1a10'; ctx.fillText(lab, x + 36, yy);
    ctx.fillStyle = 'rgba(60,40,20,0.15)'; ctx.fillRect(x + 120, yy - 16, 290, 32);
    const p = ss(st, st + 1.4, t);
    ctx.fillStyle = col; ctx.fillRect(x + 120, yy - 16, 290 * v * p, 32);
  });
  const k = ss(75.5, 76.3, t);
  ctx.globalAlpha = a * k;
  ctx.font = `900 30px ${FONT}`; ctx.fillStyle = '#8a1e14'; ctx.textAlign = 'center';
  ctx.fillText('原価は抑えて、価値で勝つ。', x + w / 2, y + h - 48);
  ctx.restore();
}
function drawExclaim(t) {
  const a = win(t, 46.0, 49.8, 0.15);
  if (a <= 0) return;
  ctx.save(); ctx.globalAlpha = a;
  const s = backOut(ss(46.0, 46.35, t));
  ctx.translate(W * 0.73 + Math.sin(t * 50) * 3, H * 0.28); ctx.scale(s, s); ctx.rotate(0.15);
  ctx.font = `900 130px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineWidth = 14; ctx.strokeStyle = '#fff'; ctx.strokeText('！？', 0, 0);
  ctx.fillStyle = '#c8281c'; ctx.fillText('！？', 0, 0);
  ctx.restore();
  // comedic focus lines
  ctx.save(); ctx.globalAlpha = a * 0.5; ctx.strokeStyle = '#000';
  const R = rng(((t * 12) | 0) + 1);
  for (let i = 0; i < 60; i++) { const ang = R() * Math.PI * 2; const r0 = 330 + R() * 80; ctx.lineWidth = 1 + R() * 3; ctx.beginPath(); ctx.moveTo(W / 2 + Math.cos(ang) * r0, H / 2 + Math.sin(ang) * r0); ctx.lineTo(W / 2 + Math.cos(ang) * 900, H / 2 + Math.sin(ang) * 900); ctx.stroke(); }
  ctx.restore();
}
function drawEnd(t) {
  const lt = t - 175;
  washiBG(1);
  ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const l = [['豪華さではなく、', 0.2], ['素材の力を引き出すこと。', 0.9], ['それが、千年変わらない料理の本質。', 1.7]];
  l.forEach(([s, st], i) => { const k = ss(st, st + 0.6, lt); ctx.globalAlpha = k; ctx.font = `${i === 2 ? 900 : 700} ${i === 2 ? 40 : 38}px ${FONT}`; ctx.fillStyle = i === 2 ? '#8a1e14' : '#1e140c'; ctx.fillText(s, W / 2, 200 + i * 72 - (1 - k) * 12); });
  const k = ss(2.8, 3.4, lt);
  ctx.globalAlpha = k;
  ctx.font = `900 56px ${FONT}`; ctx.fillStyle = '#16100a'; ctx.fillText('平安割烹', W / 2 - 40, 520);
  ctx.font = `700 24px ${FONT}`; ctx.fillStyle = '#5a3a20'; ctx.fillText('〜千年前の一番出汁〜', W / 2 - 40, 572);
  ctx.translate(W / 2 + 150, 530); ctx.rotate(-0.08); ctx.fillStyle = '#c8281c'; ctx.fillRect(-36, -36, 72, 72);
  ctx.fillStyle = '#f4ead4'; ctx.font = `900 44px ${FONT}`; ctx.fillText('完', 0, 2);
  ctx.restore();
}

// =====================================================================
// timeline
// =====================================================================
let SC = {};
const SHOTS = [
  ['kitchen', 0, 14], ['title', 14, 20], ['street', 20, 32], ['banquet', 32, 50], ['market', 50, 110], ['palace', 110, 164], ['kitchen2', 164, 175], ['end', 175, 180.1],
];
const FADES = [[14, 2, '255,255,255'], [20, 0.8, '0,0,0'], [32, 0.5, '0,0,0'], [50, 0.6, '0,0,0'], [80, 0.6, '0,0,0'], [100, 0.5, '255,255,255'], [110, 0.6, '0,0,0'], [164, 1.6, '255,255,255'], [175, 0.7, '0,0,0'], [180.5, 1.2, '0,0,0']];

function frame(t) {
  const shot = SHOTS.find(s => t >= s[1] && t < s[2]) ?? SHOTS[SHOTS.length - 1];
  const name = shot[0];
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (name === 'title') drawTitle(t);
  else if (name === 'end') drawEnd(t);
  else {
    let s;
    if (name === 'kitchen2') { s = SC.kitchen; s.update(t - 14); } // ending time base 150..161
    else { s = SC[name]; s.update(t); }
    renderer.render(s.scene, camera);
    ctx.drawImage(renderer.domElement, 0, 0);
    // vignette
    const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, H * 0.95);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.42)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  }
  // overlays
  drawExclaim(t);
  drawPanel(t);
  if (t >= 118 && t < 123) drawVS(t);
  for (const [a, b, ty, s1, s2] of SUBS) {
    if (t < a || t > b) continue;
    const al = win(t, a, b, 0.25);
    if (ty === 'loc') drawLoc(s1, s2, al, t - a); else drawSub(s1, s2, al, a, t);
  }
  // fades
  for (const [ft, d, col] of FADES) {
    const al = 1 - Math.abs(t - ft) / d;
    if (al > 0) { ctx.fillStyle = `rgba(${col},${clamp(al)})`; ctx.fillRect(0, 0, W, H); }
  }
  // letterbox
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, 0);
}

async function init() {
  const allText = SUBS.map(s => s[3] + (s[4] ?? '')).join('') + '割烹健出汁之引方昆布ハ水ニ浸シ置キ沸ク手前ニテ引キ上グ煮立テルベカラズ素材ノ力ヲ引キ出スベシ豪華ナルハ道ニ非ズ師・健ヨリ伝フ小鷹鷹料理書もしも、凄腕の和食料理人が平安時代でお店を開いたら——平安割烹〜千年前の一番出汁〜帝の御前にて——料理対決勝負米一合で、何を出す？原価手間価値原価は抑えて、価値で勝つ。！？豪華さではなく、素材の力を引き出すこと。それが、千年変わらない料理の本質。完';
  for (const wgt of [500, 700, 900]) await document.fonts.load(`${wgt} 40px "Noto Serif JP"`, allText);
  await document.fonts.ready;
  buildTextures();
  washiCanvas = TX.washi.image;
  SC.kitchen = buildKitchen();
  SC.street = buildStreet();
  SC.banquet = buildBanquet();
  SC.market = buildMarket();
  SC.palace = buildPalace();
  // warm-up compile
  for (const k of ['kitchen', 'street', 'banquet', 'market', 'palace']) { SC[k].update(k === 'kitchen' ? 1 : k === 'street' ? 25 : k === 'banquet' ? 40 : k === 'market' ? 60 : 130); renderer.compile(SC[k].scene, camera); }
  window.ready = true;
}
window.frame = (t, q = 0.9) => { frame(t); return out.toDataURL('image/jpeg', q); };
window.drawOnly = (t) => { frame(t); return true; };
init();
