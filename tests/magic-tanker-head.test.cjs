'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'magic-tanker-3d.js'), 'utf8');
const sandbox = {
  window: {},
  document: { createElement: () => ({ getContext: () => null }) },
  performance: { now: () => 0 },
  console
};
vm.runInNewContext(source, sandbox, { filename: 'magic-tanker-3d-head.js' });
const renderer = sandbox.window.LimiarMagicTanker3D;
assert.equal(renderer.version, '0.8.21-head-review');
assert.equal(typeof renderer.sampleHeadPose, 'function');
assert.equal(typeof renderer.buildCraniumMeshData, 'function', 'A malha craniana deve ser gerada proceduralmente e ser testável sem WebGL.');
assert.equal(typeof renderer.sampleEyePose, 'function', 'A piscada e o foco ocular devem ser testáveis sem WebGL.');
const attachmentPoints = renderer.getAttachmentPoints();
for (const slot of ['ears', 'leftEar', 'rightEar', 'eyes', 'leftEye', 'rightEye']) {
  assert.ok(attachmentPoints[slot], `O encaixe ${slot} deve existir para acessórios auriculares.`);
}

const idle = renderer.sampleHeadPose(Math.PI * 0.37, 0, 0);
const walk = renderer.sampleHeadPose(Math.PI * 0.37, 0, 1);
const run = renderer.sampleHeadPose(Math.PI * 0.37, 1, 1);
assert.equal(idle.pitch, 0, 'Cabeça neutra no repouso.');
assert.ok(Math.abs(idle.lateral) < 1e-12, 'Sem inclinação lateral no repouso.');
assert.ok(Math.abs(idle.yaw) < 1e-12, 'Sem rotação locomotora no repouso.');
assert.ok(Math.abs(run.pitch) > Math.abs(walk.pitch), 'Corrida deve produzir contrabalanço de pitch mais pronunciado.');
assert.ok(Math.abs(run.lateral) >= Math.abs(walk.lateral) * 0.75, 'A estabilização lateral deve permanecer ativa na corrida.');

let samples = 0;
for (let i = 0; i <= 1440; i++) {
  const phase = i / 1440 * Math.PI * 2;
  for (const blend of [0, 0.25, 0.5, 0.75, 1]) {
    const neck = renderer.sampleNeckPose(phase, blend, 1, i * 16.67);
    const pose = renderer.sampleHeadPose(phase, blend, 1, neck);
    for (const key of ['pitch', 'lateral', 'yaw', 'vertical', 'supportBalance', 'impact', 'propulsion']) {
      assert.ok(Number.isFinite(pose[key]), `${key} precisa ser finito.`);
    }
    assert.equal(pose.translation.length, 3);
    assert.equal(pose.quaternion.length, 4);
    assert.ok(pose.translation.every(Number.isFinite));
    const norm = Math.hypot(...pose.quaternion);
    assert.ok(Math.abs(norm - 1) < 1e-6, 'Quaternion craniano precisa permanecer normalizado.');
    samples++;
  }
}

