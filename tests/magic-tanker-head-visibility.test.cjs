'use strict';

// Guarda de visibilidade da cabeça: toda primitiva desenhada precisa aparecer em
// pelo menos um ponto da sua superfície e a face precisa ser simétrica. Isto evita
// detalhes "fantasmas" (100% enterrados em outros volumes) que gastam draw calls
// e dão a impressão de um refinamento que ninguém consegue ver.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '..', 'magic-tanker-3d.js'), 'utf8');
const headStart = source.indexOf('  function drawHead(yaw, time, lift = 0, eyePose = null) {');
const headEnd = source.indexOf('\n  function drawSword(', headStart);
const profileStart = source.indexOf('  const CRANIUM_PROFILE');
const profileEnd = source.indexOf('  function buildCraniumMeshData');
const colorsStart = source.indexOf('  const COLORS = Object.freeze({');
const colorsEnd = source.indexOf('  const VERTEX_SHADER');
assert.ok(headStart > 0 && headEnd > headStart && profileStart > 0 && colorsStart > 0, 'Estrutura do renderer mudou: ajuste a extração da cabeça.');

const prims = [];
const harness = new Function('prims', `'use strict';
  ${source.slice(colorsStart, colorsEnd)}
  ${source.slice(profileStart, profileEnd)}
  const clamp01 = v => Math.max(0, Math.min(1, v));
  const slotColor = (slot, fallback) => fallback;
  const quatRoll = angle => [0, 0, Math.sin(angle * 0.5), Math.cos(angle * 0.5)];
  const sampleEyePose = () => ({ blink: 0, gazeX: 0, gazeY: 0 });
  function drawNeckEllipsoid(p, d, c, yaw, o = {}) { prims.push({ t: 'E', neck: true, p, d, c, o }); }
  function drawHeadEllipsoid(p, d, c, yaw, o = {}) { prims.push({ t: 'E', p, d, c, o }); }
  function drawCranium(p, d, c) { prims.push({ t: 'C', p, d, c }); }
  function drawNeckSegment(f, t, r0, r1, c) { prims.push({ t: 'S', neck: true, f, to: t, r0, r1, c }); }
  function drawHeadSegment(f, t, r0, r1, c) { prims.push({ t: 'S', f, to: t, r0, r1, c }); }
  function drawMandible(c) { prims.push({ t: 'M', c }); }
  ${source.slice(headStart, headEnd)}
  return { drawHead, sampleCraniumProfile };`)(prims);
harness.drawHead(0, 0, 0, null);

const inEllipsoid = (q, x, y, z, k) => {
  let dx = x - q.p[0], dy = y - q.p[1], dz = z - q.p[2];
  const rotation = q.o && q.o.rotation;
  if (rotation) {
    const angle = 2 * Math.atan2(rotation[2], rotation[3]), c = Math.cos(-angle), s = Math.sin(-angle);
    const nx = dx * c - dy * s, ny = dx * s + dy * c; dx = nx; dy = ny;
  }
  return (dx / q.d[0]) ** 2 + (dy / q.d[1]) ** 2 + (dz / q.d[2]) ** 2 <= k * k;
};
const inSegment = (q, x, y, z, k) => {
  const ax = q.to[0] - q.f[0], ay = q.to[1] - q.f[1], az = q.to[2] - q.f[2];
  const length2 = ax * ax + ay * ay + az * az;
  if (length2 < 1e-12) return false;
  const t = ((x - q.f[0]) * ax + (y - q.f[1]) * ay + (z - q.f[2]) * az) / length2;
  if (t < 0 || t > 1) return false;
  const px = q.f[0] + ax * t - x, py = q.f[1] + ay * t - y, pz = q.f[2] + az * t - z;
  const radius = (q.r0 + (q.r1 - q.r0) * t) * k;
  return px * px + py * py + pz * pz <= radius * radius;
};
const inCranium = (q, x, y, z, k) => {
  const yn = (y - q.p[1]) / q.d[1];
  if (Math.abs(yn) > 0.98 * k) return false;
  const profile = harness.sampleCraniumProfile(yn);
  const dx = x - q.p[0], dz = z - (q.p[2] + profile.cz * q.d[2]);
  return (dx / (profile.rx * q.d[0])) ** 2 + (dz / (profile.rz * q.d[2])) ** 2 <= k * k;
};
const contains = (q, x, y, z, k = 1) => q.t === 'E' ? inEllipsoid(q, x, y, z, k) : q.t === 'S' ? inSegment(q, x, y, z, k) : q.t === 'C' ? inCranium(q, x, y, z, k) : false;

const solids = prims.filter(q => !q.neck && q.t !== 'M');
assert.ok(solids.length > 150, 'A cabeça deveria conter ao menos 150 primitivas sólidas.');

function surfacePoints(q, count = 100) {
  const golden = Math.PI * (3 - Math.sqrt(5)), points = [];
  for (let i = 0; i < count; i++) {
    const y = 1 - (i / (count - 1)) * 2, ring = Math.sqrt(1 - y * y), theta = golden * i;
    const dx = Math.cos(theta) * ring, dz = Math.sin(theta) * ring;
    if (q.t === 'E') {
      let lx = dx * q.d[0], ly = y * q.d[1], lz = dz * q.d[2];
      const rotation = q.o && q.o.rotation;
      if (rotation) {
        const angle = 2 * Math.atan2(rotation[2], rotation[3]), c = Math.cos(angle), s = Math.sin(angle);
        const nx = lx * c - ly * s, ny = lx * s + ly * c; lx = nx; ly = ny;
      }
      points.push([q.p[0] + lx, q.p[1] + ly, q.p[2] + lz]);
    } else {
      const t = (i % 11) / 10, r = q.r0 + (q.r1 - q.r0) * t;
      points.push([q.f[0] + (q.to[0] - q.f[0]) * t + dx * r, q.f[1] + (q.to[1] - q.f[1]) * t + y * r, q.f[2] + (q.to[2] - q.f[2]) * t + dz * r]);
    }
  }
  return points;
}

const describe = q => q.t === 'E'
  ? `elipsoide em (${q.p.map(v => v.toFixed(3)).join(', ')}) raios (${q.d.map(v => v.toFixed(3)).join(', ')})`
  : `segmento (${q.f.map(v => v.toFixed(3)).join(', ')}) → (${q.to.map(v => v.toFixed(3)).join(', ')}) raio ${q.r0}`;

// 1) Nenhuma primitiva pode estar totalmente enterrada nas demais.
const buried = [];
for (const q of solids) {
  if (q.t === 'C') continue;
  const others = solids.filter(other => other !== q);
  if (surfacePoints(q).every(p => others.some(other => contains(other, p[0], p[1], p[2], 0.996)))) buried.push(describe(q));
}
assert.deepEqual(buried, [], `Primitivas da cabeça 100% enterradas (invisíveis em qualquer ângulo):\n${buried.join('\n')}`);

// 2) A face é simétrica: toda primitiva fora da linha média tem um par espelhado.
const near = (a, b, tolerance = 0.0016) => Math.abs(a - b) <= tolerance;
const unmatched = [];
for (const q of solids) {
  if (q.t === 'E') {
    if (near(q.p[0], 0, 0.0005)) continue;
    const mirror = solids.find(r => r !== q && r.t === 'E' && near(r.p[0], -q.p[0]) && near(r.p[1], q.p[1]) && near(r.p[2], q.p[2]) &&
      near(r.d[0], q.d[0], 0.0008) && near(r.d[1], q.d[1], 0.0008) && near(r.d[2], q.d[2], 0.0008));
    if (!mirror) unmatched.push(describe(q));
  } else if (q.t === 'S') {
    if (near(q.f[0], 0, 0.0005) && near(q.to[0], 0, 0.0005)) continue;
    const mirror = solids.find(r => r !== q && r.t === 'S' &&
      ((near(r.f[0], -q.f[0]) && near(r.f[1], q.f[1]) && near(r.f[2], q.f[2]) && near(r.to[0], -q.to[0]) && near(r.to[1], q.to[1]) && near(r.to[2], q.to[2])) ||
       (near(r.f[0], -q.to[0]) && near(r.f[1], q.to[1]) && near(r.f[2], q.to[2]) && near(r.to[0], -q.f[0]) && near(r.to[1], q.f[1]) && near(r.to[2], q.f[2]))));
    if (!mirror) unmatched.push(describe(q));
  }
}
assert.deepEqual(unmatched, [], `Primitivas da cabeça sem par espelhado:\n${unmatched.join('\n')}`);

console.log(`PASSOU: visibilidade e simetria da cabeça — ${solids.length} primitivas, nenhuma 100% enterrada, todas com par espelhado.`);