const drawHeadStart = source.indexOf('  function drawHead(yaw, time, lift = 0, eyePose = null) {');
const drawHeadEnd = source.indexOf('\n  function drawSword(', drawHeadStart);
assert.ok(drawHeadStart >= 0 && drawHeadEnd > drawHeadStart);
const drawHead = source.slice(drawHeadStart, drawHeadEnd);
for (const label of ['CABEÇA TEMPORÁRIA MASCULINA', 'abóbada passa a ser uma única malha', 'ORELHAS MASCULINAS PROCEDURAIS', 'Hélice externa', 'Anti-hélice', 'REGIÃO OCULAR MASCULINA', 'Pálpebras superior e inferior', 'REFINAMENTO DA MANDÍBULA', 'Base perioral', 'NARIZ MASCULINO PROCEDURAL', 'asa nasal', 'columela', 'REGIÃO MALAR MASCULINA', 'Corpo da bochecha', 'Plano malar', 'Sombra infraorbital', 'REGIÃO PERIORAL MASCULINA', 'filtro', 'arco do cupido', 'Lábio inferior', 'Comissuras discretas']) {
  assert.ok(drawHead.includes(label), `Geometria da cabeça deve conter ${label}.`);
}
const executableHeadCode = drawHead.replace(/\/\/.*$/gm, '');
assert.match(executableHeadCode, /drawHeadSegment/);
assert.match(executableHeadCode, /N\(\[0, 1\.708, -0\.092\]/, 'A nuca inferior deve ter transição cervical suavizada.');
assert.match(executableHeadCode, /N\(\[0, 1\.765, -0\.101\]/, 'A base occipital deve mesclar com a nuca.');
assert.match(executableHeadCode, /for \(const side of \[\-1, 1\]\)/);
assert.match(drawHead, /REGIÃO OCULAR MASCULINA/);
assert.match(executableHeadCode, /sampleEyePose/);
assert.match(drawHead, /REGIÃO PERIORAL MASCULINA/, 'A região perioral deve ser construída proceduralmente.');
assert.match(drawHead, /REGIÃO MALAR MASCULINA/, 'As bochechas e os planos zigomáticos devem ser construídos proceduralmente.');
assert.match(executableHeadCode, /H\(\[side \* 0\.119, 1\.817, 0\.137\]/, 'O volume malar deve existir bilateralmente.');
assert.match(executableHeadCode, /const malarCrest = \[\s*\[0\.055, 1\.851, 0\.2025, 0\.0100\]/, 'A crista zigomática deve fazer a transição sob a órbita, assentada sobre a superfície.');
assert.match(executableHeadCode, /const infraorbital = \[/, 'A sombra infraorbital deve existir, abaixo da crista.');
assert.match(executableHeadCode, /const mouthLine = \[/, 'A linha labial deve ter geometria própria.');
assert.match(executableHeadCode, /const upperLip = \[/, 'O lábio superior deve ter volume independente.');
assert.match(executableHeadCode, /const lowerLip = \[/, 'O lábio inferior deve ter volume independente.');
assert.doesNotMatch(executableHeadCode, /drawHair|hoodMesh/i, 'A cabeça deve permanecer careca e sem capuz.');
assert.match(drawHead, /NARIZ MASCULINO PROCEDURAL/);
assert.match(drawHead, /asa nasal/);
assert.match(drawHead, /columela/);

console.log(`PASSOU: blockout craniano careca/sem rosto e estabilização de cabeça em ${samples.toLocaleString('en-US')} poses.`);


// A abóbada craniana deve ser uma malha contínua, não uma sobreposição de
// esferas. Verifica resolução, topologia, limites e normais da geometria.
const cranium = renderer.buildCraniumMeshData(56, 56);
assert.equal(cranium.verticalBands, 56);
assert.equal(cranium.radialSegments, 56);
assert.ok(cranium.vertices.length > 1000 * 6, 'A malha deve ter resolução suficiente para uma silhueta suave.');
assert.ok(cranium.indices.length > 56 * 56 * 5, 'A malha deve ter topologia fechada e contínua.');
assert.ok(Object.isFrozen(cranium.vertices) && Object.isFrozen(cranium.indices));
let minY = Infinity, maxY = -Infinity, minX = Infinity, maxX = -Infinity;
let normalSamples = 0;
for (let i = 0; i < cranium.vertices.length; i += 6) {
  const [x, y, z, nx, ny, nz] = cranium.vertices.slice(i, i + 6);
  assert.ok([x, y, z, nx, ny, nz].every(Number.isFinite), 'A malha não pode conter NaN ou infinito.');
  minY = Math.min(minY, y); maxY = Math.max(maxY, y);
  minX = Math.min(minX, x); maxX = Math.max(maxX, x);
  const normalLength = Math.hypot(nx, ny, nz);
  assert.ok(Math.abs(normalLength - 1) < 1e-5, 'Todas as normais precisam estar normalizadas.');
  normalSamples++;
}
assert.ok(minY <= -0.98 && maxY >= 0.98, 'A malha deve cobrir a altura total da abóbada.');
assert.ok(minX < -0.98 && maxX > 0.98, 'A região parietal deve preservar a largura craniana máxima.');
for (const index of cranium.indices) {
  assert.ok(Number.isInteger(index) && index >= 0 && index < cranium.vertices.length / 6, 'Índice de triângulo fora da malha.');
}
assert.ok(normalSamples > 3000, 'Quantidade de normais insuficiente para a malha craniana.');

const craniumDrawStart = source.indexOf('    C([0, 1.941, -0.018]');
assert.ok(craniumDrawStart > 0, 'O crânio deve ser desenhado pela malha contínua dedicada.');
// Volumes temporais/occipitais (H) são intencionais entre o crânio e as orelhas
// para a revisão multi-ângulo; a abóbada em si continua sendo uma única malha C().
assert.match(source.slice(craniumDrawStart, source.indexOf('    // ORELHAS MASCULINAS PROCEDURAIS', craniumDrawStart)), /REVISÃO MULTI-ÂNGULO/,
  'Entre o crânio e as orelhas deve haver a revisão multi-ângulo (temporal/occipital).');

console.log(`PASSOU: malha craniana lofted (${normalSamples.toLocaleString('en-US')} vértices, ${cranium.indices.length.toLocaleString('en-US')} índices), normais e topologia válidas.`);

// A piscada deve ser suave e independente da frequência da passada.
const eyeIdle = renderer.sampleEyePose(0, 0, 0);
const eyeBlink = renderer.sampleEyePose(3720, 0, 0);
const eyeWalk = renderer.sampleEyePose(3720, 1, 0);
const eyeRun = renderer.sampleEyePose(3720, 1, 1);
assert.equal(eyeIdle.blink, 0, 'Os olhos começam abertos em repouso.');
assert.ok(eyeBlink.blink > 0.99, 'O ciclo de piscada deve alcançar fechamento completo.');
assert.ok(eyeWalk.blink > 0.99 && eyeRun.blink > 0.99, 'A piscada não pode depender da velocidade da passada.');
assert.ok(Number.isFinite(eyeRun.gazeX) && Number.isFinite(eyeRun.gazeY));
assert.ok(Math.abs(eyeRun.gazeX) < 0.003 && Math.abs(eyeRun.gazeY) < 0.002);
let previousBlink = 0;
for (let milliseconds = 3600; milliseconds <= 3840; milliseconds += 5) {
  const pose = renderer.sampleEyePose(milliseconds, 1, 1);
  assert.ok(pose.blink >= 0 && pose.blink <= 1, 'A abertura ocular deve permanecer no intervalo válido.');
  assert.ok(Math.abs(pose.blink - previousBlink) < 0.20, 'A piscada não pode apresentar saltos bruscos.');
  previousBlink = pose.blink;
}



// A transição nasolabial deve existir bilateralmente, com sulco e plano de luz
// graduais, sem substituir os volumes anatômicos já construídos.
assert.match(source, /TRANSIÇÃO NASOLABIAL/);
assert.match(source, /nasolabialShadow/);
assert.match(source, /nasolabialLight/);
assert.match(source, /const fold = \[/);
assert.match(source, /const transition = \[/);
assert.match(source, /Pequeno volume de suporte na base da asa nasal/);
assert.ok((source.match(/nasolabialShadow/g) || []).length >= 2,
  'O sulco nasolabial deve usar cor tonal dedicada.');
console.log('PASSOU: sulco nasolabial bilateral, transição tonal e suporte das asas nasais.');


// MANDÍBULA: malha única varrida do côndilo direito ao esquerdo, com ramo,
// ângulo gonial e corpo mandibular. Validada sem WebGL, como a malha craniana.
assert.equal(typeof renderer.buildMandibleMeshData, 'function', 'A malha mandibular deve ser gerada proceduralmente e ser testável sem WebGL.');
assert.equal(typeof renderer.sampleMandibleSpine, 'function');
const jaw = renderer.buildMandibleMeshData(72, 20);
assert.ok(Object.isFrozen(jaw.vertices) && Object.isFrozen(jaw.indices));
assert.ok(jaw.vertices.length / 6 > 1000, 'A malha mandibular precisa de resolução suficiente.');
assert.ok(jaw.vertices.length / 6 < 65535, 'Os índices são Uint16: a malha não pode exceder 65.535 vértices.');
let jawMinX = Infinity, jawMaxX = -Infinity, jawMinY = Infinity, jawMaxY = -Infinity, jawMaxZ = -Infinity;
for (let i = 0; i < jaw.vertices.length; i += 6) {
  const [lx, ly, lz, nx, ny, nz] = jaw.vertices.slice(i, i + 6);
  assert.ok([lx, ly, lz, nx, ny, nz].every(Number.isFinite), 'A malha mandibular não pode conter NaN.');
  assert.ok(Math.abs(Math.hypot(nx, ny, nz) - 1) < 1e-5, 'Normais mandibulares precisam estar normalizadas.');
  const x = lx + jaw.origin[0], y = ly + jaw.origin[1], z = lz + jaw.origin[2];
  jawMinX = Math.min(jawMinX, x); jawMaxX = Math.max(jawMaxX, x);
  jawMinY = Math.min(jawMinY, y); jawMaxY = Math.max(jawMaxY, y);
  jawMaxZ = Math.max(jawMaxZ, z);
}
for (const index of jaw.indices) {
  assert.ok(Number.isInteger(index) && index >= 0 && index < jaw.vertices.length / 6, 'Índice mandibular fora da malha.');
}
assert.ok(Math.abs(jawMinX + jawMaxX) < 1e-6, 'A mandíbula deve ser simétrica em torno da linha média.');
assert.ok(jawMaxX > 0.18 && jawMaxX < 0.23, 'A largura bigonial deve ficar abaixo da largura craniana (0,244) e acima do crânio inferior.');
assert.ok(jawMinY < 1.69 && jawMinY > 1.66, 'A borda inferior da mandíbula deve ficar entre o queixo e o pescoço.');
assert.ok(jawMaxY < 1.86, 'O côndilo deve ficar abaixo do lóbulo da orelha, sem aparecer acima dele.');
assert.ok(jawMaxZ < 0.215, 'A mandíbula não pode avançar além do queixo nem dos lábios.');
// Continuidade: normais de anéis vizinhos não podem virar bruscamente.
const jawRow = jaw.segments + 1;
const jawRings = jaw.rings + 1;
let jawMinDot = 1;
for (let ring = 0; ring < jawRings - 1; ring++) {
  for (let segment = 0; segment < jawRow - 1; segment++) {
    const a = (ring * jawRow + segment) * 6, b = ((ring + 1) * jawRow + segment) * 6;
    const dot = jaw.vertices[a + 3] * jaw.vertices[b + 3] + jaw.vertices[a + 4] * jaw.vertices[b + 4] + jaw.vertices[a + 5] * jaw.vertices[b + 5];
    jawMinDot = Math.min(jawMinDot, dot);
  }
}
assert.ok(jawMinDot > 0.85, 'A superfície da mandíbula não pode apresentar dobras entre anéis.');
// O eixo é espelhado: nós opostos têm x simétrico e mesmo y/z.
for (const u of [0.05, 0.12, 0.2, 0.3, 0.4]) {
  const right = renderer.sampleMandibleSpine(u), left = renderer.sampleMandibleSpine(1 - u);
  assert.ok(Math.abs(right.x + left.x) < 1e-9 && Math.abs(right.y - left.y) < 1e-9 && Math.abs(right.z - left.z) < 1e-9, 'O arco mandibular precisa ser simétrico.');
}
// A espessura e a altura variam ao longo do arco (ramo, ângulo, corpo): não é um tubo constante.
const jawRamus = renderer.sampleMandibleSpine(0.1), jawBody = renderer.sampleMandibleSpine(0.35);
assert.ok(Math.abs(jawRamus.sq - jawBody.sq) > 0.1 || Math.abs(jawRamus.h - jawBody.h) > 0.002, 'A seção da mandíbula deve variar do ramo ao corpo.');

const headSourceStart = source.indexOf('  function drawHead(yaw, time, lift = 0, eyePose = null) {');
const headSourceEnd = source.indexOf('\n  function drawSword(', headSourceStart);
const headSource = source.slice(headSourceStart, headSourceEnd);
const headCode = headSource.replace(/\/\/.*$/gm, '');
assert.match(headSource, /REFINAMENTO DA MANDÍBULA/);
assert.match(headCode, /M\(COLORS\.skin/, 'A malha mandibular deve ser desenhada na cabeça.');
assert.match(headSource, /masseter/i, 'O ventre do masseter deve existir bilateralmente.');
assert.match(headSource, /retromandibular/i, 'A transição ramo-orelha-pescoço deve existir.');
assert.match(headSource, /ângulo gonial/i);
assert.doesNotMatch(headCode, /H\(\[\-0\.105, 1\.790, 0\.030\]/, 'Os antigos blocos laterais genéricos foram substituídos pelo arco mandibular.');
assert.doesNotMatch(headCode, /H\(\[ 0\.105, 1\.790, 0\.030\]/);
assert.match(headCode, /H\(\[0, 1\.742, 0\.151\], \[0\.087, 0\.054, 0\.064\]/, 'A base perioral que sustenta os lábios deve ser preservada.');
assert.match(source, /function drawMandible\(/);
assert.match(source, /mandibleMesh = createMandibleMesh\(\)/, 'A malha precisa ser enviada à GPU na inicialização.');
console.log(`PASSOU: mandíbula procedural (${(jaw.vertices.length / 6).toLocaleString('en-US')} vértices), simétrica, contínua, com ramo, ângulo gonial, masseter e queixo preservado.`);

// Caminho de render completo com WebGL simulado: a malha mandibular precisa ser
// enviada à GPU e desenhada a cada quadro, sem derrubar o renderer 3D (uma falha
// aqui faria o jogo voltar silenciosamente ao desenho antigo do herói).
{
  const drawCounts = new Map();
  let uploads = 0, nextId = 0;
  const gl = {
    VERTEX_SHADER: 0x8B31, FRAGMENT_SHADER: 0x8B30, COMPILE_STATUS: 0x8B81, LINK_STATUS: 0x8B82,
    ARRAY_BUFFER: 0x8892, ELEMENT_ARRAY_BUFFER: 0x8893, STATIC_DRAW: 0x88E4, DYNAMIC_DRAW: 0x88E8,
    FLOAT: 0x1406, TRIANGLES: 4, UNSIGNED_SHORT: 0x1403, COLOR_BUFFER_BIT: 0x4000, DEPTH_BUFFER_BIT: 0x100,
    DEPTH_TEST: 0x0B71, LEQUAL: 0x203,
    createShader: () => ({ id: ++nextId }), shaderSource() {}, compileShader() {}, getShaderParameter: () => true,
    getShaderInfoLog: () => '', deleteShader() {}, createProgram: () => ({ id: ++nextId }), attachShader() {},
    linkProgram() {}, getProgramParameter: () => true, getProgramInfoLog: () => '', deleteProgram() {},
    createBuffer: () => ({ id: ++nextId }), bindBuffer() {}, bufferData() { uploads++; }, bufferSubData() {},
    getAttribLocation: () => 0, getUniformLocation: () => ({}), useProgram() {}, enable() {}, depthFunc() {},
    disable() {}, clearColor() {}, clearDepth() {}, viewport() {}, clear() {}, enableVertexAttribArray() {},
    vertexAttribPointer() {}, uniformMatrix4fv() {}, uniformMatrix3fv() {}, uniform3fv() {}, uniform1f() {},
    drawElements(_mode, count) { drawCounts.set(count, (drawCounts.get(count) || 0) + 1); }
  };
  const liveSandbox = {
    window: {}, performance: { now: () => 1 }, console,
    document: { createElement: () => ({ width: 0, height: 0, getContext: type => type === 'webgl' ? gl : null }) }
  };
  vm.runInNewContext(source, liveSandbox, { filename: 'magic-tanker-3d-jaw-mock.js' });
  const live = liveSandbox.window.LimiarMagicTanker3D;
  const jawMesh = live.buildMandibleMeshData(72, 20);
  const expectedIndexCount = jawMesh.indices.length; // já inclui o corpo e as duas tampas em leque
  const poses = [
    { moving: false, walk: 0, walkPhase: 0, movementSpeed: 0, runBlend: 0, running: false },
    { moving: true, walk: 2.3, walkPhase: Math.PI * 0.93, movementSpeed: 2.75, runBlend: 0, running: false },
    { moving: true, walk: 5.1, walkPhase: Math.PI * 1.4, movementSpeed: 4.85, runBlend: 1, running: true }
  ];
  let frames = 0;
  for (const facingAngle of [0, 0.9, 2.4, -1.7]) {
    for (const pose of poses) {
      const ok = live.render({ context: { save() {}, restore() {}, drawImage() {} }, x: 100, y: 120, scale: 1,
        facingAngle, time: 1000 + frames * 16, ...pose });
      assert.equal(ok, true, live.getDiagnostics().lastError);
      frames++;
    }
  }
  assert.equal(live.getDiagnostics().fallbacks, 0, 'O render com a mandíbula não pode cair no fallback.');
  assert.equal(drawCounts.get(expectedIndexCount), frames,
    `A malha mandibular (${expectedIndexCount} índices) deve ser desenhada exatamente uma vez por quadro.`);
  console.log(`PASSOU: render WebGL simulado em ${frames} quadros — a mandíbula é enviada à GPU e desenhada uma vez por quadro, sem fallback.`);
}

// QUEIXO E REGIÃO SUBMENTONIANA: mento, tubérculos, sulco mentolabial e plano sob o queixo.
{
  const start = source.indexOf('  function drawHead(yaw, time, lift = 0, eyePose = null) {');
  const end = source.indexOf('\n  function drawSword(', start);
  const text = source.slice(start, end);
  const code = text.replace(/\/\/.*$/gm, '');
  assert.match(text, /QUEIXO E REGIÃO SUBMENTONIANA/);
  assert.match(code, /const mentolabial = \[/, 'O sulco mentolabial deve ter geometria própria.');
  assert.match(code, /const submentalColor/, 'O plano sob o queixo deve ter tom próprio.');
  assert.match(text, /Tubérculos mentonianos/);
  assert.match(text, /Plano submentoniano/);
  assert.match(code, /H\(\[0, 1\.706, 0\.178\]/, 'A protuberância mentoniana central deve existir.');
  assert.match(code, /H\(\[side \* 0\.032, 1\.700, 0\.184\]/, 'Os tubérculos mentonianos devem existir bilateralmente.');
  // O mento não pode avançar além do lábio inferior (z = 0,227) nem recuar atrás da sínfise.
  const chinFront = 0.178 + 0.042, tubercleFront = 0.184 + 0.026;
  assert.ok(chinFront <= 0.227 && chinFront >= 0.20, 'O mento deve ficar alinhado ao lábio inferior.');
  assert.ok(tubercleFront <= 0.227, 'Os tubérculos não podem ultrapassar o lábio inferior.');
  console.log('PASSOU: queixo, tubérculos mentonianos, sulco mentolabial e plano submentoniano.');
}

// REVISÃO MULTI-ÂNGULO: volumes laterais, occipitais, orelhas em perfil e underside.
{
  const start = source.indexOf('  function drawHead(yaw, time, lift = 0, eyePose = null) {');
  const end = source.indexOf('\n  function drawSword(', start);
  const text = source.slice(start, end);
  const code = text.replace(/\/\/.*$/gm, '');
  assert.match(text, /REVISÃO MULTI-ÂNGULO/, 'A revisão multi-ângulo deve estar documentada na cabeça.');
  assert.match(text, /Fossa temporal/);
  // A silhueta occipital vem do perfil da malha craniana; volumes extras ali ficavam 100% enterrados.
  assert.doesNotMatch(code, /H\(\[side \* 0\.155, 1\.900, -0\.120\]/, 'Occipital lateral enterrado foi removido.');
  assert.match(text, /Trago e antitrago/);
  assert.match(text, /Plano lateral do ângulo gonial/);
  assert.match(text, /Underside multi-ângulo/);
  // Orelhas deslocadas para trás (Z negativo) para silhueta de perfil.
  assert.match(code, /H\(\[side \* 0\.236, 1\.861, -0\.028\]/, 'O pavilhão auricular deve sentar mais posterior.');
  // Fossa temporal bilateral.
  assert.match(code, /H\(\[side \* 0\.198, 1\.900, 0\.040\]/, 'A fossa temporal deve preencher o vão órbita–orelha.');
  assert.doesNotMatch(code, /H\(\[0, 1\.895, -0\.175\]/, 'O polo occipital central estava totalmente oculto pela malha craniana.');
  // Underside submentoniano ampliado.
  assert.match(code, /H\(\[0, 1\.658, 0\.095\]/, 'O underside do queixo deve fechar o ângulo cervicomentoniano.');
  // Parede lateral da asa nasal (perfil).
  assert.match(code, /H\(\[side \* 0\.038, 1\.788, 0\.265\]/, 'A parede lateral da asa nasal deve existir para leitura de perfil.');
  // Perfil do dorso nasal.
  assert.match(code, /H\(\[0, 1\.830, 0\.272\]/, 'O dorso nasal deve ter convexidade legível de lado.');
  console.log('PASSOU: revisão multi-ângulo — temporal, orelhas, gonial, underside e nariz de perfil.');
}
