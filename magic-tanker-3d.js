/*
 * LIMIAR — Magic Tanker 3D
 * Corpo procedural em WebGL, cabeça 2.5D por camadas geométricas e rig modular.
 * Não utiliza imagens, texturas externas, sprites ou bibliotecas de terceiros.
 */
(() => {
  'use strict';

  const TARGET_SIZE = 192;
  let renderSize = TARGET_SIZE;
  // Perfis separados de caminhada e corrida. A fase continua sendo dirigida
  // pela distância real para que nenhum dos dois modos deslize no chão.
  // Três estágios de locomoção:
  // walk → jog (pré-corrida, antigo "run") → run (corrida plena após ~1 s).
  const LEG_GAIT = Object.freeze({
    walk: Object.freeze({
      baseSpeed: 2.75,
      cycleDistance: 1.42,
      stanceRatio: 0.58,
      footLift: 0.148,
      minStrideScale: 0.86,
      maxStrideScale: 1.18
    }),
    // Pré-corrida: o antigo perfil de corrida, usado nos primeiros ~1 s.
    jog: Object.freeze({
      baseSpeed: 4.85,
      cycleDistance: 1.78,
      stanceRatio: 0.43,
      footLift: 0.245,
      minStrideScale: 0.90,
      maxStrideScale: 1.18
    }),
    // Corrida plena: mais voo, joelho alto, passada longa e impacto marcado.
    run: Object.freeze({
      baseSpeed: 5.75,
      cycleDistance: 2.08,
      stanceRatio: 0.34,
      footLift: 0.335,
      minStrideScale: 0.92,
      maxStrideScale: 1.22
    })
  });
  // amount 0..0.55 = walk→jog; 0.55..1 = jog→run (sprintBlend empurra para o topo).
  const JOG_AMOUNT = 0.55;
  const EQUIPMENT_SLOTS = Object.freeze(Object.fromEntries(Object.entries({
    head:       { position: [0, 1.91, 0.02], bone: 'head' },
    ears:       { position: [0, 1.86, 0.01], bone: 'head' },
    leftEar:    { position: [-0.255, 1.86, 0.01], bone: 'head' },
    rightEar:   { position: [0.255, 1.86, 0.01], bone: 'head' },
    eyes:       { position: [0, 1.866, 0.218], bone: 'head' },
    leftEye:    { position: [-0.081, 1.866, 0.218], bone: 'head' },
    rightEye:   { position: [0.081, 1.866, 0.218], bone: 'head' },
    neck:       { position: [0, 1.61, 0], bone: 'neck' },
    chest:      { position: [0, 1.53, 0.12], bone: 'chest' },
    abdomen:    { position: [0, 1.20, 0.16], bone: 'abdomen' },
    shoulders:  { position: [0, 1.56, 0], bone: 'shoulders' },
    leftShoulder: { position: [-0.405, 1.56, 0.02], bone: 'leftShoulder' },
    rightShoulder:{ position: [0.405, 1.56, 0.02], bone: 'rightShoulder' },
    leftUpperArm: { position: [-0.445, 1.385, 0.075], bone: 'leftUpperArm' },
    rightUpperArm:{ position: [0.445, 1.385, 0.075], bone: 'rightUpperArm' },
    forearms:   { position: [0, 1.075, 0.15], bone: 'forearms' },
    leftForearm: { position: [-0.50, 1.075, 0.15], bone: 'leftForearm' },
    rightForearm:{ position: [0.51, 1.075, 0.17], bone: 'rightForearm' },
    leftArm:    { position: [-0.43, 1.22, 0.08], bone: 'leftArm' },
    rightArm:   { position: [0.43, 1.22, 0.08], bone: 'rightArm' },
    hands:      { position: [0, 0.88, 0.20], bone: 'hands' },
    leftHand:   { position: [-0.50, 0.87, 0.23], bone: 'leftHand' },
    rightHand:  { position: [0.54, 0.91, 0.26], bone: 'rightHand' },
    leftPalm:   { position: [-0.50, 0.87, 0.23], bone: 'leftPalm' },
    rightPalm:  { position: [0.54, 0.91, 0.26], bone: 'rightPalm' },
    leftGauntlet: { position: [-0.50, 0.87, 0.25], bone: 'leftHand' },
    rightGauntlet:{ position: [0.54, 0.91, 0.28], bone: 'rightHand' },
    waist:      { position: [0, 0.98, 0], bone: 'waist' },
    leftLeg:    { position: [-0.18, 0.53, 0], bone: 'leftLeg' },
    rightLeg:   { position: [0.18, 0.53, 0], bone: 'rightLeg' },
    leftFoot:   { position: [-0.18, 0.08, 0.12], bone: 'leftFoot' },
    rightFoot:  { position: [0.18, 0.08, 0.12], bone: 'rightFoot' },
    back:       { position: [0, 1.19, -0.26], bone: 'torso' },
    mainHand:   { position: [0.51, 0.92, 0.14], bone: 'rightHand' },
    offHand:    { position: [-0.51, 0.92, 0.14], bone: 'leftHand' }
  }).map(([slot, point]) => [slot, Object.freeze({ ...point, position: Object.freeze(point.position) })])));

  const COLORS = Object.freeze({
    cloth: [0.105, 0.145, 0.18],
    clothLight: [0.17, 0.22, 0.26],
    armor: [0.34, 0.405, 0.44],
    armorLight: [0.50, 0.57, 0.59],
    armorDark: [0.17, 0.225, 0.26],
    gold: [0.65, 0.48, 0.25],
    goldLight: [0.82, 0.68, 0.43],
    purple: [0.23, 0.20, 0.39],
    purpleLight: [0.47, 0.42, 0.76],
    purpleGlow: [0.68, 0.61, 1.0],
    skin: [0.56, 0.43, 0.33],
    skinLight: [0.70, 0.56, 0.43],
    eye: [0.10, 0.075, 0.055],
    eyeLight: [0.95, 0.78, 0.42],
    steel: [0.72, 0.78, 0.79],
    steelDark: [0.35, 0.42, 0.45],
    potion: [0.45, 0.32, 0.76]
  });

  const VERTEX_SHADER = `
    attribute vec3 aPosition;
    attribute vec3 aNormal;
    uniform mat4 uMvp;
    uniform mat4 uModel;
    uniform mat3 uNormalMatrix;
    varying vec3 vNormal;
    varying vec3 vWorldPosition;
    void main() {
      vec4 worldPosition = uModel * vec4(aPosition, 1.0);
      vWorldPosition = worldPosition.xyz;
      vNormal = normalize(uNormalMatrix * aNormal);
      gl_Position = uMvp * vec4(aPosition, 1.0);
    }
  `;

  const FRAGMENT_SHADER = `
    precision mediump float;
    uniform vec3 uColor;
    uniform vec3 uLightDirection;
    uniform vec3 uCameraPosition;
    uniform float uMetalness;
    uniform float uEmissive;
    varying vec3 vNormal;
    varying vec3 vWorldPosition;
    void main() {
      vec3 normal = normalize(vNormal);
      vec3 lightDirection = normalize(uLightDirection);
      vec3 viewDirection = normalize(uCameraPosition - vWorldPosition);
      float diffuse = max(dot(normal, lightDirection), 0.0);
      vec3 halfDirection = normalize(lightDirection + viewDirection);
      float specularPower = mix(24.0, 54.0, uMetalness);
      float specular = pow(max(dot(normal, halfDirection), 0.0), specularPower);
      float rim = pow(1.0 - max(dot(normal, viewDirection), 0.0), 3.0);
      vec3 ambient = uColor * 0.34;
      vec3 lit = uColor * (0.28 + diffuse * 0.72);
      vec3 metalHighlight = mix(vec3(0.24), vec3(0.82, 0.86, 0.88), uMetalness);
      vec3 finalColor = max(ambient, lit) + metalHighlight * specular * (0.08 + uMetalness * 0.30);
      finalColor += uColor * rim * 0.13;
      finalColor += uColor * uEmissive;
      gl_FragColor = vec4(finalColor, 1.0);
    }
  `;

  let gl = null;
  let canvas = null;
  let program = null;
  let sphereMesh = null;
  let craniumMesh = null;
  let mandibleMesh = null;
  let cylinderCache = new Map();
  let capeMesh = null;
  let lastError = '';
  let initialized = false;
  let currentLocations = null;
  const equipment = Object.create(null);
  const stats = { renders: 0, fallbacks: 0, lastRenderMs: 0, contextReady: false };
  let gaitBlend = 0;
  let lastGaitTimestamp = null;
  // O quadril é o nó-pai da cintura, tronco e cabeça. As pernas recebem os
  // pontos articulares já transformados para preservar a continuidade do rig.
  let activePelvisPose = null;
  let activeAbdomenPose = null;
  let activeUpperBodyPose = null;
  let activeChestPose = null;
  let activeNeckPose = null;
  let activeHeadPose = null;

  function slotColor(slot, fallback) {
    const candidate = equipment[slot]?.color;
    if (!Array.isArray(candidate) || candidate.length < 3) return fallback;
    return fallback.map((value, index) => {
      const channel = Number(candidate[index]);
      return Number.isFinite(channel) ? Math.max(0, Math.min(1, channel)) : value;
    });
  }

  const v3 = (x, y, z) => [x, y, z];
  const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const scale3 = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
  const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const length3 = a => Math.hypot(a[0], a[1], a[2]);
  const normalize3 = a => { const length = length3(a) || 1; return scale3(a, 1 / length); };

  function mat4Multiply(a, b) {
    const out = new Float32Array(16);
    for (let column = 0; column < 4; column++) {
      for (let row = 0; row < 4; row++) {
        out[column * 4 + row] =
          a[0 * 4 + row] * b[column * 4 + 0] +
          a[1 * 4 + row] * b[column * 4 + 1] +
          a[2 * 4 + row] * b[column * 4 + 2] +
          a[3 * 4 + row] * b[column * 4 + 3];
      }
    }
    return out;
  }

  function mat4Ortho(left, right, bottom, top, near, far) {
    return new Float32Array([
      2 / (right - left), 0, 0, 0,
      0, 2 / (top - bottom), 0, 0,
      0, 0, -2 / (far - near), 0,
      -(right + left) / (right - left),
      -(top + bottom) / (top - bottom),
      -(far + near) / (far - near), 1
    ]);
  }

  function mat4LookAt(eye, center, up) {
    const z = normalize3(sub3(eye, center));
    const x = normalize3(cross3(up, z));
    const y = cross3(z, x);
    return new Float32Array([
      x[0], y[0], z[0], 0,
      x[1], y[1], z[1], 0,
      x[2], y[2], z[2], 0,
      -dot3(x, eye), -dot3(y, eye), -dot3(z, eye), 1
    ]);
  }

  function quatNormalize(q) {
    const length = Math.hypot(q[0], q[1], q[2], q[3]) || 1;
    return q.map(value => value / length);
  }

  function quatMultiply(a, b) {
    const [ax, ay, az, aw] = a;
    const [bx, by, bz, bw] = b;
    return quatNormalize([
      aw * bx + ax * bw + ay * bz - az * by,
      aw * by - ax * bz + ay * bw + az * bx,
      aw * bz + ax * by - ay * bx + az * bw,
      aw * bw - ax * bx - ay * by - az * bz
    ]);
  }

  function quatYaw(angle) {
    return [0, Math.sin(angle * 0.5), 0, Math.cos(angle * 0.5)];
  }

  function quatFromUnitVectors(from, to) {
    const dot = dot3(from, to);
    if (dot < -0.999999) return [1, 0, 0, 0];
    const cross = cross3(from, to);
    return quatNormalize([cross[0], cross[1], cross[2], 1 + dot]);
  }

  function rotateY(point, angle) {
    const c = Math.cos(angle), s = Math.sin(angle);
    return [point[0] * c + point[2] * s, point[1], -point[0] * s + point[2] * c];
  }

  function rotateVectorByQuaternion(vector, quaternion) {
    const axis = [quaternion[0], quaternion[1], quaternion[2]];
    const firstCross = cross3(axis, vector);
    const secondCross = cross3(axis, firstCross);
    return add3(vector, add3(scale3(firstCross, 2 * quaternion[3]), scale3(secondCross, 2)));
  }

  function applyPelvisPose(point, pose) {
    if (!pose) return point;
    const pivot = [0, 0.99, 0];
    const rotated = rotateVectorByQuaternion(sub3(point, pivot), pose.quaternion);
    return add3(add3(pivot, rotated), pose.translation);
  }

  // A região abdominal é um elo independente entre a pelve e a caixa
  // torácica. Seu pivô fica acima do cinturão; assim, a cintura pode flexionar
  // sem obrigar o quadril ou todo o peito a repetir a mesma rotação.
  function transformAbdomenPoint(point) {
    const pelvisPoint = applyPelvisPose(point, activePelvisPose);
    if (!activeAbdomenPose) return pelvisPoint;
    const pivot = applyPelvisPose([0, 1.215, 0], activePelvisPose);
    const rotated = rotateVectorByQuaternion(sub3(pelvisPoint, pivot), activeAbdomenPose.quaternion);
    return add3(add3(pivot, rotated), activeAbdomenPose.translation || [0, 0, 0]);
  }

  function transformPreChestPoint(point) {
    const abdomenPoint = transformAbdomenPoint(point);
    if (!activeUpperBodyPose) return abdomenPoint;
    // Mantém o pivô de inclinação global no centro da pelve. A flexão do
    // abdômen acontece primeiro; o tórax então recebe sua inclinação própria.
    const pivot = applyPelvisPose([0, 0.99, 0], activePelvisPose);
    const rotated = rotateVectorByQuaternion(sub3(abdomenPoint, pivot), activeUpperBodyPose.quaternion);
    return add3(add3(pivot, rotated), activeUpperBodyPose.translation || [0, 0, 0]);
  }

  function transformUpperBodyPoint(point) {
    const upperBodyPoint = transformPreChestPoint(point);
    if (!activeChestPose) return upperBodyPoint;
    // A caixa torácica ganha um pequeno nó próprio acima do core abdominal.
    // O pivô é calculado antes da transformação local para não criar órbita.
    const pivot = transformPreChestPoint(activeChestPose.pivot || [0, 1.525, 0.12]);
    const rotated = rotateVectorByQuaternion(sub3(upperBodyPoint, pivot), activeChestPose.quaternion);
    return add3(add3(pivot, rotated), activeChestPose.translation || [0, 0, 0]);
  }

  function transformShoulderPoint(point, pose) {
    const upperPoint = transformUpperBodyPoint(point);
    if (!pose) return upperPoint;
    const pivot = transformUpperBodyPoint(pose.pivot);
    const rotated = rotateVectorByQuaternion(sub3(upperPoint, pivot), pose.quaternion);
    return add3(add3(pivot, rotated), pose.translation || [0, 0, 0]);
  }

  // Pescoço e cabeça formam dois elos próprios acima da caixa torácica.
  // O pescoço absorve parte da oscilação do tórax; a cabeça estabiliza o crânio
  // sem desconectar a base cervical do esterno e da cintura escapular.
  function transformNeckPoint(point) {
    const upperPoint = transformUpperBodyPoint(point);
    if (!activeNeckPose) return upperPoint;
    const pivot = transformUpperBodyPoint(activeNeckPose.pivot || [0, 1.665, 0.015]);
    const rotated = rotateVectorByQuaternion(sub3(upperPoint, pivot), activeNeckPose.quaternion);
    return add3(add3(pivot, rotated), activeNeckPose.translation || [0, 0, 0]);
  }

  function transformHeadPoint(point) {
    const neckPoint = transformNeckPoint(point);
    if (!activeHeadPose) return neckPoint;
    const pivot = transformNeckPoint(activeHeadPose.pivot || [0, 1.825, 0.015]);
    const rotated = rotateVectorByQuaternion(sub3(neckPoint, pivot), activeHeadPose.quaternion);
    return add3(add3(pivot, rotated), activeHeadPose.translation || [0, 0, 0]);
  }

  function activeLocalBodyQuaternion() {
    const pelvis = activePelvisPose?.quaternion || [0, 0, 0, 1];
    const abdomen = activeAbdomenPose?.quaternion || [0, 0, 0, 1];
    const upper = activeUpperBodyPose?.quaternion || [0, 0, 0, 1];
    const chest = activeChestPose?.quaternion || [0, 0, 0, 1];
    return quatMultiply(quatMultiply(quatMultiply(pelvis, abdomen), upper), chest);
  }

  function bodyPoseQuaternion(yaw, localRotation = null) {
    let result = quatMultiply(quatYaw(yaw), activeLocalBodyQuaternion());
    if (localRotation) result = quatMultiply(result, localRotation);
    return result;
  }

  function modelMatrix(position, quaternion, scale) {
    const [x, y, z, w] = quaternion;
    const xx = x * x, yy = y * y, zz = z * z;
    const xy = x * y, xz = x * z, yz = y * z;
    const wx = w * x, wy = w * y, wz = w * z;
    const sx = scale[0], sy = scale[1], sz = scale[2];
    return new Float32Array([
      (1 - 2 * (yy + zz)) * sx,
      (2 * (xy + wz)) * sx,
      (2 * (xz - wy)) * sx, 0,
      (2 * (xy - wz)) * sy,
      (1 - 2 * (xx + zz)) * sy,
      (2 * (yz + wx)) * sy, 0,
      (2 * (xz + wy)) * sz,
      (2 * (yz - wx)) * sz,
      (1 - 2 * (xx + yy)) * sz, 0,
      position[0], position[1], position[2], 1
    ]);
  }

  function normalMatrix(quaternion, scale) {
    const rotation = modelMatrix([0, 0, 0], quaternion, [1, 1, 1]);
    return new Float32Array([
      rotation[0] / scale[0], rotation[1] / scale[0], rotation[2] / scale[0],
      rotation[4] / scale[1], rotation[5] / scale[1], rotation[6] / scale[1],
      rotation[8] / scale[2], rotation[9] / scale[2], rotation[10] / scale[2]
    ]);
  }

  function compileShader(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const message = gl.getShaderInfoLog(shader) || 'Falha ao compilar shader.';
      gl.deleteShader(shader);
      throw new Error(message);
    }
    return shader;
  }

  function createProgram() {
    const vertex = compileShader(gl.VERTEX_SHADER, VERTEX_SHADER);
    const fragment = compileShader(gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
    const nextProgram = gl.createProgram();
    gl.attachShader(nextProgram, vertex);
    gl.attachShader(nextProgram, fragment);
    gl.linkProgram(nextProgram);
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);
    if (!gl.getProgramParameter(nextProgram, gl.LINK_STATUS)) {
      const message = gl.getProgramInfoLog(nextProgram) || 'Falha ao vincular shaders.';
      gl.deleteProgram(nextProgram);
      throw new Error(message);
    }
    return nextProgram;
  }

  function uploadMesh(vertices, indices, dynamic = false) {
    const vertexBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vertexBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vertices), dynamic ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
    const indexBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices), gl.STATIC_DRAW);
    return { vertexBuffer, indexBuffer, indexCount: indices.length, dynamic };
  }

  // Perfil anatômico da abóbada craniana. Cada amostra define a largura
  // transversal (rx), profundidade (rz) e o pequeno recuo posterior (cz)
  // em uma altura normalizada. O perfil é interpolado por Catmull-Rom para
  // evitar as emendas de várias esferas sobrepostas.
  // Perfil vertical do crânio (y normalizado −1…1 → rx, rz, cz).
  // cz mais negativo no polo inferior reforça o occipital em perfil e em
  // ângulos altos; o terço médio ganha um pouco de rz para a silhueta 3/4.
  const CRANIUM_PROFILE = Object.freeze([
    Object.freeze([-1.00, 0.025, 0.035,  0.028]),
    Object.freeze([-0.94, 0.430, 0.550,  0.018]),
    Object.freeze([-0.80, 0.685, 0.795,  0.010]),
    Object.freeze([-0.58, 0.855, 0.915,  0.002]),
    Object.freeze([-0.28, 0.970, 0.985,  0.000]),
    Object.freeze([ 0.08, 1.000, 1.000, -0.008]),
    Object.freeze([ 0.40, 0.968, 0.962, -0.028]),
    Object.freeze([ 0.65, 0.848, 0.862, -0.048]),
    Object.freeze([ 0.83, 0.638, 0.708, -0.062]),
    Object.freeze([ 0.94, 0.365, 0.445, -0.072]),
    Object.freeze([ 1.00, 0.028, 0.040, -0.078])
  ]);

  function sampleCraniumProfile(y) {
    const value = Math.max(-1, Math.min(1, Number(y) || 0));
    let index = 0;
    while (index < CRANIUM_PROFILE.length - 2 && value > CRANIUM_PROFILE[index + 1][0]) index++;
    const a = CRANIUM_PROFILE[Math.max(0, index - 1)];
    const b = CRANIUM_PROFILE[index];
    const c = CRANIUM_PROFILE[index + 1];
    const d = CRANIUM_PROFILE[Math.min(CRANIUM_PROFILE.length - 1, index + 2)];
    const t = (value - b[0]) / Math.max(1e-6, c[0] - b[0]);
    const interpolate = channel => {
      const p0 = a[channel], p1 = b[channel], p2 = c[channel], p3 = d[channel];
      return 0.5 * ((2 * p1) + (-p0 + p2) * t +
        (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t +
        (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t);
    };
    return { rx: Math.max(0.012, interpolate(1)), rz: Math.max(0.015, interpolate(2)), cz: interpolate(3) };
  }

  function buildCraniumMeshData(verticalBands = 48, radialSegments = 48) {
    const bands = Math.max(16, Math.min(96, Math.floor(verticalBands)));
    const segments = Math.max(16, Math.min(96, Math.floor(radialSegments)));
    const vertices = [], indices = [];
    const step = 1.96 / bands;
    const derivativeStep = 0.0025;
    for (let ring = 0; ring <= bands; ring++) {
      const y = -0.98 + ring * step;
      const profile = sampleCraniumProfile(y);
      const before = sampleCraniumProfile(Math.max(-1, y - derivativeStep));
      const after = sampleCraniumProfile(Math.min(1, y + derivativeStep));
      const divisor = Math.max(1e-5, Math.min(1, y + derivativeStep) - Math.max(-1, y - derivativeStep));
      const rxPrime = (after.rx - before.rx) / divisor;
      const rzPrime = (after.rz - before.rz) / divisor;
      const czPrime = (after.cz - before.cz) / divisor;
      for (let segment = 0; segment <= segments; segment++) {
        const phi = segment / segments * Math.PI * 2;
        const cosine = Math.cos(phi), sine = Math.sin(phi);
        const x = profile.rx * cosine;
        const z = profile.cz + profile.rz * sine;
        // Normal analítica da superfície de revolução com raios variáveis.
        const normal = normalize3([
          profile.rz * cosine,
          -czPrime * profile.rx * sine - rxPrime * profile.rz * cosine * cosine - profile.rx * rzPrime * sine * sine,
          profile.rx * sine
        ]);
        vertices.push(x, y, z, normal[0], normal[1], normal[2]);
      }
    }
    const row = segments + 1;
    for (let ring = 0; ring < bands; ring++) {
      for (let segment = 0; segment < segments; segment++) {
        const a = ring * row + segment;
        const b = a + row;
        indices.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
    const bottomCenter = vertices.length / 6;
    const bottomProfile = sampleCraniumProfile(-1);
    vertices.push(0, -1, bottomProfile.cz, 0, -1, 0);
    const topCenter = vertices.length / 6;
    const topProfile = sampleCraniumProfile(1);
    vertices.push(0, 1, topProfile.cz, 0, 1, 0);
    const topRingStart = bands * row;
    for (let segment = 0; segment < segments; segment++) {
      indices.push(bottomCenter, segment + 1, segment);
      indices.push(topCenter, topRingStart + segment, topRingStart + segment + 1);
    }
    return Object.freeze({
      vertices: Object.freeze(vertices),
      indices: Object.freeze(indices),
      verticalBands: bands,
      radialSegments: segments
    });
  }

  // MANDÍBULA PROCEDURAL — arco único varrido de um côndilo ao outro.
  // Cada nó define a posição do eixo (x, y, z), a meia-espessura lateral (w),
  // a meia-altura da seção (h) e o expoente de "quadratura" (sq). Do ramo
  // ascendente até o ângulo gonial a seção passa de oval para quase retangular,
  // o que cria uma borda inferior legível sob luz sem desenhar linhas.
  // Só o lado direito é descrito; o esquerdo é espelhado para garantir simetria.
  const MANDIBLE_ORIGIN = Object.freeze([0, 1.74, 0.04]);
  const MANDIBLE_ARCH_RIGHT = Object.freeze([
    Object.freeze([0.190, 1.838, -0.006, 0.022, 0.030, 2.2]), // côndilo (oculto sob o crânio)
    Object.freeze([0.188, 1.800, -0.002, 0.024, 0.034, 2.3]), // ramo ascendente alto
    Object.freeze([0.184, 1.764,  0.012, 0.024, 0.034, 2.5]), // ramo ascendente baixo (emerge do crânio)
    Object.freeze([0.170, 1.728,  0.040, 0.026, 0.030, 2.9]), // ângulo gonial
    Object.freeze([0.150, 1.712,  0.082, 0.026, 0.030, 2.8]), // corpo posterior
    Object.freeze([0.122, 1.706,  0.122, 0.026, 0.029, 2.7]), // corpo médio
    Object.freeze([0.088, 1.704,  0.156, 0.025, 0.028, 2.6]), // corpo anterior
    Object.freeze([0.050, 1.704,  0.172, 0.024, 0.027, 2.5]), // região mentoniana
    Object.freeze([0.000, 1.706,  0.176, 0.023, 0.026, 2.4])  // sínfise (linha média)
  ]);
  const MANDIBLE_ARCH = Object.freeze((() => {
    const mirrored = MANDIBLE_ARCH_RIGHT.slice(0, -1).reverse()
      .map(node => Object.freeze([-node[0], node[1], node[2], node[3], node[4], node[5]]));
    return [...MANDIBLE_ARCH_RIGHT, ...mirrored];
  })());

  function sampleMandibleSpine(u) {
    const nodes = MANDIBLE_ARCH;
    const count = nodes.length - 1;
    const value = Math.max(0, Math.min(1, Number(u) || 0)) * count;
    const index = Math.min(count - 1, Math.floor(value));
    const t = value - index;
    const a = nodes[Math.max(0, index - 1)], b = nodes[index];
    const c = nodes[index + 1], d = nodes[Math.min(count, index + 2)];
    const channel = k => 0.5 * ((2 * b[k]) + (-a[k] + c[k]) * t +
      (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t +
      (-a[k] + 3 * b[k] - 3 * c[k] + d[k]) * t * t * t);
    return { x: channel(0), y: channel(1), z: channel(2), w: Math.max(0.004, channel(3)), h: Math.max(0.004, channel(4)), sq: Math.max(2, channel(5)) };
  }

  function mandibleFrame(u) {
    const e = 0.004;
    const before = sampleMandibleSpine(Math.max(0, u - e));
    const after = sampleMandibleSpine(Math.min(1, u + e));
    const centre = sampleMandibleSpine(u);
    const tangent = normalize3([after.x - before.x, after.y - before.y, after.z - before.z]);
    // Referência "para fora" no plano horizontal; ortogonalizada contra a tangente.
    const reference = [centre.x, 0, centre.z + 0.035];
    const along = reference[0] * tangent[0] + reference[1] * tangent[1] + reference[2] * tangent[2];
    const outward = normalize3([
      reference[0] - tangent[0] * along,
      reference[1] - tangent[1] * along,
      reference[2] - tangent[2] * along
    ]);
    const up = normalize3([
      tangent[1] * outward[2] - tangent[2] * outward[1],
      tangent[2] * outward[0] - tangent[0] * outward[2],
      tangent[0] * outward[1] - tangent[1] * outward[0]
    ]);
    return { centre, tangent, outward, up };
  }

  function mandibleSurfacePoint(u, phi, frame = null) {
    const f = frame || mandibleFrame(u);
    const c = Math.cos(phi), s = Math.sin(phi);
    const exponent = 2 / f.centre.sq;
    const lateral = f.centre.w * Math.sign(c) * Math.pow(Math.abs(c), exponent);
    const vertical = f.centre.h * Math.sign(s) * Math.pow(Math.abs(s), exponent);
    return [
      f.centre.x + f.outward[0] * lateral + f.up[0] * vertical,
      f.centre.y + f.outward[1] * lateral + f.up[1] * vertical,
      f.centre.z + f.outward[2] * lateral + f.up[2] * vertical
    ];
  }

  function buildMandibleMeshData(rings = 72, segments = 20) {
    const ringCount = Math.max(24, Math.min(160, Math.floor(rings)));
    const segmentCount = Math.max(12, Math.min(48, Math.floor(segments)));
    const vertices = [], indices = [];
    const origin = MANDIBLE_ORIGIN;
    const du = 0.5 / ringCount, dphi = Math.PI / segmentCount;
    for (let ring = 0; ring <= ringCount; ring++) {
      const u = ring / ringCount;
      const frame = mandibleFrame(u);
      for (let segment = 0; segment <= segmentCount; segment++) {
        // Pequeno deslocamento angular evita normais instáveis exatamente nos eixos da seção.
        const phi = (segment % segmentCount) / segmentCount * Math.PI * 2 + 0.0137;
        const point = mandibleSurfacePoint(u, phi, frame);
        const pu0 = mandibleSurfacePoint(Math.max(0, u - du), phi);
        const pu1 = mandibleSurfacePoint(Math.min(1, u + du), phi);
        const pp0 = mandibleSurfacePoint(u, phi - dphi, frame);
        const pp1 = mandibleSurfacePoint(u, phi + dphi, frame);
        let normal = normalize3(cross3(sub3(pu1, pu0), sub3(pp1, pp0)));
        const outwardCheck = sub3(point, [frame.centre.x, frame.centre.y, frame.centre.z]);
        if (dot3(normal, outwardCheck) < 0) normal = [-normal[0], -normal[1], -normal[2]];
        vertices.push(point[0] - origin[0], point[1] - origin[1], point[2] - origin[2], normal[0], normal[1], normal[2]);
      }
    }
    const row = segmentCount + 1;
    for (let ring = 0; ring < ringCount; ring++) {
      for (let segment = 0; segment < segmentCount; segment++) {
        const a = ring * row + segment;
        const b = a + row;
        indices.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
    // Tampas nas duas extremidades (ficam ocultas sob o crânio, mas mantêm a malha fechada).
    for (const [ring, sign] of [[0, -1], [ringCount, 1]]) {
      const frame = mandibleFrame(ring / ringCount);
      const centreIndex = vertices.length / 6;
      vertices.push(frame.centre.x - origin[0], frame.centre.y - origin[1], frame.centre.z - origin[2],
        sign * frame.tangent[0], sign * frame.tangent[1], sign * frame.tangent[2]);
      for (let segment = 0; segment < segmentCount; segment++) {
        const a = ring * row + segment;
        indices.push(centreIndex, a, a + 1);
      }
    }
    return Object.freeze({
      vertices: Object.freeze(vertices),
      indices: Object.freeze(indices),
      rings: ringCount,
      segments: segmentCount,
      origin
    });
  }

  function createMandibleMesh() {
    const data = buildMandibleMeshData(72, 20);
    return uploadMesh(data.vertices, data.indices);
  }

  function createCraniumMesh() {
    const data = buildCraniumMeshData(56, 56);
    return uploadMesh(data.vertices, data.indices);
  }

  function createSphereMesh(latitudeBands = 16, longitudeBands = 22) {
    const vertices = [], indices = [];
    for (let latitude = 0; latitude <= latitudeBands; latitude++) {
      const theta = latitude * Math.PI / latitudeBands;
      const sinTheta = Math.sin(theta), cosTheta = Math.cos(theta);
      for (let longitude = 0; longitude <= longitudeBands; longitude++) {
        const phi = longitude * Math.PI * 2 / longitudeBands;
        const x = Math.cos(phi) * sinTheta;
        const y = cosTheta;
        const z = Math.sin(phi) * sinTheta;
        vertices.push(x, y, z, x, y, z);
      }
    }
    for (let latitude = 0; latitude < latitudeBands; latitude++) {
      for (let longitude = 0; longitude < longitudeBands; longitude++) {
        const first = latitude * (longitudeBands + 1) + longitude;
        const second = first + longitudeBands + 1;
        indices.push(first, second, first + 1, second, second + 1, first + 1);
      }
    }
    return uploadMesh(vertices, indices);
  }

  function createCylinderMesh(radiusBottom, radiusTop, segments = 14) {
    const vertices = [], indices = [];
    for (let yIndex = 0; yIndex <= 1; yIndex++) {
      const y = yIndex - 0.5;
      const radius = yIndex ? radiusTop : radiusBottom;
      for (let index = 0; index <= segments; index++) {
        const angle = index / segments * Math.PI * 2;
        const x = Math.cos(angle), z = Math.sin(angle);
        const slope = radiusBottom - radiusTop;
        const normal = normalize3([x, slope, z]);
        vertices.push(x * radius, y, z * radius, normal[0], normal[1], normal[2]);
      }
    }
    const row = segments + 1;
    for (let index = 0; index < segments; index++) {
      const a = index, b = index + row;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
    const bottomCenter = vertices.length / 6;
    vertices.push(0, -0.5, 0, 0, -1, 0);
    const topCenter = vertices.length / 6;
    vertices.push(0, 0.5, 0, 0, 1, 0);
    for (let index = 0; index < segments; index++) {
      indices.push(bottomCenter, index + 1, index);
      indices.push(topCenter, row + index, row + index + 1);
    }
    return uploadMesh(vertices, indices);
  }


  function ensureInitialized() {
    if (initialized) return Boolean(gl && program);
    initialized = true;
    try {
      canvas = document.createElement('canvas');
      canvas.width = TARGET_SIZE;
      canvas.height = TARGET_SIZE;
      gl = canvas.getContext('webgl', {
        alpha: true,
        antialias: true,
        depth: true,
        stencil: false,
        premultipliedAlpha: false,
        preserveDrawingBuffer: true,
        powerPreference: 'high-performance'
      });
      if (!gl) throw new Error('WebGL não está disponível neste navegador.');
      program = createProgram();
      currentLocations = locations();
      sphereMesh = createSphereMesh();
      craniumMesh = createCraniumMesh();
      mandibleMesh = createMandibleMesh();
      capeMesh = uploadMesh([
        -0.29, 1.61, -0.18, 0, 0, -1,
         0.29, 1.61, -0.18, 0, 0, -1,
         0.37, 0.12, -0.43, 0, 0, -1,
        -0.34, 0.12, -0.43, 0, 0, -1
      ], [0, 2, 1, 0, 3, 2]);
      gl.useProgram(program);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.disable(gl.CULL_FACE);
      gl.disable(gl.BLEND);
      gl.clearColor(0, 0, 0, 0);
      gl.clearDepth(1);
      stats.contextReady = true;
      lastError = '';
      return true;
    } catch (error) {
      lastError = String(error?.message || error);
      stats.contextReady = false;
      gl = null;
      return false;
    }
  }

  const locations = () => ({
    position: gl.getAttribLocation(program, 'aPosition'),
    normal: gl.getAttribLocation(program, 'aNormal'),
    mvp: gl.getUniformLocation(program, 'uMvp'),
    model: gl.getUniformLocation(program, 'uModel'),
    normalMatrix: gl.getUniformLocation(program, 'uNormalMatrix'),
    color: gl.getUniformLocation(program, 'uColor'),
    lightDirection: gl.getUniformLocation(program, 'uLightDirection'),
    cameraPosition: gl.getUniformLocation(program, 'uCameraPosition'),
    metalness: gl.getUniformLocation(program, 'uMetalness'),
    emissive: gl.getUniformLocation(program, 'uEmissive')
  });

  // INSPEÇÃO DA CABEÇA — câmera ortográfica focada na cabeça, para revisar o
  // modelo em escala grande e em vários ângulos. A luz continua fixa no mundo
  // e o personagem gira (como no jogo); só as vistas de cima e de baixo
  // inclinam a câmera. Nada disto é usado no render normal do jogo.
  const GAME_CAMERA_EYE = Object.freeze([0.10, 2.48, 6.45]);
  const GAME_CAMERA_TARGET = Object.freeze([0, 1.11, 0]);
  const HEAD_INSPECTION_FRAME = Object.freeze({ focus: Object.freeze([0, 1.93, 0.02]), span: 0.84, distance: 8 });
  const HEAD_INSPECTION_VIEWS = Object.freeze([
    Object.freeze({ id: 'game', label: 'Câmera do jogo (ampliada)', characterYaw: 0, pitch: 'game' }),
    Object.freeze({ id: 'front', label: 'Frente', characterYaw: 0, pitch: 0 }),
    Object.freeze({ id: 'profile-right', label: 'Perfil (nariz para a direita)', characterYaw: Math.PI / 2, pitch: 0 }),
    Object.freeze({ id: 'profile-left', label: 'Perfil (nariz para a esquerda)', characterYaw: -Math.PI / 2, pitch: 0 }),
    Object.freeze({ id: 'three-quarter-right', label: '3/4 (direita)', characterYaw: 0.70, pitch: 0 }),
    Object.freeze({ id: 'three-quarter-left', label: '3/4 (esquerda)', characterYaw: -0.70, pitch: 0 }),
    Object.freeze({ id: 'back', label: 'Costas', characterYaw: Math.PI, pitch: 0 }),
    Object.freeze({ id: 'low', label: 'Por baixo (3/4)', characterYaw: 0.55, pitch: -38 }),
    Object.freeze({ id: 'high', label: 'Por cima (3/4)', characterYaw: 0.55, pitch: 48 })
  ]);
  // Marcos faciais usados pelas guias de proporção do inspetor e pelos testes.
  // Alturas medidas na geometria de drawHead (coordenadas locais da cabeça).
  const HEAD_LANDMARKS = Object.freeze({
    vertex: 2.227, brow: 1.932, eyeLine: 1.878, subnasale: 1.774,
    stomion: 1.756, menton: 1.674, earTop: 1.934, earBottom: 1.798,
    noseTip: Object.freeze([0, 1.801, 0.317]), midline: 0
  });

  function findHeadInspectionView(id) {
    const view = HEAD_INSPECTION_VIEWS.find(item => item.id === id);
    if (!view) throw new TypeError(`Vista de inspeção desconhecida: ${id}`);
    return view;
  }

  function headInspectionCamera(view) {
    const frame = HEAD_INSPECTION_FRAME;
    let yawCamera = 0, pitch = 0;
    if (view.pitch === 'game') {
      const offset = sub3(GAME_CAMERA_EYE, GAME_CAMERA_TARGET);
      yawCamera = Math.atan2(offset[0], offset[2]);
      pitch = Math.atan2(offset[1], Math.hypot(offset[0], offset[2]));
    } else {
      pitch = (Number(view.pitch) || 0) * Math.PI / 180;
    }
    const direction = [Math.sin(yawCamera) * Math.cos(pitch), Math.sin(pitch), Math.cos(yawCamera) * Math.cos(pitch)];
    const eye = add3(frame.focus, scale3(direction, frame.distance));
    const half = frame.span / 2;
    const projection = mat4Ortho(-half, half, -half, half, 0.1, frame.distance * 3);
    return { eye, matrix: mat4Multiply(projection, mat4LookAt(eye, frame.focus, [0, 1, 0])) };
  }

  function projectHeadPoint(viewId, point, size = 512) {
    const view = findHeadInspectionView(viewId);
    const camera = headInspectionCamera(view);
    const world = rotateY(point, view.characterYaw);
    const m = camera.matrix;
    const clip = [0, 0, 0, 0].map((_, row) => m[row] * world[0] + m[4 + row] * world[1] + m[8 + row] * world[2] + m[12 + row]);
    const w = clip[3] || 1;
    return Object.freeze({ x: (clip[0] / w * 0.5 + 0.5) * size, y: (1 - (clip[1] / w * 0.5 + 0.5)) * size, depth: clip[2] / w });
  }

  function buildRendererMatrices(inspection = null) {
    if (inspection) return inspection.matrix;
    const view = mat4LookAt([0.10, 2.48, 6.45], [0, 1.11, 0], [0, 1, 0]);
    const projection = mat4Ortho(-1.47, 1.47, -1.47, 1.47, 0.1, 20);
    return mat4Multiply(projection, view);
  }

  function setRenderSize(size) {
    const next = Math.max(48, Math.min(1024, Math.round(Number(size) || TARGET_SIZE)));
    if (next === renderSize) return;
    renderSize = next;
    canvas.width = next;
    canvas.height = next;
  }

  function bindMesh(mesh, loc) {
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.vertexBuffer);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.indexBuffer);
    gl.enableVertexAttribArray(loc.position);
    gl.vertexAttribPointer(loc.position, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(loc.normal);
    gl.vertexAttribPointer(loc.normal, 3, gl.FLOAT, false, 24, 12);
  }

  function drawMesh(mesh, position, quaternion, scale, color, metalness = 0.12, emissive = 0) {
    const model = modelMatrix(position, quaternion, scale);
    const mvp = mat4Multiply(currentViewProjection, model);
    const nMatrix = normalMatrix(quaternion, scale);
    bindMesh(mesh, currentLocations);
    gl.uniformMatrix4fv(currentLocations.model, false, model);
    gl.uniformMatrix4fv(currentLocations.mvp, false, mvp);
    gl.uniformMatrix3fv(currentLocations.normalMatrix, false, nMatrix);
    gl.uniform3fv(currentLocations.color, color);
    gl.uniform1f(currentLocations.metalness, metalness);
    gl.uniform1f(currentLocations.emissive, emissive);
    gl.drawElements(gl.TRIANGLES, mesh.indexCount, gl.UNSIGNED_SHORT, 0);
  }

  let currentViewProjection = null;
  const yawQuaternion = angle => quatYaw(angle);

  function drawEllipsoid(localPosition, dimensions, color, yaw, options = {}) {
    const posedPosition = transformUpperBodyPoint(localPosition);
    const position = rotateY(posedPosition, yaw);
    const quaternion = bodyPoseQuaternion(yaw, options.rotation || null);
    drawMesh(sphereMesh, position, quaternion, dimensions, color, options.metalness ?? 0.08, options.emissive ?? 0);
  }

  function drawNeckEllipsoid(localPosition, dimensions, color, yaw, options = {}) {
    const position = rotateY(transformNeckPoint(localPosition), yaw);
    let quaternion = bodyPoseQuaternion(yaw);
    if (activeNeckPose?.quaternion) quaternion = quatMultiply(quaternion, activeNeckPose.quaternion);
    if (options.rotation) quaternion = quatMultiply(quaternion, options.rotation);
    drawMesh(sphereMesh, position, quaternion, dimensions, color, options.metalness ?? 0.04, options.emissive ?? 0);
  }

  function drawHeadEllipsoid(localPosition, dimensions, color, yaw, options = {}) {
    const position = rotateY(transformHeadPoint(localPosition), yaw);
    let quaternion = bodyPoseQuaternion(yaw);
    if (activeNeckPose?.quaternion) quaternion = quatMultiply(quaternion, activeNeckPose.quaternion);
    if (activeHeadPose?.quaternion) quaternion = quatMultiply(quaternion, activeHeadPose.quaternion);
    if (options.rotation) quaternion = quatMultiply(quaternion, options.rotation);
    drawMesh(sphereMesh, position, quaternion, dimensions, color, options.metalness ?? 0.015, options.emissive ?? 0);
  }

  function drawCranium(localPosition, dimensions, color, yaw, options = {}) {
    const position = rotateY(transformHeadPoint(localPosition), yaw);
    let quaternion = bodyPoseQuaternion(yaw);
    if (activeNeckPose?.quaternion) quaternion = quatMultiply(quaternion, activeNeckPose.quaternion);
    if (activeHeadPose?.quaternion) quaternion = quatMultiply(quaternion, activeHeadPose.quaternion);
    if (options.rotation) quaternion = quatMultiply(quaternion, options.rotation);
    drawMesh(craniumMesh || sphereMesh, position, quaternion, dimensions, color, options.metalness ?? 0.012, options.emissive ?? 0);
  }

  // A mandíbula é uma malha única definida em coordenadas locais da cabeça.
  // Como a transformação da cabeça é rígida, basta posicionar a origem da malha
  // e compor as mesmas rotações usadas pelo crânio.
  function drawMandible(color, yaw, lift = 0, options = {}) {
    if (!mandibleMesh) return;
    const origin = MANDIBLE_ORIGIN;
    const position = rotateY(transformHeadPoint([origin[0], origin[1] + lift, origin[2]]), yaw);
    let quaternion = bodyPoseQuaternion(yaw);
    if (activeNeckPose?.quaternion) quaternion = quatMultiply(quaternion, activeNeckPose.quaternion);
    if (activeHeadPose?.quaternion) quaternion = quatMultiply(quaternion, activeHeadPose.quaternion);
    drawMesh(mandibleMesh, position, quaternion, [1, 1, 1], color, options.metalness ?? 0.012, options.emissive ?? 0);
  }

  function drawNeckSegment(from, to, radiusStart, radiusEnd, color, yaw, options = {}) {
    const worldFrom = rotateY(transformNeckPoint(from), yaw);
    const worldTo = rotateY(transformNeckPoint(to), yaw);
    const delta = sub3(worldTo, worldFrom);
    const length = length3(delta);
    if (length < 0.0001) return;
    const direction = scale3(delta, 1 / length);
    const quaternion = quatFromUnitVectors([0, 1, 0], direction);
    drawMesh(cylinderFor(radiusStart, radiusEnd), scale3(add3(worldFrom, worldTo), 0.5), quaternion, [1, length, 1], color, options.metalness ?? 0.025, options.emissive ?? 0);
  }

  function drawHeadSegment(from, to, radiusStart, radiusEnd, color, yaw, options = {}) {
    const worldFrom = rotateY(transformHeadPoint(from), yaw);
    const worldTo = rotateY(transformHeadPoint(to), yaw);
    const delta = sub3(worldTo, worldFrom);
    const length = length3(delta);
    if (length < 0.0001) return;
    const direction = scale3(delta, 1 / length);
    const quaternion = quatFromUnitVectors([0, 1, 0], direction);
    drawMesh(
      cylinderFor(radiusStart, radiusEnd),
      scale3(add3(worldFrom, worldTo), 0.5),
      quaternion,
      [1, length, 1],
      color,
      options.metalness ?? 0.008,
      options.emissive ?? 0
    );
  }

  function cylinderFor(radiusBottom, radiusTop) {
    const key = `${radiusBottom.toFixed(4)}:${radiusTop.toFixed(4)}`;
    if (!cylinderCache.has(key)) cylinderCache.set(key, createCylinderMesh(radiusBottom, radiusTop));
    return cylinderCache.get(key);
  }

  function drawSegment(from, to, radiusStart, radiusEnd, color, yaw, options = {}) {
    const worldFrom = rotateY(transformUpperBodyPoint(from), yaw);
    const worldTo = rotateY(transformUpperBodyPoint(to), yaw);
    const delta = sub3(worldTo, worldFrom);
    const length = length3(delta);
    if (length < 0.0001) return;
    const direction = scale3(delta, 1 / length);
    const quaternion = quatFromUnitVectors([0, 1, 0], direction);
    const center = scale3(add3(worldFrom, worldTo), 0.5);
    drawMesh(cylinderFor(radiusStart, radiusEnd), center, quaternion, [1, length, 1], color, options.metalness ?? 0.12, options.emissive ?? 0);
  }

  function drawShoulderEllipsoid(position, dimensions, color, yaw, pose, options = {}) {
    const worldPosition = rotateY(transformShoulderPoint(position, pose), yaw);
    const bodyQuaternion = bodyPoseQuaternion(yaw, options.rotation || null);
    const quaternion = pose ? quatMultiply(bodyQuaternion, pose.quaternion) : bodyQuaternion;
    drawMesh(sphereMesh, worldPosition, quaternion, dimensions, color, options.metalness ?? 0.08, options.emissive ?? 0);
  }

  // Volumes do braço superior são alinhados ao eixo real ombro-cotovelo, em
  // vez de permanecerem como esferas verticais quando o braço balança.
  function drawShoulderAlignedEllipsoid(center, from, to, dimensions, color, yaw, pose, options = {}) {
    const worldFrom = rotateY(transformShoulderPoint(from, pose), yaw);
    const worldTo = rotateY(transformShoulderPoint(to, pose), yaw);
    const worldCenter = rotateY(transformShoulderPoint(center, pose), yaw);
    const direction = normalize3(sub3(worldTo, worldFrom));
    const alignment = quatFromUnitVectors([0, 1, 0], direction);
    const twist = quatYaw(Number(options.twist) || 0);
    const quaternion = quatMultiply(alignment, twist);
    drawMesh(
      sphereMesh,
      worldCenter,
      quaternion,
      dimensions,
      color,
      options.metalness ?? 0.045,
      options.emissive ?? 0
    );
  }

  function drawShoulderSegment(from, to, radiusStart, radiusEnd, color, yaw, pose, options = {}) {
    const worldFrom = rotateY(transformShoulderPoint(from, pose), yaw);
    const worldTo = rotateY(transformShoulderPoint(to, pose), yaw);
    const delta = sub3(worldTo, worldFrom);
    const length = length3(delta);
    if (length < 0.0001) return;
    const direction = scale3(delta, 1 / length);
    const quaternion = quatFromUnitVectors([0, 1, 0], direction);
    const center = scale3(add3(worldFrom, worldTo), 0.5);
    drawMesh(cylinderFor(radiusStart, radiusEnd), center, quaternion, [1, length, 1], color, options.metalness ?? 0.12, options.emissive ?? 0);
  }

  function drawCape(yaw, time, stride, bodyLift = 0) {
    const capePoints = [
      [-0.29, 1.61 + bodyLift, -0.18],
      [0.29, 1.61 + bodyLift, -0.18],
      [0.37 + Math.sin(time * 0.004 + stride) * 0.035, 0.12 + bodyLift, -0.43],
      [-0.34 + Math.sin(time * 0.004 + 1.7) * 0.035, 0.12 + bodyLift, -0.43]
    ];
    const capeNormal = (activePelvisPose || activeUpperBodyPose)
      ? rotateVectorByQuaternion([0, 0, -1], activeLocalBodyQuaternion())
      : [0, 0, -1];
    const vertices = capePoints.flatMap(point => [
      ...transformUpperBodyPoint(point), ...capeNormal
    ]);
    gl.bindBuffer(gl.ARRAY_BUFFER, capeMesh.vertexBuffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Float32Array(vertices));
    drawMesh(capeMesh, [0, 0, 0], yawQuaternion(yaw), [1, 1, 1], slotColor('back', [0.095, 0.105, 0.20]), 0.03, 0);
    // Borda inferior em duas linhas metálicas sutis para dar espessura à capa.
    drawSegment([-0.34, 0.13 + bodyLift, -0.425], [0.37, 0.13 + bodyLift, -0.425], 0.012, 0.012, COLORS.gold, yaw, { metalness: 0.48 });
  }

  function drawHead(yaw, time, lift = 0, eyePose = null) {
    const N = (position, dimensions, color, options = {}) =>
      drawNeckEllipsoid([position[0], position[1] + lift, position[2]], dimensions, color, yaw, options);
    const H = (position, dimensions, color, options = {}) =>
      drawHeadEllipsoid([position[0], position[1] + lift, position[2]], dimensions, color, yaw, options);
    const C = (position, dimensions, color, options = {}) =>
      drawCranium([position[0], position[1] + lift, position[2]], dimensions, color, yaw, options);
    const S = (from, to, radiusStart, radiusEnd, color, options = {}) =>
      drawNeckSegment(
        [from[0], from[1] + lift, from[2]],
        [to[0], to[1] + lift, to[2]],
        radiusStart, radiusEnd, color, yaw, options
      );
    const HS = (from, to, radiusStart, radiusEnd, color, options = {}) =>
      drawHeadSegment(
        [from[0], from[1] + lift, from[2]],
        [to[0], to[1] + lift, to[2]],
        radiusStart, radiusEnd, color, yaw, options
      );
    const M = (color, options = {}) => drawMandible(color, yaw, lift, options);

    // PESCOÇO MASCULINO: volume cervical central, base mais larga e
    // transição orgânica para as clavículas e o trapézio. Tudo é procedural.
    N([0, 1.675, 0.002], [0.125, 0.165, 0.122], COLORS.skin, { metalness: 0.012 });
    N([0, 1.615, 0.018], [0.157, 0.082, 0.142], COLORS.skin, { metalness: 0.012 });
    N([0, 1.748, -0.004], [0.104, 0.090, 0.105], COLORS.skinLight, { metalness: 0.012 });
    N([0, 1.681, 0.094], [0.078, 0.117, 0.052], COLORS.skinLight, { metalness: 0.008 });
    N([0, 1.708, -0.092], [0.112, 0.116, 0.060], COLORS.skin, { metalness: 0.012 });
    N([0, 1.765, -0.101], [0.103, 0.078, 0.052], COLORS.skinLight, { metalness: 0.012 });

    // Esternocleidomastoideos discretos: saem da base anterior do pescoço e
    // sobem em direção à região mastoidea, sem parecer cabos ou cilindros soltos.
    S([-0.112, 1.804, -0.012], [-0.085, 1.626, 0.116], 0.022, 0.031, COLORS.skinLight, { metalness: 0.012 });
    S([ 0.112, 1.804, -0.012], [ 0.085, 1.626, 0.116], 0.022, 0.031, COLORS.skinLight, { metalness: 0.012 });

    // O trapézio conecta a nuca à cintura escapular; o volume se estreita
    // próximo ao crânio e se abre sobre a parte superior do tórax.
    S([-0.035, 1.775, -0.105], [-0.315, 1.565, -0.035], 0.025, 0.060, [0.45, 0.34, 0.28], { metalness: 0.015 });
    S([ 0.035, 1.775, -0.105], [ 0.315, 1.565, -0.035], 0.025, 0.060, [0.45, 0.34, 0.28], { metalness: 0.015 });

    // Faixa cervical/gorjal inferior discreta integra a pele à armadura do Tanker.
    N([0, 1.584, 0.018], [0.174, 0.034, 0.151], slotColor('neck', COLORS.armorDark), { metalness: 0.52 });
    S([-0.145, 1.594, 0.064], [0.145, 1.594, 0.064], 0.006, 0.006, COLORS.gold, { metalness: 0.62 });

    // CABEÇA TEMPORÁRIA MASCULINA — CRÂNIO CARECA E SEM ROSTO.
    // A abóbada passa a ser uma única malha lofted de perfil variável, com
    // largura parietal, laterais temporais e recuo occipital integrados. Isso
    // elimina as interseções de esferas e cria uma silhueta contínua sob luz.
    // A superfície frontal permanece lisa para que a face seja construída
    // somente em uma etapa posterior.
    C([0, 1.941, -0.018], [0.248, 0.290, 0.238], COLORS.skinLight, { metalness: 0.012 });

    // REVISÃO MULTI-ÂNGULO — só ficam aqui os volumes que de fato aparecem fora
    // da vista frontal. A silhueta occipital (perfil e 3/4) vem do próprio perfil
    // da malha craniana (cz/rz); volumes extras ali ficavam 100% enterrados na
    // malha e foram removidos (verificação: tests/magic-tanker-head-visibility).
    // Fossa temporal: preenche o vão entre órbita, zigoma e orelha no 3/4.
    for (const side of [-1, 1]) {
      H([side * 0.198, 1.900, 0.040], [0.052, 0.070, 0.068], COLORS.skin, { metalness: 0.010 });
    }
    // ORELHAS MASCULINAS PROCEDURAIS: pavilhão, hélice, anti-hélice, concha,
    // trago e lóbulo são volumes discretos. Ambos acompanham a transformação
    // craniana, mas permanecem encaixes independentes para futuros acessórios.
    // Z levemente posterior para a orelha sentar no meio do crânio em perfil.
    for (const side of [-1, 1]) {
      const earRotation = quatRoll(side * -0.055);
      H([side * 0.236, 1.861, -0.028], [0.044, 0.073, 0.032], COLORS.skin, { metalness: 0.010, rotation: earRotation });
      H([side * 0.244, 1.824, -0.012], [0.025, 0.026, 0.024], COLORS.skinLight, { metalness: 0.010 });

      // Hélice externa em arco contínuo, com espessura maior no topo e afinando
      // até o lóbulo. A geometria tubular evita a aparência de uma orelha oval lisa.
      const helix = [
        [side * 0.233, 1.905, -0.015],
        [side * 0.253, 1.897, -0.004],
        [side * 0.268, 1.879,  0.004],
        [side * 0.274, 1.855,  0.006],
        [side * 0.267, 1.833,  0.002],
        [side * 0.251, 1.821, -0.006]
      ];
      for (let index = 0; index < helix.length - 1; index++) {
        const radius = index < 2 ? 0.008 : index < 4 ? 0.007 : 0.0055;
        HS(helix[index], helix[index + 1], radius, radius * 0.88, COLORS.skinLight, { metalness: 0.008 });
      }

      // Concha e canal auditivo recebem sombra própria, sem criar um rosto.
      H([side * 0.254, 1.864, 0.002], [0.010, 0.034, 0.012], [0.405, 0.292, 0.224], { metalness: 0.006 });
      H([side * 0.250, 1.855, 0.012], [0.006, 0.010, 0.007], [0.29, 0.205, 0.16], { metalness: 0.004 });
      H([side * 0.242, 1.852, 0.014], [0.011, 0.018, 0.013], COLORS.skinLight, { metalness: 0.008 });

      // Anti-hélice: duas cristas internas menores que acompanham a cavidade.
      HS([side * 0.245, 1.886, 0.006], [side * 0.255, 1.871, 0.012], 0.0048, 0.0042, COLORS.skinLight);
      HS([side * 0.255, 1.871, 0.012], [side * 0.251, 1.850, 0.012], 0.0042, 0.0036, COLORS.skinLight);

      // Trago e antitrago discretos — legíveis em 3/4 e perfil.
      H([side * 0.228, 1.848, 0.018], [0.010, 0.014, 0.010], COLORS.skin, { metalness: 0.008 });
      H([side * 0.248, 1.835, 0.008], [0.008, 0.010, 0.008], COLORS.skinLight, { metalness: 0.006 });
    }

    // REGIÃO OCULAR MASCULINA: órbitas, globos, íris, pupilas e pálpebras.
    // Não são adicionados sobrancelhas, nariz ou boca nesta etapa. Os olhos
    // usam volumes rasos integrados à superfície frontal da malha craniana.
    const ocular = eyePose || sampleEyePose(time);
    const blink = clamp01(Number(ocular.blink) || 0);
    const eyeOpen = Math.max(0.045, 1 - blink * 0.965);
    const gazeX = Number(ocular.gazeX) || 0;
    const gazeY = Number(ocular.gazeY) || 0;
    const scleraColor = [0.86, 0.82, 0.74];
    const irisColor = [0.30, 0.185, 0.092];
    const irisRingColor = [0.145, 0.092, 0.052];
    const pupilColor = [0.028, 0.021, 0.017];
    const lidColor = COLORS.skinLight;
    const lidShadow = [0.39, 0.285, 0.225];

    for (const side of [-1, 1]) {
      const eyeX = side * 0.080;
      const eyeY = 1.878; // olhos elevados discretamente para melhorar a proporção facial
      // Sombra orbital discreta dá profundidade sem desenhar sobrancelhas.
      H([eyeX, eyeY, 0.199], [0.071, 0.043, 0.014], lidShadow, { metalness: 0.006 });
      H([eyeX, eyeY, 0.210], [0.055, 0.025 * eyeOpen, 0.013], scleraColor, { metalness: 0.004 });

      // Íris de tom castanho e pupila orientadas para a frente, com deslocamento
      // milimétrico do olhar para evitar a aparência de olhos totalmente fixos.
      H([eyeX + gazeX, eyeY + gazeY, 0.224], [0.0145, 0.015 * eyeOpen, 0.006], irisRingColor, { metalness: 0.012 });
      H([eyeX + gazeX, eyeY + gazeY, 0.228], [0.0118, 0.0128 * eyeOpen, 0.0045], irisColor, { metalness: 0.018 });
      H([eyeX + gazeX, eyeY + gazeY, 0.231], [0.0062, 0.0082 * eyeOpen, 0.0032], pupilColor, { metalness: 0.015 });
      H([eyeX + gazeX - side * 0.0032, eyeY + gazeY + 0.0042, 0.234], [0.0028, 0.0034 * eyeOpen, 0.0018], [0.98, 0.94, 0.82], { metalness: 0.02, emissive: 0.015 });

      // Pálpebras superior e inferior em arcos segmentados. Durante a piscada,
      // os arcos aproximam-se e a abertura do globo é comprimida suavemente.
      const upper = [], lower = [];
      const halfWidth = 0.055;
      for (let index = 0; index <= 8; index++) {
        const u = -1 + index * 0.25;
        const arch = Math.sqrt(Math.max(0, 1 - u * u));
        const x = eyeX + u * halfWidth;
        const z = 0.214 + arch * 0.008;
        const upperY = eyeY + arch * 0.0175 * (1 - blink) - blink * 0.0085;
        const lowerY = eyeY - arch * 0.0115 * (1 - blink) + blink * 0.0065;
        upper.push([x, upperY, z + 0.004]);
        lower.push([x, lowerY, z + 0.003]);
      }
      for (let index = 0; index < upper.length - 1; index++) {
        HS(upper[index], upper[index + 1], 0.0048, 0.0042, lidColor, { metalness: 0.006 });
        HS(lower[index], lower[index + 1], 0.0038, 0.0033, COLORS.skin, { metalness: 0.006 });
      }
      // Comissuras internas/externas sutis para fechar a silhueta da órbita.
      H([eyeX - 0.054, eyeY - 0.001, 0.219], [0.0065, 0.006, 0.005], COLORS.skin, { metalness: 0.006 });
      H([eyeX + 0.054, eyeY - 0.001, 0.219], [0.0065, 0.006, 0.005], COLORS.skin, { metalness: 0.006 });
    }

    // REGIÃO SUPRAORBITAL E SOBRANCELHAS: arcos masculinos discretos, com
    // volume ósseo integrado à testa e pelos procedurais curtos. Os olhos foram
    // elevados 0.012 unidades; as sobrancelhas acompanham a nova linha ocular.
    for (const side of [-1, 1]) {
      const brow = [];
      for (let index = 0; index <= 8; index++) {
        const u = -1 + index * 0.25;
        const arch = Math.sqrt(Math.max(0, 1 - u * u));
        brow.push([
          side * 0.080 + u * 0.060,
          1.925 + arch * 0.014 - Math.abs(u) * 0.003,
          0.205 + arch * 0.012
        ]);
      }
      // Crista supraorbital macia, sem criar uma testa excessivamente pesada.
      for (let index = 0; index < brow.length - 1; index++) {
        HS(brow[index], brow[index + 1], 0.0090, 0.0070, COLORS.skin, { metalness: 0.008 });
      }
      // Sobrancelha curta e de baixa espessura; mantém a leitura masculina sem
      // transformar a expressão em um olhar permanentemente franzido.
      const hairColor = [0.105, 0.073, 0.055];
      const browHair = brow.slice(1, 8).map((point, index) => [
        point[0], point[1] + 0.006 + Math.sin(index / 6 * Math.PI) * 0.002,
        point[2] + 0.006
      ]);
      for (let index = 0; index < browHair.length - 1; index++) {
        HS(browHair[index], browHair[index + 1], 0.0038, 0.0030, hairColor, { metalness: 0.002 });
      }
    }

    // NARIZ MASCULINO PROCEDURAL: ponte, dorso, ponta, asas e columela.
    // A construção usa volumes sobrepostos de forma controlada para criar uma
    // transição contínua entre a glabela e a ponta, sem avançar para a boca.
    // O dorso é estreito e reto, com leve convexidade no terço inferior.
    H([0, 1.906, 0.220], [0.024, 0.026, 0.022], COLORS.skinLight, { metalness: 0.008 }); // radix
    HS([0, 1.895, 0.228], [0, 1.824, 0.269], 0.019, 0.025, COLORS.skin, { metalness: 0.010 });
    H([0, 1.850, 0.258], [0.027, 0.061, 0.031], COLORS.skin, { metalness: 0.010 }); // dorso
    H([0, 1.801, 0.286], [0.035, 0.029, 0.031], COLORS.skinLight, { metalness: 0.010 }); // ponta
    // Perfil do dorso: leve convexidade inferior legível de lado (3/4 e 90°).
    H([0, 1.830, 0.272], [0.018, 0.028, 0.018], COLORS.skinLight, { metalness: 0.008 });
    for (const side of [-1, 1]) {
      // Cartilagens laterais afinam em direção às asas, mantendo a largura
      // proporcional ao espaço entre os olhos e sem invadir as órbitas.
      HS([side * 0.012, 1.868, 0.249], [side * 0.030, 1.813, 0.276], 0.012, 0.014, COLORS.skin, { metalness: 0.008 });
      H([side * 0.030, 1.792, 0.277], [0.018, 0.017, 0.021], COLORS.skin, { metalness: 0.008 }); // asa nasal
      H([side * 0.021, 1.781, 0.296], [0.009, 0.0045, 0.004], [0.30, 0.205, 0.165], { metalness: 0.002 }); // narina
      // Parede lateral da asa — evita o nariz “achatado” em perfil.
      H([side * 0.038, 1.788, 0.265], [0.012, 0.018, 0.016], COLORS.skin, { metalness: 0.008 });
    }
    H([0, 1.781, 0.291], [0.010, 0.018, 0.013], COLORS.skinLight, { metalness: 0.008 }); // columela
    // Base nasal inferior: legível de baixo (ângulo baixo) sem abrir a boca.
    H([0, 1.774, 0.278], [0.022, 0.010, 0.016], [0.42, 0.30, 0.24], { metalness: 0.004 });

    // REFINAMENTO DA MANDÍBULA — ramo, ângulo gonial e corpo mandibular.
    // A borda inferior é uma malha única varrida de um côndilo ao outro: o ramo
    // sobe junto à orelha, o ângulo gonial marca a mudança de direção e o corpo
    // avança até a linha média. A seção quase retangular cria um plano inferior
    // que recebe menos luz, o que desenha o contorno da mandíbula sem linhas.
    M(COLORS.skin, { metalness: 0.012 });

    for (const side of [-1, 1]) {
      // Músculo masseter: ventre alongado do arco zigomático ao ângulo gonial.
      // Fica pouco proeminente para a mandíbula parecer forte sem inchar a face.
      HS([side * 0.198, 1.806, 0.010], [side * 0.180, 1.742, 0.046], 0.020, 0.027, COLORS.skin, { metalness: 0.010 });
      // Plano de luz sobre o ventre do masseter, perto da borda anterior.
      // Pontos medidos sobre a superfície lateral real (0,0035 acima dela): antes
      // o plano ficava 0,02 enterrado no ramo e não aparecia em nenhum ângulo.
      HS([side * 0.2080, 1.790, 0.034], [side * 0.2005, 1.771, 0.045], 0.0080, 0.0095, COLORS.skinLight, { metalness: 0.008 });
      HS([side * 0.2005, 1.771, 0.045], [side * 0.1960, 1.752, 0.056], 0.0095, 0.0110, COLORS.skinLight, { metalness: 0.008 });
      // Transição retromandibular: funde o ramo ao lóbulo da orelha e ao pescoço.
      H([side * 0.204, 1.786, -0.026], [0.026, 0.044, 0.036], COLORS.skin, { metalness: 0.010 });
      // Realce discreto no ângulo gonial, onde a borda muda de direção.
      H([side * 0.176, 1.730, 0.046], [0.014, 0.016, 0.020], COLORS.skinLight, { metalness: 0.008 });
      // Plano lateral do ângulo gonial — silhueta de perfil e catch de luz no 3/4.
      H([side * 0.188, 1.735, 0.018], [0.018, 0.028, 0.032], COLORS.skin, { metalness: 0.010 });
      H([side * 0.195, 1.748, -0.010], [0.016, 0.030, 0.024], COLORS.skin, { metalness: 0.010 });
    }
    // Base perioral: volume que sustenta os lábios e prepara o sulco mentolabial.
    H([0, 1.742, 0.151], [0.087, 0.054, 0.064], COLORS.skinLight, { metalness: 0.010 });

    // QUEIXO E REGIÃO SUBMENTONIANA — protuberância mentoniana, sulco mentolabial
    // e plano sob o queixo até o pescoço. O mento fica alinhado ao lábio inferior
    // (leitura masculina firme, sem projeção exagerada) e se apoia na sínfise da
    // malha mandibular, que continua sendo a borda inferior do rosto.
    const chinShadow = [0.405, 0.275, 0.222];
    const submentalColor = [0.47, 0.345, 0.275];
    // Protuberância mentoniana central, levemente larga e achatada.
    H([0, 1.706, 0.178], [0.052, 0.034, 0.042], COLORS.skin, { metalness: 0.010 });
    // Mentalis: ventre baixo logo abaixo do lábio, empurra o sulco mentolabial.
    H([0, 1.724, 0.198], [0.040, 0.017, 0.020], COLORS.skinLight, { metalness: 0.008 });
    for (const side of [-1, 1]) {
      // Tubérculos mentonianos: dão ao queixo um plano frontal quase quadrado.
      H([side * 0.032, 1.700, 0.184], [0.026, 0.025, 0.026], COLORS.skin, { metalness: 0.010 });
      // Transição para o corpo mandibular, para o mento não parecer uma peça solta.
      H([side * 0.064, 1.704, 0.166], [0.030, 0.027, 0.032], COLORS.skin, { metalness: 0.010 });
      // Prega submandibular: leve volume sob a borda, onde a pele cai para o pescoço.
      H([side * 0.074, 1.684, 0.100], [0.030, 0.016, 0.044], submentalColor, { metalness: 0.006 });
    }
    // Sulco mentolabial: curva rasa, tonal, sob o lábio inferior.
    const mentolabial = [
      [-0.040, 1.731, 0.208], [-0.020, 1.728, 0.214],
      [ 0.000, 1.727, 0.216],
      [ 0.020, 1.728, 0.214], [ 0.040, 1.731, 0.208]
    ];
    for (let index = 0; index < mentolabial.length - 1; index++) {
      HS(mentolabial[index], mentolabial[index + 1], 0.0030, 0.0030, chinShadow, { metalness: 0.002 });
    }
    // Plano submentoniano: desce da borda inferior do queixo até o pescoço,
    // em tom um pouco mais escuro por receber menos luz.
    HS([0, 1.678, 0.168], [0, 1.660, 0.128], 0.016, 0.022, submentalColor, { metalness: 0.006 });
    H([0, 1.672, 0.136], [0.058, 0.014, 0.036], submentalColor, { metalness: 0.006 });
    // Underside multi-ângulo: fecha o ângulo cervicomentoniano em visão baixa
    // e de perfil, sem engrossar o pescoço de frente.
    H([0, 1.658, 0.095], [0.070, 0.018, 0.055], submentalColor, { metalness: 0.005 });
    for (const side of [-1, 1]) {
      H([side * 0.055, 1.662, 0.080], [0.036, 0.016, 0.048], submentalColor, { metalness: 0.005 });
      // Sombra sob o corpo mandibular (lê-se de baixo e de 3/4).
      HS([side * 0.120, 1.700, 0.090], [side * 0.090, 1.675, 0.050], 0.012, 0.016, [0.40, 0.29, 0.23], { metalness: 0.004 });
    }

    // REGIÃO MALAR MASCULINA — MAÇÃS DO ROSTO E TRANSIÇÃO ZIGOMÁTICA.
    // Os volumes acompanham a largura da face e fazem a transição entre a
    // órbita, a lateral do nariz e o corpo mandibular. A projeção é contida:
    // a intenção é dar planos faciais legíveis, não criar bochechas infladas.
    for (const side of [-1, 1]) {
      // Corpo da bochecha: volume amplo e baixo, com maior plenitude medial.
      H([side * 0.119, 1.817, 0.137], [0.073, 0.067, 0.054], COLORS.skin, { metalness: 0.010, rotation: quatRoll(side * 0.035) });
      // Plano malar: crista suave sob a pálpebra inferior, afinando em direção
      // à têmpora para evitar uma linha rígida ou aparência de peça sobreposta.
      // Os pontos (x, y, z, raio) foram medidos sobre a superfície real — sombra
      // orbital + corpo da bochecha — e assentam 0,0035 acima dela. Antes ficavam
      // 0,02 enterrados e não apareciam em nenhum ângulo.
      const malarCrest = [
        [0.055, 1.851, 0.2025, 0.0100], [0.085, 1.846, 0.2023, 0.0092], [0.113, 1.840, 0.1952, 0.0078],
        [0.135, 1.836, 0.1837, 0.0068], [0.151, 1.833, 0.1810, 0.0060]
      ];
      for (let index = 0; index < malarCrest.length - 1; index++) {
        const from = malarCrest[index], to = malarCrest[index + 1];
        HS([side * from[0], from[1], from[2]], [side * to[0], to[1], to[2]], from[3], to[3], COLORS.skinLight, { metalness: 0.008 });
      }
      // Sombra infraorbital discreta marca a mudança de plano sem desenhar
      // olheiras fortes nem envelhecer artificialmente o personagem. Corre logo
      // abaixo da crista (que antes a cobria por inteiro), sobre a superfície.
      const infraorbital = [
        [0.050, 1.836, 0.2067, 0.0028], [0.075, 1.832, 0.1989, 0.0026], [0.100, 1.828, 0.1886, 0.0024],
        [0.115, 1.825, 0.1898, 0.0022], [0.130, 1.822, 0.1895, 0.0020]
      ];
      for (let index = 0; index < infraorbital.length - 1; index++) {
        const from = infraorbital[index], to = infraorbital[index + 1];
        HS([side * from[0], from[1], from[2]], [side * to[0], to[1], to[2]], from[3], to[3], [0.48, 0.345, 0.285], { metalness: 0.002 });
      }
    }


    // TRANSIÇÃO NASOLABIAL — sulco e plano de sustentação da bochecha.
    // A curva nasce junto à asa nasal, acompanha a borda medial da bochecha
    // e perde intensidade antes da comissura. O sulco é tonal e muito raso:
    // não deve parecer uma ruga escura nem uma linha desenhada na superfície.
    const nasolabialShadow = [0.405, 0.275, 0.222];
    const nasolabialLight = [0.735, 0.545, 0.438];
    for (const side of [-1, 1]) {
      const fold = [
        [side * 0.035, 1.786, 0.258],
        [side * 0.044, 1.777, 0.248],
        [side * 0.052, 1.766, 0.237],
        [side * 0.060, 1.755, 0.225],
        [side * 0.067, 1.747, 0.214]
      ];
      for (let index = 0; index < fold.length - 1; index++) {
        const fade = index / (fold.length - 1);
        const radius = 0.0028 - fade * 0.0011;
        HS(fold[index], fold[index + 1], radius, radius * 0.72, nasolabialShadow, { metalness: 0.002 });
      }

      // Plano de transição lateral, ligeiramente mais claro que o sulco.
      // Mantém a leitura do volume mesmo em iluminação frontal suave.
      const transition = [
        [side * 0.045, 1.783, 0.253],
        [side * 0.055, 1.772, 0.242],
        [side * 0.064, 1.760, 0.229],
        [side * 0.073, 1.750, 0.216]
      ];
      for (let index = 0; index < transition.length - 1; index++) {
        const radius = 0.0030 - index * 0.00055;
        HS(transition[index], transition[index + 1], radius, radius * 0.75, nasolabialLight, { metalness: 0.003 });
      }

      // Pequeno volume de suporte na base da asa nasal, fundindo nariz e bochecha.
      H([side * 0.043, 1.785, 0.224], [0.018, 0.021, 0.018], COLORS.skin, {
        metalness: 0.006, rotation: quatRoll(side * 0.10)
      });
    }

    // REGIÃO PERIORAL MASCULINA — FILTRO, LÁBIOS E COMISSURAS.
    // A boca permanece neutra e fechada. Os volumes são baixos e acompanham
    // a curvatura frontal do rosto: não devem parecer uma peça colada à face.
    const philtrumColor = [0.69, 0.49, 0.39];
    const upperLipColor = [0.48, 0.292, 0.238];
    const lowerLipColor = [0.59, 0.365, 0.302];
    const mouthShadow = [0.205, 0.105, 0.082];

    // Duas colunas discretas do filtro descem da base do nariz e se dissipam
    // antes do arco do cupido, sem formar sulcos excessivamente marcados.
    HS([-0.010, 1.779, 0.258], [-0.018, 1.765, 0.226], 0.0048, 0.0034, philtrumColor, { metalness: 0.004 });
    HS([ 0.010, 1.779, 0.258], [ 0.018, 1.765, 0.226], 0.0048, 0.0034, philtrumColor, { metalness: 0.004 });
    H([0, 1.766, 0.222], [0.010, 0.006, 0.004], COLORS.skinLight, { metalness: 0.006 });

    // Linha de contato labial: uma curva curta, fina e quase fechada, com
    // pequena depressão central para separar os lábios sem abrir a boca.
    const mouthLine = [
      [-0.060, 1.756, 0.211], [-0.044, 1.758, 0.218],
      [-0.025, 1.760, 0.222], [-0.010, 1.758, 0.224],
      [ 0.000, 1.757, 0.225], [ 0.010, 1.758, 0.224],
      [ 0.025, 1.760, 0.222], [ 0.044, 1.758, 0.218],
      [ 0.060, 1.756, 0.211]
    ];
    for (let index = 0; index < mouthLine.length - 1; index++) {
      HS(mouthLine[index], mouthLine[index + 1], 0.0026, 0.0022, mouthShadow, { metalness: 0.002 });
    }

    // Lábio superior: arco do cupido muito sutil, com espessura maior no
    // centro e afinamento progressivo até as comissuras.
    const upperLip = [
      [-0.060, 1.757, 0.210], [-0.045, 1.765, 0.218],
      [-0.027, 1.768, 0.223], [-0.012, 1.764, 0.226],
      [ 0.000, 1.762, 0.227], [ 0.012, 1.764, 0.226],
      [ 0.027, 1.768, 0.223], [ 0.045, 1.765, 0.218],
      [ 0.060, 1.757, 0.210]
    ];
    for (let index = 0; index < upperLip.length - 1; index++) {
      const radius = index === 3 || index === 4 ? 0.0062 : 0.0048;
      HS(upperLip[index], upperLip[index + 1], radius, radius * 0.92, upperLipColor, { metalness: 0.004 });
    }

    // Lábio inferior: volume mais cheio no centro e borda inferior suavizada.
    const lowerLip = [
      [-0.058, 1.755, 0.211], [-0.043, 1.749, 0.218],
      [-0.024, 1.745, 0.224], [ 0.000, 1.744, 0.227],
      [ 0.024, 1.745, 0.224], [ 0.043, 1.749, 0.218],
      [ 0.058, 1.755, 0.211]
    ];
    for (let index = 0; index < lowerLip.length - 1; index++) {
      const radius = index >= 2 && index <= 3 ? 0.0070 : 0.0048;
      HS(lowerLip[index], lowerLip[index + 1], radius, radius * 0.92, lowerLipColor, { metalness: 0.004 });
    }

    // Comissuras discretas e transição para a pele ao redor da boca.
    for (const side of [-1, 1]) {
      H([side * 0.060, 1.756, 0.210], [0.006, 0.006, 0.004], [0.39, 0.245, 0.198], { metalness: 0.002 });
      H([side * 0.052, 1.765, 0.205], [0.010, 0.009, 0.006], COLORS.skin, { metalness: 0.006 });
    }
  }

  function drawSword(yaw, wrist, attackPose, time, shoulderPose = null) {
    const segment = shoulderPose
      ? (from, to, r0, r1, color, options = {}) => drawShoulderSegment(from, to, r0, r1, color, yaw, shoulderPose, options)
      : (from, to, r0, r1, color, options = {}) => drawSegment(from, to, r0, r1, color, yaw, options);
    const ellipsoid = shoulderPose
      ? (position, dimensions, color, options = {}) => drawShoulderEllipsoid(position, dimensions, color, yaw, shoulderPose, options)
      : (position, dimensions, color, options = {}) => drawEllipsoid(position, dimensions, color, yaw, options);
    const weaponAngle = Number(attackPose?.weaponAngle) || 0;
    const weaponReach = Math.max(0.42, Math.min(0.88, 0.58 + (Number(attackPose?.weaponReach) || 0) * 0.006));
    const lean = Math.sin(weaponAngle) * 0.16;
    const base = [wrist[0] + 0.035, wrist[1] + 0.02, wrist[2] + 0.06];
    const guard = [base[0] + 0.055, base[1] + 0.08, base[2] + 0.045];
    const tip = [guard[0] + 0.15 + lean, guard[1] + weaponReach, guard[2] + 0.025];
    segment(base, guard, 0.027, 0.027, COLORS.gold, { metalness: 0.48 });
    segment([guard[0] - 0.115, guard[1], guard[2]], [guard[0] + 0.115, guard[1], guard[2]], 0.027, 0.027, COLORS.goldLight, { metalness: 0.58 });
    segment(guard, tip, 0.072, 0.006, slotColor('mainHand', COLORS.steel), { metalness: 0.86, emissive: 0.015 + Math.max(0, Number(attackPose?.trailAlpha) || 0) * 0.025 });
    segment([guard[0] + 0.015, guard[1] + 0.055, guard[2] + 0.018], [tip[0] - 0.018, tip[1] - 0.05, tip[2] + 0.012], 0.009, 0.002, [0.93, 0.95, 0.91], { metalness: 0.9 });
    ellipsoid([base[0], base[1], base[2] + 0.01], [0.045, 0.046, 0.04], COLORS.gold, { metalness: 0.5 });
  }

  function drawPotion(yaw, wrist, progress, kind, shoulderPose = null) {
    const ellipsoid = shoulderPose
      ? (position, dimensions, color, options = {}) => drawShoulderEllipsoid(position, dimensions, color, yaw, shoulderPose, options)
      : (position, dimensions, color, options = {}) => drawEllipsoid(position, dimensions, color, yaw, options);
    const segment = shoulderPose
      ? (from, to, r0, r1, color, options = {}) => drawShoulderSegment(from, to, r0, r1, color, yaw, shoulderPose, options)
      : (from, to, r0, r1, color, options = {}) => drawSegment(from, to, r0, r1, color, yaw, options);
    const tint = kind === 'potion' ? [0.78, 0.40, 0.18] : COLORS.potion;
    const lift = Math.sin(Math.max(0, Math.min(1, progress)) * Math.PI) * 0.09;
    const center = [wrist[0] - 0.03, wrist[1] + 0.12 + lift, wrist[2] + 0.10];
    ellipsoid(center, [0.085, 0.12, 0.07], tint, { metalness: 0.18, emissive: 0.035 });
    segment([center[0], center[1] + 0.10, center[2]], [center[0], center[1] + 0.15, center[2]], 0.032, 0.032, COLORS.goldLight, { metalness: 0.42 });
  }

  const clamp01 = value => Math.max(0, Math.min(1, value));
  const smooth01 = value => {
    const t = clamp01(value);
    return t * t * (3 - 2 * t);
  };
  const smoother01 = value => {
    const t = clamp01(value);
    return t * t * t * (t * (t * 6 - 15) + 10);
  };
  // Onda de locomoção com harmônico fraco: menos pistão, mais fluido.
  const fluidWave = (angle, lag = 0) => {
    const a = (Number(angle) || 0) - lag;
    return Math.sin(a) * 0.90 + Math.sin(a * 2) * 0.10;
  };
  const wrap01 = value => ((value % 1) + 1) % 1;

  const lerp = (from, to, amount) => from + (to - from) * amount;

  // Curva cúbica Hermite com tangentes centrais: preserva velocidade entre
  // marcos e evita a sensação de articulação mecânica de easing por trecho.
  function sampleFootCurve(progress, keys) {
    const t = clamp01(progress);
    if (t <= keys[0][0]) return keys[0][1];
    if (t >= keys[keys.length - 1][0]) return keys[keys.length - 1][1];
    let index = 0;
    while (index < keys.length - 2 && t > keys[index + 1][0]) index++;
    const [x0, y0] = keys[index];
    const [x1, y1] = keys[index + 1];
    const dx = x1 - x0;
    const slope0 = index === 0
      ? (y1 - y0) / dx
      : (keys[index + 1][1] - keys[index - 1][1]) / (keys[index + 1][0] - keys[index - 1][0]);
    const slope1 = index + 1 === keys.length - 1
      ? (y1 - y0) / dx
      : (keys[index + 2][1] - keys[index][1]) / (keys[index + 2][0] - keys[index][0]);
    const u = (t - x0) / dx;
    const u2 = u * u;
    const u3 = u2 * u;
    const value = (2 * u3 - 3 * u2 + 1) * y0 +
      (u3 - 2 * u2 + u) * dx * slope0 +
      (-2 * u3 + 3 * u2) * y1 +
      (u3 - u2) * dx * slope1;
    return Math.max(Math.min(y0, y1), Math.min(Math.max(y0, y1), value));
  }

  // A bota possui duas zonas de sola articuladas: retropé e antepé. O ponto
  // do tornozelo sobe apenas o necessário para que a superfície de contato
  // continue tangente ao chão durante o rocker do calcanhar e a impulsão.
  function footGroundAnchorHeight(footPitch, toeFlex = 0) {
    const c = Math.cos(footPitch);
    const s = Math.sin(footPitch);
    const rearCenterY = -0.086 * c - 0.055 * s;
    const rearSupport = Math.hypot(0.028 * c, 0.176 * s);
    const rearLowest = rearCenterY - rearSupport;

    const hingeY = -0.018;
    const hingeZ = 0.184;
    const toeLocalY = -0.086 - hingeY;
    const toeLocalZ = 0.268 - hingeZ;
    const toeY = hingeY + toeLocalY * Math.cos(toeFlex) - toeLocalZ * Math.sin(toeFlex);
    const toeZ = hingeZ + toeLocalY * Math.sin(toeFlex) + toeLocalZ * Math.cos(toeFlex);
    const toeCenterY = toeY * c - toeZ * s;
    const toeAngle = footPitch + toeFlex;
    const toeSupport = Math.hypot(0.026 * Math.cos(toeAngle), 0.123 * Math.sin(toeAngle));
    const toeLowest = toeCenterY - toeSupport;
    return Math.max(0.112, -Math.min(rearLowest, toeLowest) + 0.004);
  }

  // Perfil articular dos pés, independente da posição da perna. Caminhada usa
  // heel-strike -> pé plano -> heel-rise -> toe-off; corrida usa aterrissagem
  // no mediopé, apoio mais curto e impulsão mais agressiva.
  function sampleFootPose(progress, runBlend = 0) {
    const amount = normalizeRunBlend(runBlend);
    const stanceRatio = lerp(LEG_GAIT.walk.stanceRatio, LEG_GAIT.run.stanceRatio, amount);
    const phase = wrap01(Number(progress) || 0);
    const inStance = phase < stanceRatio;
    const localProgress = inStance
      ? phase / stanceRatio
      : (phase - stanceRatio) / (1 - stanceRatio);

    // Heel-roll mais flutuante: contato menos plantado, transição longa para
    // sola plana e subida suave do calcanhar antes do toe-off.
    const walkStancePitch = [
      [0, -0.105], [0.16, -0.055], [0.38, -0.012],
      [0.62, 0.004], [0.82, 0.062], [1, 0.175]
    ];
    const runStancePitch = [
      [0, 0.055], [0.13, 0.025], [0.34, 0.020],
      [0.65, 0.075], [0.86, 0.19], [1, 0.285]
    ];
    // Balanço com preparação de calcanhar mais leve (menos “pancada” no retorno).
    const walkSwingPitch = [
      [0, 0.175], [0.14, 0.025], [0.36, -0.085],
      [0.74, -0.095], [1, -0.105]
    ];
    const runSwingPitch = [
      [0, 0.285], [0.10, 0.045], [0.28, -0.185],
      [0.70, -0.145], [1, 0.055]
    ];
    const walkStanceToe = [[0, 0], [0.40, -0.008], [0.74, 0.028], [1, 0.100]];
    const runStanceToe = [[0, 0], [0.34, -0.01], [0.72, 0.07], [1, 0.16]];
    const walkSwingToe = [[0, 0.100], [0.18, -0.045], [0.70, -0.040], [1, 0]];
    const runSwingToe = [[0, 0.16], [0.14, -0.105], [0.68, -0.07], [1, 0]];

    const walkPitch = sampleFootCurve(localProgress, inStance ? walkStancePitch : walkSwingPitch);
    const runPitch = sampleFootCurve(localProgress, inStance ? runStancePitch : runSwingPitch);
    const walkToe = sampleFootCurve(localProgress, inStance ? walkStanceToe : walkSwingToe);
    const runToe = sampleFootCurve(localProgress, inStance ? runStanceToe : runSwingToe);
    const pitch = lerp(walkPitch, runPitch, amount);
    const toeFlex = lerp(walkToe, runToe, amount);
    const swingProgress = inStance ? 0 : localProgress;
    const stanceProgress = inStance ? localProgress : 0;
    const footLift = inStance
      ? 0
      : Math.sin(Math.PI * smoother01(swingProgress)) * lerp(LEG_GAIT.walk.footLift, LEG_GAIT.run.footLift, amount);
    // Rocker atrasado na caminhada: o calcanhar “paira” mais antes de transferir ao antepé.
    const rocker = inStance
      ? smooth01((stanceProgress - lerp(0.18, 0.025, amount)) / lerp(0.78, 0.78, amount))
      : 0;
    const phaseName = inStance
      ? (stanceProgress < lerp(0.14, 0.10, amount)
        ? (amount > 0.5 ? 'midfoot-load' : 'heel-roll')
        : stanceProgress < 0.68 ? 'mid-stance' : 'toe-off')
      : (swingProgress < 0.16 ? 'toe-clearance' : swingProgress < 0.78 ? 'mid-swing' : 'terminal-swing');
    // Física de impacto do pé:
    // 1) ataque rápido no contato (spike)
    // 2) absorção (decai enquanto a carga se espalha pelo apoio)
    // Caminhada: spike mais longo e suave (heel-roll). Corrida: spike curto e forte (midfoot).
    // Caminhada: janela de impacto mais larga e ganho menor = calcanhar flutuante.
    // Corrida: permanece mais seca no mediopé.
    const impactWindow = lerp(0.28, 0.11, amount);
    const absorbWindow = lerp(0.48, 0.28, amount);
    let impactSpike = 0;
    let absorbPulse = 0;
    if (inStance) {
      const attack = clamp01(stanceProgress / Math.max(0.0001, impactWindow));
      impactSpike = Math.sin(Math.PI * Math.min(1, attack));
      const absorbT = clamp01(stanceProgress / Math.max(0.0001, absorbWindow));
      absorbPulse = Math.sin(Math.PI * absorbT) * (1 - smooth01((stanceProgress - absorbWindow * 0.55) / (absorbWindow * 0.45)));
    }
    const impactGain = lerp(0.48, 1.12, amount);
    const landingPulse = Math.max(0, impactSpike * impactGain);
    const absorptionPulse = Math.max(0, absorbPulse * lerp(0.42, 0.92, amount));
    // Compressão articular breve no contato: caminhada cede menos (mais flutuante).
    const impactPitchBias = inStance
      ? -landingPulse * lerp(0.010, 0.030, amount) * (amount > 0.5 ? 0.55 : 0.72)
      : 0;
    const impactToeBias = inStance
      ? landingPulse * lerp(0.004, 0.016, amount) * (amount > 0.5 ? 1 : 0.28)
      : 0;
    const resolvedPitch = pitch + impactPitchBias;
    const resolvedToe = toeFlex + impactToeBias;
    const lateralRoll = inStance
      ? Math.sin(stanceProgress * Math.PI) * lerp(0.018, 0.028, amount) + landingPulse * lerp(0.004, 0.010, amount)
      : Math.sin(Math.PI * swingProgress) * 0.007;

    return Object.freeze({
      progress: phase,
      stanceProgress,
      swingProgress,
      inStance,
      phaseName,
      pitch: resolvedPitch,
      toeFlex: resolvedToe,
      lift: footLift,
      rocker,
      lateralRoll,
      landingPulse,
      absorptionPulse,
      impactSpike: Math.max(0, impactSpike),
      ankleHeight: footGroundAnchorHeight(resolvedPitch, resolvedToe),
      runBlend: amount
    });
  }
  const normalizeRunBlend = value => {
    if (typeof value === 'number' && Number.isFinite(value)) return clamp01(value);
    return value ? 1 : 0;
  };

  // Combina o pedido de corrida (runBlend) com o compromisso de sprint
  // (sprintBlend, após ~1 s de Shift). 0 = walk, JOG_AMOUNT = pré-corrida, 1 = plena.
  function locomotionAmount(runBlend = 0, sprintBlend = 0) {
    const run = normalizeRunBlend(runBlend);
    const sprint = clamp01(Number(sprintBlend) || 0);
    return run * (JOG_AMOUNT + (1 - JOG_AMOUNT) * sprint);
  }

  function lerpGaitParams(a, b, t) {
    const amount = clamp01(t);
    return {
      baseSpeed: lerp(a.baseSpeed, b.baseSpeed, amount),
      cycleDistance: lerp(a.cycleDistance, b.cycleDistance, amount),
      stanceRatio: lerp(a.stanceRatio, b.stanceRatio, amount),
      footLift: lerp(a.footLift, b.footLift, amount),
      minStrideScale: lerp(a.minStrideScale, b.minStrideScale, amount),
      maxStrideScale: lerp(a.maxStrideScale, b.maxStrideScale, amount)
    };
  }

  function gaitProfile(runBlend = 0, sprintBlend = undefined) {
    // Sem sprintBlend explícito, runBlend 0..1 cobre walk→sprint (API legada).
    // Com sprintBlend, runBlend é o pedido de corrida e sprintBlend o compromisso.
    const amount = sprintBlend === undefined
      ? normalizeRunBlend(runBlend)
      : locomotionAmount(runBlend, sprintBlend);
    const walk = LEG_GAIT.walk;
    const jog = LEG_GAIT.jog;
    const run = LEG_GAIT.run;
    let params;
    if (amount <= JOG_AMOUNT) {
      params = lerpGaitParams(walk, jog, amount / JOG_AMOUNT);
    } else {
      params = lerpGaitParams(jog, run, (amount - JOG_AMOUNT) / (1 - JOG_AMOUNT));
    }
    return {
      amount,
      stage: amount < 0.08 ? 'walk' : amount < JOG_AMOUNT + 0.04 ? 'jog' : 'run',
      ...params
    };
  }

  // Postura de corrida com inclinação a partir do quadril. A fase de voo
  // cresce do jog para o sprint: na corrida plena os dois pés saem do chão
  // por mais tempo e o centro de massa sobe com cada impulsão.
  function sampleRunPose(runBlend = 0, phase = 0, sprintBlend = undefined) {
    const amount = sprintBlend === undefined
      ? normalizeRunBlend(runBlend)
      : locomotionAmount(runBlend, sprintBlend);
    const profile = gaitProfile(amount);
    const cycle = wrap01((Number(phase) || 0) / (Math.PI * 2));
    let flightPulse = 0;
    const flightWindow = (start, end) => {
      if (cycle < start || cycle > end) return 0;
      const progress = (cycle - start) / Math.max(0.0001, end - start);
      return Math.sin(Math.PI * progress);
    };
    flightPulse = Math.max(
      flightWindow(profile.stanceRatio, 0.5),
      flightWindow(0.5 + profile.stanceRatio, 1)
    );
    // Sprint amplifica voo, inclinação e balanço dos braços além do simples lerp linear.
    const sprintBoost = clamp01((amount - JOG_AMOUNT) / Math.max(0.0001, 1 - JOG_AMOUNT));
    const flightGain = 1 + sprintBoost * 0.55;
    // Inclinação atlética moderada — evita o efeito "tartaruga" (tronco curvado
    // demais com cabeça baixa). O avanço vem do quadril, peito aberto.
    const leanGain = 0.15 + sprintBoost * 0.07;
    const bounceGain = 0.026 + sprintBoost * 0.022;
    return Object.freeze({
      runBlend: amount,
      sprintBlend: clamp01(Number(sprintBlend) || 0),
      stage: profile.stage,
      forwardLean: amount * leanGain,
      lateralRoll: Math.sin(Number(phase) || 0) * lerp(0.018, 0.030, amount) * amount,
      // Cabeça estabiliza o olhar (compensa o lean do tronco).
      headLean: amount * lerp(0.10, 0.13, sprintBoost),
      // Amplitude generosa de braço; o alcance para frente é reforçado no desenho.
      armSwing: lerp(0.30, lerp(0.48, 0.58, sprintBoost), amount),
      flightPulse: flightPulse * flightGain,
      rootBounce: flightPulse * bounceGain * amount
    });
  }

  // Estima a carga de apoio de cada pé ao longo do ciclo. A entrada é suave
  // no contato e a saída desacelera antes do toe-off, evitando que a pelve
  // troque de lado como um pêndulo mecânico.
  // loadIn mais rápido = impacto legível; platô no meio; loadOut suave no toe-off.
  function sampleSupportLoad(progress, stanceRatio, runBlend = 0) {
    const phase = wrap01(progress);
    if (phase >= stanceRatio) return 0;
    const amount = normalizeRunBlend(runBlend);
    const stance = phase / Math.max(0.0001, stanceRatio);
    // Corrida carrega mais rápido (midfoot); caminhada espalha no heel-roll.
    const loadInWidth = lerp(0.26, 0.12, amount);
    const loadOutStart = lerp(0.66, 0.60, amount);
    const loadOutWidth = lerp(0.34, 0.40, amount);
    const loadIn = smooth01(stance / Math.max(0.0001, loadInWidth));
    // Pico de impacto: caminhada quase sem bump; corrida mantém o pico seco.
    const impactBump = Math.sin(Math.PI * clamp01(stance / (loadInWidth * 1.15))) *
      lerp(0.035, 0.16, amount) * (1 - smooth01((stance - loadInWidth) / 0.14));
    const loadOut = 1 - smooth01((stance - loadOutStart) / Math.max(0.0001, loadOutWidth));
    return clamp01(loadIn * loadOut + impactBump * loadOut);
  }

  // Pulso de impacto vertical do corpo a partir do contato dos pés.
  function sampleFootImpact(phase, runBlend = 0) {
    const amount = normalizeRunBlend(runBlend);
    const cycle = wrap01((Number(phase) || 0) / (Math.PI * 2));
    const stanceRatio = lerp(LEG_GAIT.walk.stanceRatio, LEG_GAIT.run.stanceRatio, amount);
    const pulseAt = progress => {
      const foot = sampleFootPose(progress, amount);
      return {
        landing: foot.landingPulse,
        absorb: foot.absorptionPulse || 0
      };
    };
    const left = pulseAt(cycle);
    const right = pulseAt(wrap01(cycle + 0.5));
    const landing = Math.max(left.landing, right.landing);
    const absorb = Math.max(left.absorb, right.absorb);
    // Queda do centro de massa no contato + leve recuperação elástica.
    // Dip reduzido na caminhada = sensação mais flutuante do calcanhar.
    const dip = landing * lerp(0.006, 0.017, amount) + absorb * lerp(0.0025, 0.0075, amount);
    const rebound = absorb * (1 - landing) * lerp(0.003, 0.0045, amount);
    return Object.freeze({
      landing,
      absorb,
      dip: Math.max(0, dip),
      rebound: Math.max(0, rebound),
      net: dip - rebound,
      runBlend: amount
    });
  }

  // Movimento independente da pelve: transferência de peso lateral sobre a
  // perna de apoio, queda controlada do lado em balanço, rotação axial e
  // pequenos ajustes sagitais. O quadril lidera a locomoção; o tórax compensa.
  function samplePelvisPose(phase, runBlend = 0, movementBlend = 1) {
    const amount = normalizeRunBlend(runBlend);
    const motion = clamp01(Number(movementBlend) || 0);
    const angle = Number(phase) || 0;
    const cycle = wrap01(angle / (Math.PI * 2));
    const stanceRatio = lerp(LEG_GAIT.walk.stanceRatio, LEG_GAIT.run.stanceRatio, amount);
    const leftSupport = sampleSupportLoad(cycle, stanceRatio, amount);
    const rightSupport = sampleSupportLoad(wrap01(cycle + 0.5), stanceRatio, amount);
    const totalSupport = leftSupport + rightSupport;
    const supportBalance = totalSupport > 0.0001
      ? (rightSupport - leftSupport) / totalSupport
      : 0;
    const footImpact = sampleFootImpact(angle, amount);

    const lateralAmplitude = lerp(0.022, 0.034, amount);
    const lateralShift = supportBalance * lateralAmplitude * motion;
    const sideTilt = (
      supportBalance * lerp(0.024, 0.038, amount) +
      Math.sin(angle * 2 - 0.35) * lerp(0.003, 0.006, amount)
    ) * motion;
    const axialTwist = (Math.sin(angle) * 0.94 + Math.sin(angle * 2) * 0.06) * lerp(0.028, 0.055, amount) * motion;
    const forwardTilt = (
      amount * 0.022 + Math.sin(angle * 2 + 0.25) * lerp(0.006, 0.012, amount)
    ) * motion;
    // Vertical: oscilação de passada + afundamento no impacto + leve rebound.
    const verticalShift = (
      Math.cos(angle * 2 + 0.35) * lerp(0.0035, 0.0055, amount) +
      Math.max(0, Math.sin(angle * 2 - 0.3)) * amount * 0.0035 -
      footImpact.net * 0.85
    ) * motion;
    const forwardShift = Math.sin(angle) * lerp(0.004, 0.011, amount) * motion;

    const quaternion = quatMultiply(
      quatYaw(axialTwist),
      quatMultiply(quatRoll(sideTilt), quatPitch(forwardTilt))
    );
    const translation = [lateralShift, verticalShift, forwardShift];
    return Object.freeze({
      phase: cycle,
      runBlend: amount,
      movementBlend: motion,
      stanceRatio,
      leftSupport,
      rightSupport,
      supportBalance,
      lateralShift,
      verticalShift,
      forwardShift,
      axialTwist,
      sideTilt,
      forwardTilt,
      quaternion: Object.freeze(quaternion),
      translation: Object.freeze(translation)
    });
  }

  // Perfil anatômico masculino inicial. A malha continua vestida e integrada
  // à roupa/armadura; a deformação é secundária e pequena, não um balanço
  // independente. A variação feminina ficará para uma etapa futura própria.
  const MASCULINE_GLUTE_PROFILE = Object.freeze({
    walkCompression: 0.025,
    runCompression: 0.034,
    walkDepth: 0.018,
    runDepth: 0.026,
    walkRoll: 0.009,
    runRoll: 0.013,
    walkPitch: 0.023,
    runPitch: 0.031
  });

  function sampleGluteHemisphere(progress, side, amount, movementBlend, stanceRatio) {
    const phase = wrap01(progress);
    const inStance = phase < stanceRatio;
    const stanceProgress = inStance ? phase / Math.max(0.0001, stanceRatio) : 0;
    const swingProgress = inStance ? 0 : (phase - stanceRatio) / Math.max(0.0001, 1 - stanceRatio);
    const support = sampleSupportLoad(phase, stanceRatio);
    // Pulso de contato começa em zero no heel/midfoot-strike, cresce durante
    // a absorção e desaparece antes do fim do apoio para fechar o ciclo sem pop.
    const landing = inStance ? Math.sin(Math.PI * smooth01(stanceProgress / 0.16)) : 0;
    // A força de impulsão é uma janela dentro do apoio: cresce no meio tardio
    // e já retorna a zero no toe-off, evitando descontinuidade na troca de fase.
    const propulsion = inStance
      ? smooth01((stanceProgress - 0.52) / 0.18) * (1 - smooth01((stanceProgress - 0.84) / 0.16))
      : 0;
    const swingRecovery = inStance ? 0 : Math.sin(Math.PI * smooth01(swingProgress));
    const engaged = clamp01(support * 0.58 + propulsion * 0.42 + landing * 0.08);
    const profile = MASCULINE_GLUTE_PROFILE;

    // A musculatura do lado em apoio firma o quadril; a perna livre relaxa e
    // acompanha a extensão/flexão sem criar dois movimentos iguais e mecânicos.
    const compression = support * lerp(profile.walkCompression, profile.runCompression, amount) + landing * 0.006;
    const widthScale = 1 + movementBlend * (engaged * 0.018 - swingRecovery * 0.003);
    const heightScale = 1 - movementBlend * compression + movementBlend * propulsion * 0.008;
    const depthScale = 1 + movementBlend * (
      engaged * lerp(profile.walkDepth, profile.runDepth, amount) - swingRecovery * 0.006
    );
    const verticalOffset = movementBlend * (
      -support * 0.0022 - landing * 0.0008 + propulsion * 0.0015 + swingRecovery * 0.0018
    );
    const posteriorOffset = movementBlend * (
      -propulsion * lerp(0.0030, 0.0045, amount) + swingRecovery * 0.0022
    );
    const lateralOffset = movementBlend * side * (support * 0.0012 + swingRecovery * 0.0006);
    const pitch = movementBlend * (
      propulsion * lerp(profile.walkPitch, profile.runPitch, amount) -
      swingRecovery * lerp(0.008, 0.012, amount)
    );
    const roll = movementBlend * side * (
      support * lerp(profile.walkRoll, profile.runRoll, amount) + swingRecovery * 0.0035
    );

    return Object.freeze({
      support,
      landing,
      propulsion,
      swingRecovery,
      engaged,
      compression,
      widthScale,
      heightScale,
      depthScale,
      verticalOffset,
      posteriorOffset,
      lateralOffset,
      pitch,
      roll
    });
  }

  // As duas metades são espelhadas pela fase real das pernas (180°), não por
  // um relógio separado. Isso mantém a resposta muscular alinhada ao apoio.
  function sampleGlutePose(phase, runBlend = 0, movementBlend = 1) {
    const amount = normalizeRunBlend(runBlend);
    const motion = clamp01(Number(movementBlend) || 0);
    const angle = Number(phase) || 0;
    const cycle = wrap01(angle / (Math.PI * 2));
    const stanceRatio = lerp(LEG_GAIT.walk.stanceRatio, LEG_GAIT.run.stanceRatio, amount);
    const left = sampleGluteHemisphere(cycle, -1, amount, motion, stanceRatio);
    const right = sampleGluteHemisphere(wrap01(cycle + 0.5), 1, amount, motion, stanceRatio);
    return Object.freeze({
      phase: cycle,
      runBlend: amount,
      movementBlend: motion,
      left,
      right
    });
  }

  // O abdômen recebe a onda de movimento que sobe da pelve para a caixa
  // torácica: absorve o contato, firma o core no apoio e libera a extensão na
  // impulsão. O atraso é pequeno e contínuo para evitar uma rotação em bloco.
  function sampleAbdomenPose(phase, runBlend = 0, movementBlend = 1, time = 0, pelvisPose = null) {
    const amount = normalizeRunBlend(runBlend);
    const motion = clamp01(Number(movementBlend) || 0);
    const angle = Number(phase) || 0;
    const cycle = wrap01(angle / (Math.PI * 2));
    const stanceRatio = lerp(LEG_GAIT.walk.stanceRatio, LEG_GAIT.run.stanceRatio, amount);
    const leftSupport = sampleSupportLoad(cycle, stanceRatio);
    const rightCycle = wrap01(cycle + 0.5);
    const rightSupport = sampleSupportLoad(rightCycle, stanceRatio);
    const supportTotal = leftSupport + rightSupport;
    const supportBalance = supportTotal > 0.0001
      ? (rightSupport - leftSupport) / supportTotal
      : 0;

    const phaseInStance = cycle < stanceRatio ? cycle / Math.max(0.0001, stanceRatio) : 0;
    const rightPhaseInStance = rightCycle < stanceRatio ? rightCycle / Math.max(0.0001, stanceRatio) : 0;
    const leftImpact = cycle < stanceRatio
      ? Math.sin(Math.PI * smooth01(phaseInStance / 0.17))
      : 0;
    const rightImpact = rightCycle < stanceRatio
      ? Math.sin(Math.PI * smooth01(rightPhaseInStance / 0.17))
      : 0;
    const impact = Math.max(leftImpact, rightImpact);

    const pushWindow = progress => progress < stanceRatio
      ? smooth01((progress / Math.max(0.0001, stanceRatio) - 0.48) / 0.19) *
        (1 - smooth01((progress / Math.max(0.0001, stanceRatio) - 0.86) / 0.14))
      : 0;
    const leftPush = pushWindow(cycle);
    const rightPush = pushWindow(rightCycle);
    const propulsion = Math.max(leftPush, rightPush);
    const peakLoad = Math.max(leftSupport, rightSupport);
    const pelvis = pelvisPose || samplePelvisPose(angle, amount, motion);
    const runPose = sampleRunPose(amount, angle);
    const flightPulse = runPose.flightPulse;

    // O core aumenta a firmeza no contato e na propulsão, mas relaxa no voo.
    const brace = clamp01(motion * (
      peakLoad * 0.62 + impact * 0.16 + propulsion * 0.24 - flightPulse * 0.08
    ));
    const breathingRate = lerp(0.00155, 0.0025, amount);
    const breathingAmplitude = lerp(0.0052, 0.0028, amount);
    const breath = Math.sin((Number(time) || 0) * breathingRate) * breathingAmplitude;
    const inhale = (Math.sin((Number(time) || 0) * breathingRate - 0.35) + 1) * 0.5;

    // Flexão frontal com pequena defasagem em relação à pelve: o quadril
    // lidera e o core transmite a força para o tórax sem parecer uma dobradiça.
    const strideWave = fluidWave(angle * 2, 0.24);
    const forwardFlex = motion * (
      amount * 0.020 +
      brace * lerp(0.0065, 0.014, amount) +
      propulsion * lerp(0.0018, 0.0048, amount) +
      strideWave * lerp(0.0016, 0.0042, amount)
    );
    const lateralBend = motion * (
      -pelvis.sideTilt * 0.31 -
      supportBalance * lerp(0.0065, 0.0115, amount) +
      Math.sin(angle * 2 + 0.42) * lerp(0.0018, 0.0036, amount)
    );
    const axialCounterRotation = motion * (
      -pelvis.axialTwist * 0.42 +
      fluidWave(angle, 0.34) * lerp(0.006, 0.016, amount)
    );

    // A parede abdominal cede pouco na carga e recupera antes da impulsão.
    // O pulso vertical acompanha a transferência de peso sem criar um bounce
    // separado do movimento do corpo inteiro.
    const verticalCompression = motion * (
      -brace * lerp(0.0038, 0.0072, amount) +
      propulsion * lerp(0.0007, 0.0018, amount) +
      flightPulse * amount * 0.0012
    );
    const widthScale = 1 + breath * 0.18 - brace * 0.0048;
    const heightScale = 1 + breath * 0.11 - brace * lerp(0.009, 0.018, amount);
    const depthScale = 1 + breath * 0.68 - brace * lerp(0.014, 0.026, amount);

    // As três placas têm respostas próprias: a superior acompanha a caixa
    // torácica, a central firma o core e a inferior acompanha a pelve.
    const upperPlatePitch = -forwardFlex * 0.19 + impact * lerp(0.0028, 0.0065, amount) * motion;
    const middlePlatePitch = forwardFlex * 0.18 - brace * lerp(0.0045, 0.0085, amount);
    const lowerPlatePitch = forwardFlex * 0.29 + pelvis.forwardTilt * 0.16 - supportBalance * lerp(0.0015, 0.0035, amount);
    const plateVerticalOffsets = [
      -impact * lerp(0.0008, 0.0015, amount) + inhale * breath * 0.08,
      verticalCompression * 0.45,
      propulsion * lerp(0.0004, 0.0010, amount) + verticalCompression * 0.30
    ];
    const panelSpread = breath * 0.22 - brace * 0.0032;
    const translation = [
      supportBalance * lerp(0.0012, 0.0022, amount) * motion,
      verticalCompression + breath * 0.10,
      -propulsion * lerp(0.0008, 0.0018, amount) * motion
    ];
    const quaternion = quatMultiply(
      quatYaw(axialCounterRotation),
      quatMultiply(quatPitch(forwardFlex), quatRoll(lateralBend))
    );

    return Object.freeze({
      phase: cycle,
      runBlend: amount,
      movementBlend: motion,
      leftSupport,
      rightSupport,
      supportBalance,
      impact,
      propulsion,
      flightPulse,
      brace,
      breath,
      forwardFlex,
      lateralBend,
      axialCounterRotation,
      verticalCompression,
      widthScale,
      heightScale,
      depthScale,
      upperPlatePitch,
      middlePlatePitch,
      lowerPlatePitch,
      plateVerticalOffsets: Object.freeze(plateVerticalOffsets),
      panelSpread,
      translation: Object.freeze(translation),
      quaternion: Object.freeze(quaternion)
    });
  }

  // O tórax tem resposta própria: estabiliza o olhar e a caixa torácica,
  // absorve parte do impacto e acompanha a respiração sem repetir a rotação
  // abdominal em bloco. As amplitudes são discretas para o Magic Tanker.
  function sampleChestPose(phase, runBlend = 0, movementBlend = 1, time = 0, pelvisPose = null, abdomenPose = null) {
    const amount = normalizeRunBlend(runBlend);
    const motion = clamp01(Number(movementBlend) || 0);
    const angle = Number(phase) || 0;
    const cycle = wrap01(angle / (Math.PI * 2));
    const stanceRatio = lerp(LEG_GAIT.walk.stanceRatio, LEG_GAIT.run.stanceRatio, amount);
    const rightCycle = wrap01(cycle + 0.5);
    const leftSupport = sampleSupportLoad(cycle, stanceRatio);
    const rightSupport = sampleSupportLoad(rightCycle, stanceRatio);
    const totalSupport = leftSupport + rightSupport;
    const supportBalance = totalSupport > 0.0001
      ? (rightSupport - leftSupport) / totalSupport
      : 0;
    const impactPulse = Math.max(
      cycle < stanceRatio ? Math.sin(Math.PI * smooth01((cycle / Math.max(0.0001, stanceRatio)) / 0.17)) : 0,
      rightCycle < stanceRatio ? Math.sin(Math.PI * smooth01((rightCycle / Math.max(0.0001, stanceRatio)) / 0.17)) : 0
    );
    const pushWindow = progress => progress < stanceRatio
      ? smooth01((progress / Math.max(0.0001, stanceRatio) - 0.50) / 0.20) *
        (1 - smooth01((progress / Math.max(0.0001, stanceRatio) - 0.86) / 0.14))
      : 0;
    const propulsion = Math.max(pushWindow(cycle), pushWindow(rightCycle));
    const runPose = sampleRunPose(amount, angle);
    const pelvis = pelvisPose || samplePelvisPose(angle, amount, motion);
    const abdomen = abdomenPose || sampleAbdomenPose(angle, amount, motion, time, pelvis);
    const peakSupport = Math.max(leftSupport, rightSupport);
    const brace = clamp01(motion * (
      peakSupport * 0.56 + impactPulse * 0.18 + propulsion * 0.25 - runPose.flightPulse * 0.07
    ));
    const breath = Number(abdomen.breath) || 0;

    // O peito compensa a torção que chega do quadril/core e recebe somente
    // uma fração da flexão frontal. Isso evita que peitoral e abdômen dobrem
    // como uma peça única.
    const forwardFlex = motion * (
      -abdomen.forwardFlex * 0.13 +
      impactPulse * lerp(0.0012, 0.0032, amount) -
      propulsion * lerp(0.0006, 0.0018, amount)
    );
    const lateralBend = motion * (
      -abdomen.lateralBend * 0.28 - pelvis.sideTilt * 0.10 +
      supportBalance * lerp(0.0018, 0.0038, amount)
    );
    const axialCounterRotation = motion * (
      -pelvis.axialTwist * 0.28 - abdomen.axialCounterRotation * 0.38 +
      fluidWave(angle, 0.22) * lerp(0.004, 0.012, amount)
    );

    // Respiração expande principalmente a caixa torácica em profundidade;
    // o apoio firma o peitoral e a suspensão permite pequena recuperação.
    const widthScale = 1 + breath * 0.13 - brace * lerp(0.0010, 0.0022, amount);
    const heightScale = 1 + breath * 0.28 - impactPulse * motion * lerp(0.0008, 0.0018, amount);
    const depthScale = 1 + breath * 0.72 - brace * lerp(0.0030, 0.0065, amount) + runPose.flightPulse * amount * 0.0012;
    const verticalLift = breath * 0.14 + motion * (
      -impactPulse * lerp(0.0007, 0.0016, amount) +
      propulsion * lerp(0.0003, 0.0009, amount) +
      runPose.flightPulse * amount * 0.0011
    );
    const posteriorSettle = motion * (
      peakSupport * lerp(0.0007, 0.0014, amount) -
      runPose.flightPulse * amount * 0.0007
    );

    // Os dois lados não recebem a mesma tensão: o tórax contrabalança o
    // balanço dos braços e estabiliza o lado oposto à transferência pélvica.
    const leftPectoralTension = clamp01(motion * (0.22 * rightSupport + 0.10 * propulsion + 0.05 * runPose.flightPulse));
    const rightPectoralTension = clamp01(motion * (0.22 * leftSupport + 0.10 * propulsion + 0.05 * runPose.flightPulse));
    const leftPectoralScale = 1 - leftPectoralTension * lerp(0.0020, 0.0042, amount) + breath * 0.10;
    const rightPectoralScale = 1 - rightPectoralTension * lerp(0.0020, 0.0042, amount) + breath * 0.10;
    const sternumPitch = forwardFlex * 0.52 - brace * lerp(0.0010, 0.0022, amount);
    const clavicleLift = verticalLift * 0.55 + propulsion * motion * lerp(0.0002, 0.00065, amount);
    const quaternion = quatMultiply(
      quatYaw(axialCounterRotation),
      quatMultiply(quatPitch(forwardFlex), quatRoll(lateralBend))
    );
    const translation = [
      supportBalance * lerp(0.0005, 0.0011, amount) * motion,
      verticalLift,
      -posteriorSettle
    ];

    return Object.freeze({
      phase: cycle,
      runBlend: amount,
      movementBlend: motion,
      leftSupport,
      rightSupport,
      supportBalance,
      impactPulse,
      propulsion,
      flightPulse: runPose.flightPulse,
      brace,
      breath,
      forwardFlex,
      lateralBend,
      axialCounterRotation,
      widthScale,
      heightScale,
      depthScale,
      verticalLift,
      posteriorSettle,
      leftPectoralTension,
      rightPectoralTension,
      leftPectoralScale,
      rightPectoralScale,
      sternumPitch,
      clavicleLift,
      pivot: Object.freeze([0, 1.525, 0.12]),
      translation: Object.freeze(translation),
      quaternion: Object.freeze(quaternion)
    });
  }

  // A cervical absorve a oscilação que chega do tórax e estabiliza a cabeça.
  // A amplitude é deliberadamente pequena: o Tanker tem massa e armadura, mas
  // não deve parecer que a cabeça está rigidamente soldada ao peitoral.
  function sampleNeckPose(phase, runBlend = 0, movementBlend = 1, time = 0, chestPose = null, shoulderPose = null) {
    const amount = normalizeRunBlend(runBlend);
    const motion = clamp01(Number(movementBlend) || 0);
    const angle = Number(phase) || 0;
    const cycle = wrap01(angle / (Math.PI * 2));
    const stanceRatio = lerp(LEG_GAIT.walk.stanceRatio, LEG_GAIT.run.stanceRatio, amount);
    const leftSupport = sampleSupportLoad(cycle, stanceRatio);
    const rightSupport = sampleSupportLoad(wrap01(cycle + 0.5), stanceRatio);
    const totalSupport = leftSupport + rightSupport;
    const supportBalance = totalSupport > 0.0001 ? (rightSupport - leftSupport) / totalSupport : 0;
    const runPose = sampleRunPose(amount, angle);
    const impact = Math.max(
      leftSupport * (1 - smooth01(cycle / Math.max(0.0001, stanceRatio) / 0.22)),
      rightSupport * (1 - smooth01(wrap01(cycle + 0.5) / Math.max(0.0001, stanceRatio) / 0.22))
    );
    const propulsion = Math.max(
      leftSupport * smooth01((cycle / Math.max(0.0001, stanceRatio) - 0.58) / 0.24),
      rightSupport * smooth01((wrap01(cycle + 0.5) / Math.max(0.0001, stanceRatio) - 0.58) / 0.24)
    );
    const breath = Number(chestPose?.breath) || 0;
    const armCounter = ((Number(shoulderPose?.right?.armDrive) || 0) - (Number(shoulderPose?.left?.armDrive) || 0));
    const pitch = motion * (
      -runPose.forwardLean * lerp(0.18, 0.26, amount) +
      amount * lerp(0.012, 0.022, amount) +
      impact * lerp(0.0018, 0.0048, amount) -
      propulsion * lerp(0.0010, 0.0026, amount)
    );
    const lateral = motion * (
      -runPose.lateralRoll * 0.24 + supportBalance * lerp(0.003, 0.006, amount)
    );
    const yaw = motion * (
      -armCounter * lerp(0.004, 0.007, amount) - supportBalance * lerp(0.0015, 0.0035, amount)
    );
    const vertical = breath * 0.055 + motion * (
      -impact * lerp(0.0008, 0.0015, amount) +
      runPose.flightPulse * amount * 0.0018
    );
    const translation = Object.freeze([
      supportBalance * motion * lerp(0.0007, 0.0014, amount),
      vertical,
      -propulsion * motion * lerp(0.0005, 0.0012, amount)
    ]);
    const quaternion = quatMultiply(quatYaw(yaw), quatMultiply(quatPitch(pitch), quatRoll(lateral)));
    return Object.freeze({
      phase: cycle, runBlend: amount, movementBlend: motion,
      leftSupport, rightSupport, supportBalance, impact, propulsion,
      pitch, lateral, yaw, breath, vertical,
      pivot: Object.freeze([0, 1.665, 0.015]),
      translation,
      quaternion: Object.freeze(quaternion)
    });
  }

  // Piscadas e foco ocular são independentes da cadência das pernas. O relógio
  // usa tempo absoluto do jogo; o blink tem fechamento e reabertura suavizados.
  function sampleEyePose(time = 0, movementBlend = 0, runBlend = 0) {
    const seconds = Math.max(0, Number(time) || 0) * 0.001;
    const motion = clamp01(Number(movementBlend) || 0);
    const running = normalizeRunBlend(runBlend);
    const period = 4.8;
    const phase = ((seconds % period) + period) % period;
    const pulse = clamp01(1 - Math.abs(phase - 3.72) / 0.105);
    const blink = smooth01(pulse);
    // O olhar permanece predominantemente à frente; há microajustes naturais
    // e ligeira estabilização adicional quando o personagem está correndo.
    const gazeX = Math.sin(seconds * 0.55) * 0.0018 * (1 - motion * 0.22);
    const gazeY = Math.sin(seconds * 0.37 + 0.8) * 0.0007 - running * 0.0008;
    return Object.freeze({
      blink,
      openness: 1 - blink,
      gazeX,
      gazeY,
      movementBlend: motion,
      runBlend: running
    });
  }

  // A cabeça compensa parte do movimento que chega pela cervical. A correção
  // não congela o crânio: mantém um atraso mínimo e natural na passada, mas
  // reduz a oscilação vertical/lateral para que a silhueta permaneça legível.
  function sampleHeadPose(phase, runBlend = 0, movementBlend = 1, neckPose = null) {
    const amount = normalizeRunBlend(runBlend);
    const motion = clamp01(Number(movementBlend) || 0);
    const angle = Number(phase) || 0;
    const cycle = wrap01(angle / (Math.PI * 2));
    const runPose = sampleRunPose(amount, angle);
    const neck = neckPose || sampleNeckPose(angle, amount, motion);
    const stanceRatio = lerp(LEG_GAIT.walk.stanceRatio, LEG_GAIT.run.stanceRatio, amount);
    const leftSupport = sampleSupportLoad(cycle, stanceRatio);
    const rightSupport = sampleSupportLoad(wrap01(cycle + 0.5), stanceRatio);
    const totalSupport = leftSupport + rightSupport;
    const supportBalance = totalSupport > 0.0001 ? (rightSupport - leftSupport) / totalSupport : 0;
    const impact = Math.max(
      leftSupport * (1 - smooth01((cycle / Math.max(0.0001, stanceRatio)) / 0.22)),
      rightSupport * (1 - smooth01((wrap01(cycle + 0.5) / Math.max(0.0001, stanceRatio)) / 0.22))
    );
    const propulsion = Math.max(
      leftSupport * smooth01((cycle / Math.max(0.0001, stanceRatio) - 0.60) / 0.24),
      rightSupport * smooth01((wrap01(cycle + 0.5) / Math.max(0.0001, stanceRatio) - 0.60) / 0.24)
    );

    // Contrabalanço cervical: a cabeça absorve a maior parte do roll e parte
    // do pitch do pescoço, com microajustes de apoio e impulsão.
    // Cabeça desce bem levemente na corrida e só compensa parte do lean do tronco.
    const pitch = motion * (
      -runPose.forwardLean * lerp(0.28, 0.34, amount) - neck.pitch * 0.40 +
      amount * lerp(0.028, 0.045, amount) +
      impact * lerp(0.0007, 0.0018, amount) - propulsion * lerp(0.0004, 0.0011, amount)
    );
    const lateral = motion * (
      -runPose.lateralRoll * 0.16 - neck.lateral * 0.56 + supportBalance * lerp(0.0008, 0.0015, amount)
    );
    const yaw = motion * (
      -neck.yaw * 0.52 + Math.sin(angle + 0.20) * lerp(0.0008, 0.0018, amount)
    );
    const vertical = -motion * (Number(neck.vertical) || 0) * 0.62 +
      motion * runPose.flightPulse * amount * 0.00045;
    const translation = Object.freeze([
      -motion * (Number(neck.translation?.[0]) || 0) * 0.62 + supportBalance * motion * 0.00035,
      vertical,
      -motion * (Number(neck.translation?.[2]) || 0) * 0.54 + propulsion * motion * 0.00025
    ]);
    const quaternion = quatMultiply(quatYaw(yaw), quatMultiply(quatPitch(pitch), quatRoll(lateral)));
    return Object.freeze({
      phase: cycle,
      runBlend: amount,
      movementBlend: motion,
      leftSupport,
      rightSupport,
      supportBalance,
      impact,
      propulsion,
      pitch,
      lateral,
      yaw,
      vertical,
      pivot: Object.freeze([0, 1.825, 0.015]),
      translation,
      quaternion: Object.freeze(quaternion)
    });
  }

  // A cintura escapular transmite o balanço dos braços ao tronco. Cada lado
  // tem pequena rotação no encaixe, elevação da clavícula e ajuste da escápula;
  // a ombreira e o úmero compartilham exatamente a mesma transformação.
  function sampleShoulderPose(phase, runBlend = 0, movementBlend = 1, time = 0, chestPose = null) {
    const amount = normalizeRunBlend(runBlend);
    const motion = clamp01(Number(movementBlend) || 0);
    const angle = Number(phase) || 0;
    const cycle = wrap01(angle / (Math.PI * 2));
    const stanceRatio = lerp(LEG_GAIT.walk.stanceRatio, LEG_GAIT.run.stanceRatio, amount);
    const leftSupport = sampleSupportLoad(cycle, stanceRatio);
    const rightSupport = sampleSupportLoad(wrap01(cycle + 0.5), stanceRatio);
    const runPose = sampleRunPose(amount, angle);
    const contactPulse = progress => {
      const distanceToContact = Math.min(progress, 1 - progress);
      return 1 - smooth01(distanceToContact / 0.075);
    };
    const peakImpact = Math.max(contactPulse(cycle), contactPulse(wrap01(cycle + 0.5)));
    const breath = Number(chestPose?.breath) || 0;
    const armSwing = runPose.armSwing;

    function sidePose(side) {
      const isLeft = side < 0;
      const armCycle = angle + (isLeft ? Math.PI : 0);
      // Drive fluido: harmônico + leve atraso escapular (ombro lidera a cascata).
      const drive = fluidWave(armCycle, lerp(0.05, 0.12, amount)) * armSwing * motion;
      const support = isLeft ? leftSupport : rightSupport;
      const oppositeSupport = isLeft ? rightSupport : leftSupport;
      const recovery = Math.max(0, fluidWave(armCycle + Math.PI * 0.5, 0.08));
      // Pitch segue o balanço; abdução e glide mandam o braço para frente/fora.
      const pitch = -drive * lerp(0.22, 0.30, amount) - motion * runPose.forwardLean * 0.02;
      const abduction = side * (motion * (
        lerp(0.030, 0.052, amount) +
        recovery * lerp(0.018, 0.030, amount) +
        Math.abs(drive) * lerp(0.010, 0.020, amount)
      ));
      const axial = drive * lerp(0.042, 0.068, amount) + (oppositeSupport - support) * motion * 0.006;
      const shoulderLift = motion * (
        Math.abs(drive) * lerp(0.006, 0.012, amount) +
        peakImpact * lerp(0.0015, 0.0038, amount) -
        runPose.flightPulse * amount * 0.0018
      ) + breath * 0.045 + Math.sin((Number(time) || 0) * 0.0018 + (isLeft ? Math.PI : 0)) * (1 - motion) * 0.0015;
      // Avanço sagital do ombro/braço — reforça o alcance para frente na corrida.
      const forwardGlide = drive * lerp(0.016, 0.032, amount) * motion;
      const lateralSettle = (oppositeSupport - support) * lerp(0.0015, 0.003, amount) * motion;
      const quaternion = quatMultiply(
        quatYaw(axial),
        quatMultiply(quatPitch(pitch), quatRoll(abduction))
      );
      return Object.freeze({
        side,
        armDrive: drive,
        support,
        oppositeSupport,
        pitch,
        abduction,
        axial,
        shoulderLift,
        pivot: Object.freeze([side * 0.405, 1.55, 0]),
        translation: Object.freeze([side * lateralSettle, shoulderLift, forwardGlide]),
        quaternion: Object.freeze(quaternion)
      });
    }

    const left = sidePose(-1);
    const right = sidePose(1);
    return Object.freeze({
      phase: cycle,
      runBlend: amount,
      movementBlend: motion,
      leftSupport,
      rightSupport,
      left,
      right
    });
  }

  // O bíceps e o tríceps respondem ao balanço real do braço. O perfil não
  // cria contrações pendulares: ativa o flexor na fase de recuperação/frente e
  // o extensor na fase de extensão, com amplitudes menores na caminhada.
  function sampleUpperArmPose(phase, side = 1, runBlend = 0, movementBlend = 1, time = 0, shoulderPose = null) {
    const amount = normalizeRunBlend(runBlend);
    const motion = clamp01(Number(movementBlend) || 0);
    const angle = Number(phase) || 0;
    const sideSign = Number(side) < 0 ? -1 : 1;
    const armCycle = angle + (sideSign < 0 ? Math.PI : 0);
    const profile = gaitProfile(amount);
    // Cascata: úmero atrasa em relação ao ombro.
    const laggedCycle = armCycle - lerp(0.14, 0.28, amount);
    const armDrive = Number.isFinite(Number(shoulderPose?.armDrive))
      ? Number(shoulderPose.armDrive) * 0.70 + fluidWave(laggedCycle, 0) * lerp(0.23, 0.48, amount) * motion * 0.30
      : fluidWave(laggedCycle, 0) * lerp(0.23, 0.48, amount) * motion;
    const normalizedDrive = Math.max(-1, Math.min(1, armDrive / Math.max(0.18, lerp(0.23, 0.48, amount))));
    const forwardRecovery = Math.max(0, Math.cos(armCycle));
    const backwardDrive = Math.max(0, -normalizedDrive);
    const forwardDrive = Math.max(0, normalizedDrive);
    const support = clamp01(Number(shoulderPose?.support) || 0);
    const impact = 1 - smooth01(Math.min(wrap01(angle / (Math.PI * 2)), 1 - wrap01(angle / (Math.PI * 2))) / 0.075);

    const bicepsTension = motion * clamp01(
      0.17 + forwardDrive * 0.34 + forwardRecovery * 0.20 + amount * 0.10 + impact * 0.025
    );
    const tricepsTension = motion * clamp01(
      0.16 + backwardDrive * 0.36 + (1 - forwardRecovery) * 0.16 + support * 0.10 + amount * 0.08
    );
    const brachialisTension = motion * clamp01(
      0.20 + Math.abs(normalizedDrive) * 0.30 + amount * 0.08
    );
    const elbowFlexionCue = motion * (
      lerp(0.08, 0.20, amount) + forwardDrive * lerp(0.06, 0.14, amount)
    );
    const bicepsBulge = 1 + bicepsTension * lerp(0.012, 0.027, amount);
    const tricepsBulge = 1 + tricepsTension * lerp(0.009, 0.021, amount);
    const brachialisBulge = 1 + brachialisTension * lerp(0.008, 0.016, amount);
    const upperArmTwist = motion * normalizedDrive * lerp(0.012, 0.022, amount);
    const restingTone = 1 - motion * 0.012;

    return Object.freeze({
      side: sideSign,
      runBlend: amount,
      movementBlend: motion,
      armDrive,
      normalizedDrive,
      forwardRecovery,
      support,
      impact,
      bicepsTension,
      tricepsTension,
      brachialisTension,
      elbowFlexionCue,
      bicepsBulge,
      tricepsBulge,
      brachialisBulge,
      upperArmTwist,
      restingTone,
      breath: Math.sin((Number(time) || 0) * lerp(0.00155, 0.0025, amount)) * (1 - motion) * 0.002
    });
  }

  // O antebraço recebe sua própria resposta entre cotovelo e punho. A flexão
  // aumenta na corrida; pronação/supinação e tensão dos grupos musculares são
  // pequenas e estabilizam o punho em vez de fazê-lo oscilar livremente.
  function sampleForearmPose(phase, side = 1, runBlend = 0, movementBlend = 1, time = 0, upperArmPose = null, shoulderPose = null) {
    const amount = normalizeRunBlend(runBlend);
    const motion = clamp01(Number(movementBlend) || 0);
    const angle = Number(phase) || 0;
    const sideSign = Number(side) < 0 ? -1 : 1;
    const armCycle = angle + (sideSign < 0 ? Math.PI : 0);
    // Antebraço mais atrasado na cascata ombro → braço → antebraço.
    const lagged = fluidWave(armCycle, lerp(0.28, 0.48, amount));
    const drive = Number.isFinite(Number(upperArmPose?.normalizedDrive))
      ? Math.max(-1, Math.min(1, Number(upperArmPose.normalizedDrive) * 0.62 + lagged * 0.38))
      : Math.max(-1, Math.min(1, lagged));
    const forwardDrive = Math.max(0, drive);
    const backwardDrive = Math.max(0, -drive);
    const recovery = Math.max(0, Math.cos(armCycle));
    const support = clamp01(Number(shoulderPose?.support) || 0);
    const oppositeSupport = clamp01(Number(shoulderPose?.oppositeSupport) || 0);
    const impact = Number(upperArmPose?.impact) || 0;

    const forearmLength = lerp(0.305, 0.316, amount);
    // Alcance sagital do punho: evita o alinhamento rígido do cotovelo e
    // mantém um arco mínimo mesmo quando o braço está na fase de recuo.
    // Alcance do punho: caminhada moderada; corrida joga a mão bem mais à frente.
    const forwardReach = lerp(0.092, 0.130, amount) + drive * lerp(0.048, 0.110, amount) * motion
      + Math.max(0, drive) * lerp(0.012, 0.050, amount) * motion;
    const wristReach = Math.max(0.050, Math.min(0.22, forwardReach));
    const wristOutward = sideSign * (lerp(0.016, 0.022, amount) + motion * Math.abs(drive) * 0.004);
    const wristDrop = Math.sqrt(Math.max(0.0001, forearmLength * forearmLength - wristReach * wristReach - wristOutward * wristOutward));
    const elbowFlexion = Math.atan2(wristReach, wristDrop);

    const flexorTension = motion * clamp01(
      0.14 + forwardDrive * 0.34 + recovery * 0.16 + amount * 0.09 + impact * 0.025
    );
    const extensorTension = motion * clamp01(
      0.15 + backwardDrive * 0.34 + (1 - recovery) * 0.15 + support * 0.08 + amount * 0.07
    );
    const brachioradialisTension = motion * clamp01(
      0.18 + Math.abs(drive) * 0.31 + forwardDrive * 0.08 + amount * 0.06
    );
    const flexorBulge = 1 + flexorTension * lerp(0.012, 0.024, amount);
    const extensorBulge = 1 + extensorTension * lerp(0.010, 0.021, amount);
    const brachioradialisBulge = 1 + brachioradialisTension * lerp(0.009, 0.019, amount);

    // Pronação acompanha a rotação do braço; o punho compensa parte do giro
    // para conservar a orientação da mão/arma. Em repouso ambos relaxam.
    const pronation = motion * (drive * lerp(0.055, 0.078, amount) + lerp(0.025, 0.038, amount));
    const wristCounterRotation = -pronation * 0.42 - drive * motion * lerp(0.008, 0.014, amount);
    const radialDeviation = motion * drive * lerp(0.010, 0.016, amount);
    const forearmTwist = pronation + wristCounterRotation;
    const restingTone = 1 - motion * 0.008;
    const breath = Math.sin((Number(time) || 0) * 0.0017 + (sideSign < 0 ? Math.PI : 0)) * (1 - motion) * 0.0012;

    return Object.freeze({
      side: sideSign,
      runBlend: amount,
      movementBlend: motion,
      drive,
      forwardDrive,
      backwardDrive,
      support,
      oppositeSupport,
      impact,
      forearmLength,
      wristOffset: Object.freeze([wristOutward, -wristDrop, wristReach + breath]),
      elbowFlexion,
      flexorTension,
      extensorTension,
      brachioradialisTension,
      flexorBulge,
      extensorBulge,
      brachioradialisBulge,
      pronation,
      wristCounterRotation,
      radialDeviation,
      forearmTwist,
      restingTone
    });
  }

  // A mão não é tratada como um volume único: os quatro dedos e o polegar
  // recebem curvaturas próprias. A força de pegada é independente da fase de
  // locomoção, permitindo segurar uma arma mesmo em repouso.
  function sampleHandPose(phase, side = 1, runBlend = 0, movementBlend = 1, time = 0, forearmPose = null, gripStrength = 0) {
    const amount = normalizeRunBlend(runBlend);
    const motion = clamp01(Number(movementBlend) || 0);
    const sideSign = Number(side) < 0 ? -1 : 1;
    const angle = Number(phase) || 0;
    const armCycle = angle + (sideSign < 0 ? Math.PI : 0);
    const drive = Number.isFinite(Number(forearmPose?.drive))
      ? Math.max(-1, Math.min(1, Number(forearmPose.drive)))
      : Math.sin(armCycle);
    const grip = clamp01(Number(gripStrength) || 0);
    const recovery = Math.max(0, Math.cos(armCycle));
    const gaitTension = motion * (lerp(0.025, 0.055, amount) + Math.abs(drive) * lerp(0.012, 0.026, amount));
    const gripPulse = grip * motion * (0.018 + Math.max(0, drive) * 0.012 + recovery * 0.006);
    const baseCurl = clamp01(0.13 + gaitTension + grip * 0.69 + gripPulse);
    const fingerCurl = Object.freeze([
      clamp01(baseCurl - 0.045),
      clamp01(baseCurl + 0.012),
      clamp01(baseCurl + 0.045),
      clamp01(baseCurl + 0.075)
    ]);
    const thumbOpposition = clamp01(0.16 + grip * 0.78 + motion * amount * 0.025);
    const fingerSpread = lerp(0.010, 0.0025, grip) * (1 - motion * 0.16);
    const wristFlexion = motion * drive * lerp(0.014, 0.024, amount) + grip * 0.008;
    const wristDeviation = Number(forearmPose?.radialDeviation) || 0;
    const handRoll = (Number(forearmPose?.forearmTwist) || 0) * 0.72 + wristDeviation * 0.42;
    const palmTension = clamp01(grip * 0.88 + gaitTension * 0.42);
    const thumbCurl = clamp01(0.18 + thumbOpposition * 0.69 + gripPulse * 0.5);
    const restingTone = 1 - motion * 0.012;
    const breath = Math.sin((Number(time) || 0) * 0.0017 + (sideSign < 0 ? Math.PI : 0)) * (1 - motion) * 0.0008;

    return Object.freeze({
      side: sideSign,
      runBlend: amount,
      movementBlend: motion,
      gripStrength: grip,
      drive,
      fingerCurl,
      thumbOpposition,
      thumbCurl,
      fingerSpread,
      wristFlexion,
      wristDeviation,
      handRoll,
      palmTension,
      restingTone,
      breath
    });
  }

  function makeUpperBodyPose(forwardLean, lateralRoll, axialCounterRotation = 0) {
    if (Math.abs(forwardLean) < 0.0001 && Math.abs(lateralRoll) < 0.0001 && Math.abs(axialCounterRotation) < 0.0001) return null;
    return {
      quaternion: quatMultiply(
        quatYaw(axialCounterRotation),
        quatMultiply(quatPitch(forwardLean), quatRoll(lateralRoll))
      )
    };
  }

  function getCycleDistance(movementSpeed, runBlend = 0, sprintBlend = undefined) {
    const profile = gaitProfile(runBlend, sprintBlend);
    const measuredSpeed = Math.max(0.01, Number(movementSpeed) || profile.baseSpeed);
    const speedRatio = Math.max(0.30, Math.min(3.25, measuredSpeed / profile.baseSpeed));
    const strideScale = Math.max(profile.minStrideScale, Math.min(profile.maxStrideScale, Math.sqrt(speedRatio)));
    return profile.cycleDistance * strideScale;
  }

  // Um pé fica apoiado enquanto o outro atravessa a fase de balanço.
  // O apoio, a amplitude e a altura mudam suavemente ao pressionar/soltar Shift.
  function sampleLegStep(phase, movementSpeed, runBlend = 0) {
    const profile = gaitProfile(runBlend);
    const measuredSpeed = Math.max(0.01, Number(movementSpeed) || profile.baseSpeed);
    const speedRatio = Math.max(0.30, Math.min(3.25, measuredSpeed / profile.baseSpeed));
    const cycleDistance = getCycleDistance(measuredSpeed, profile.amount);
    const strideScale = cycleDistance / profile.cycleDistance;
    const stepDistance = cycleDistance * profile.stanceRatio;
    const progress = wrap01((Number(phase) || 0) / (Math.PI * 2));
    let offset;
    let swing = false;
    let swingProgress = 0;

    if (progress < profile.stanceRatio) {
      const t = progress / profile.stanceRatio;
      // Movimento quase linear no apoio para o pé acompanhar a velocidade do
      // corpo sem deslizar; a curva de balanço acelera e desacelera suavemente.
      offset = stepDistance * (0.5 - t);
    } else {
      swing = true;
      swingProgress = (progress - profile.stanceRatio) / (1 - profile.stanceRatio);
      offset = stepDistance * (-0.5 + smooth01(swingProgress));
    }
    const footPose = sampleFootPose(progress, profile.amount);
    const lift = footPose.lift * strideScale;

    return Object.freeze({
      progress,
      cycleDistance,
      stepDistance,
      offset,
      lift,
      pitch: footPose.pitch,
      toeFlex: footPose.toeFlex,
      rocker: footPose.rocker,
      lateralRoll: footPose.lateralRoll,
      landingPulse: footPose.landingPulse,
      ankleHeight: footPose.ankleHeight,
      footPhase: footPose.phaseName,
      swing,
      swingProgress,
      speedRatio,
      stanceRatio: profile.stanceRatio,
      runBlend: profile.amount,
      isRunning: profile.amount >= 0.5
    });
  }

  function quatPitch(angle) {
    return [Math.sin(angle * 0.5), 0, 0, Math.cos(angle * 0.5)];
  }

  function quatRoll(angle) {
    return [0, 0, Math.sin(angle * 0.5), Math.cos(angle * 0.5)];
  }

  function rotateFootOffset(anchor, vertical, forward, pitch, footYaw = 0, ankleRoll = 0) {
    const orientation = quatMultiply(
      quatYaw(footYaw), quatMultiply(quatRoll(ankleRoll), quatPitch(pitch))
    );
    const offset = rotateVectorByQuaternion([0, vertical, forward], orientation);
    return add3(anchor, offset);
  }

  // Dobra a região dos dedos em torno da junta metatarsofalângica, preservando
  // a posição do pivô. Assim a biqueira não gira como uma peça rígida no tornozelo.
  function rotateFootPart(anchor, vertical, forward, footPitch, toeFlex = 0, footYaw = 0, ankleRoll = 0) {
    const hingeY = -0.018;
    const hingeZ = 0.184;
    const relativeY = vertical - hingeY;
    const relativeZ = forward - hingeZ;
    const c = Math.cos(toeFlex), s = Math.sin(toeFlex);
    const flexedY = hingeY + relativeY * c - relativeZ * s;
    const flexedZ = hingeZ + relativeY * s + relativeZ * c;
    return rotateFootOffset(anchor, flexedY, flexedZ, footPitch, footYaw, ankleRoll);
  }

  function drawTankerLeg(side, phase, speed, blend, bodyLift, jump, yaw, runBlend = 0, pelvisPose = null) {
    const isLeft = side < 0;
    const legSlot = isLeft ? 'leftLeg' : 'rightLeg';
    const footSlot = isLeft ? 'leftFoot' : 'rightFoot';
    const gait = sampleLegStep(phase, speed, runBlend);
    const footOffset = gait.offset * blend;
    const footLift = gait.lift * blend;
    const footPitch = gait.pitch * blend;
    const toeFlex = gait.toeFlex * blend;
    const ankleHeight = footGroundAnchorHeight(footPitch, toeFlex);
    const hip = applyPelvisPose([side * 0.178, 0.99 + bodyLift + jump, 0.005], pelvisPose);
    const ankle = [side * 0.19, ankleHeight + bodyLift + jump + footLift, footOffset];

    // O joelho acompanha o ponto médio da coxa e da canela, com flexão
    // progressiva durante a suspensão do pé. O eixo de dobra é frontal.
    const dy = ankle[1] - hip[1];
    const dz = ankle[2] - hip[2];
    const sagittalLength = Math.max(0.0001, Math.hypot(dy, dz));
    const perpendicularY = dz / sagittalLength;
    const perpendicularZ = -dy / sagittalLength;
    const sprintKnee = clamp01((gait.runBlend - JOG_AMOUNT) / Math.max(0.0001, 1 - JOG_AMOUNT));
    const swingBend = gait.swing
      ? Math.sin(Math.PI * gait.swingProgress) * lerp(0.025, lerp(0.105, 0.155, sprintKnee), gait.runBlend)
      : 0;
    // Joelho alto na corrida plena: o drive de swing cresce além do antigo teto de jog.
    const runKneeDrive = gait.runBlend * (gait.swing
      ? lerp(0.092, 0.155, sprintKnee)
      : lerp(0.016, 0.028, sprintKnee));
    const kneeFlex = 0.052 + blend * (
      0.042 + footLift * lerp(0.34, lerp(0.58, 0.72, sprintKnee), gait.runBlend) +
      (gait.swing ? 0.018 : 0) + runKneeDrive + swingBend
    );
    const knee = [
      (hip[0] + ankle[0]) * 0.5,
      (hip[1] + ankle[1]) * 0.5 + perpendicularY * kneeFlex,
      (hip[2] + ankle[2]) * 0.5 + perpendicularZ * kneeFlex +
        (gait.swing ? swingBend * 0.42 : 0)
    ];

    const thighMid = [(hip[0] + knee[0]) * 0.5, (hip[1] + knee[1]) * 0.5, (hip[2] + knee[2]) * 0.5];
    const shinMid = [(knee[0] + ankle[0]) * 0.5, (knee[1] + ankle[1]) * 0.5, (knee[2] + ankle[2]) * 0.5];
    const thighDirection = normalize3(sub3(knee, hip));
    const shinDirection = normalize3(sub3(ankle, knee));
    const thighRotation = quatFromUnitVectors([0, 1, 0], thighDirection);
    const shinRotation = quatFromUnitVectors([0, 1, 0], shinDirection);

    // Coxa: tecido interno com uma proteção frontal discreta.
    drawSegment(hip, knee, 0.139, 0.112, COLORS.cloth, yaw, { metalness: 0.035 });
    drawEllipsoid(
      [thighMid[0], thighMid[1], thighMid[2] + 0.057],
      [0.096, Math.max(0.105, length3(sub3(knee, hip)) * 0.34), 0.034],
      COLORS.clothLight, yaw, { rotation: thighRotation, metalness: 0.06 }
    );

    // Rótula em três camadas: junta escura, placa de aço e pequeno selo arcano.
    drawEllipsoid(knee, [0.119, 0.116, 0.118], COLORS.armorDark, yaw, { metalness: 0.40 });
    drawEllipsoid([knee[0], knee[1], knee[2] + 0.078], [0.105, 0.094, 0.046], COLORS.armorLight, yaw, { metalness: 0.66 });
    drawEllipsoid([knee[0], knee[1] + 0.006, knee[2] + 0.119], [0.035, 0.045, 0.014], COLORS.purpleLight, yaw, { metalness: 0.34, emissive: 0.055 });

    // Canela: volume base e greva chanfrada alinhada ao osso, não à câmera.
    drawSegment(knee, ankle, 0.113, 0.083, slotColor(legSlot, COLORS.armorDark), yaw, { metalness: 0.44 });
    drawEllipsoid(
      [shinMid[0], shinMid[1], shinMid[2] + 0.063],
      [0.096, Math.max(0.13, length3(sub3(ankle, knee)) * 0.39), 0.039],
      slotColor(legSlot, COLORS.armorLight), yaw,
      { rotation: shinRotation, metalness: 0.70 }
    );
    // Filete central e rebites dão leitura de metal trabalhado sem poluir a silhueta.
    const shinLineStart = [
      knee[0] + (ankle[0] - knee[0]) * 0.22,
      knee[1] + (ankle[1] - knee[1]) * 0.22,
      knee[2] + (ankle[2] - knee[2]) * 0.22 + 0.101
    ];
    const shinLineEnd = [
      knee[0] + (ankle[0] - knee[0]) * 0.78,
      knee[1] + (ankle[1] - knee[1]) * 0.78,
      knee[2] + (ankle[2] - knee[2]) * 0.78 + 0.101
    ];
    drawSegment(shinLineStart, shinLineEnd, 0.0085, 0.006, COLORS.gold, yaw, { metalness: 0.72 });
    drawEllipsoid(shinLineStart, [0.022, 0.022, 0.014], COLORS.goldLight, yaw, { metalness: 0.72 });

    // Pé articulado em retropé, mediopé e antepé. A sola deixa de ser uma
    // peça oval rígida: o calcanhar recebe o contato, o arco transfere carga e
    // a região dos dedos dobra na impulsão.
    const footYaw = side * (0.018 + gait.rocker * 0.010 + gait.runBlend * 0.004);
    const ankleRoll = side * gait.lateralRoll;
    const footRotation = quatMultiply(
      quatYaw(footYaw), quatMultiply(quatRoll(ankleRoll), quatPitch(footPitch))
    );
    const toeRotation = quatMultiply(
      quatYaw(footYaw * 0.82), quatMultiply(quatRoll(ankleRoll * 0.55), quatPitch(footPitch + toeFlex))
    );
    const bootColor = slotColor(footSlot, COLORS.armorDark);
    const rearSoleCenter = rotateFootOffset(ankle, -0.086, 0.055, footPitch, footYaw, ankleRoll);
    const archCenter = rotateFootOffset(ankle, -0.052, 0.155, footPitch, footYaw, ankleRoll);
    const foreSoleCenter = rotateFootPart(ankle, -0.086, 0.268, footPitch, toeFlex, footYaw, ankleRoll);
    const bootCenter = rotateFootOffset(ankle, -0.036, 0.112, footPitch, footYaw, ankleRoll);
    const heelCounterCenter = rotateFootOffset(ankle, -0.006, -0.035, footPitch, footYaw, ankleRoll);
    const tongueCenter = rotateFootOffset(ankle, 0.018, 0.13, footPitch, footYaw, ankleRoll);
    const toeCenter = rotateFootPart(ankle, -0.012, 0.292, footPitch, toeFlex, footYaw, ankleRoll);
    const vampCenter = rotateFootOffset(ankle, 0.015, 0.205, footPitch, footYaw, ankleRoll);
    const cuffCenter = rotateFootOffset(ankle, 0.025, -0.025, footPitch, footYaw, ankleRoll);

    // Colar do tornozelo e contraforte do calcanhar recebem volumes separados.
    drawEllipsoid(cuffCenter, [0.112, 0.074, 0.108], COLORS.armorDark, yaw, { rotation: footRotation, metalness: 0.47 });
    drawEllipsoid(heelCounterCenter, [0.119, 0.074, 0.086], slotColor(footSlot, COLORS.armorDark), yaw, { rotation: footRotation, metalness: 0.48 });

    // Sola segmentada: borracha externa, camada intermediária e antepé flexível.
    drawEllipsoid(rearSoleCenter, [0.148, 0.028, 0.177], [0.055, 0.067, 0.079], yaw, { rotation: footRotation, metalness: 0.16 });
    drawEllipsoid(archCenter, [0.136, 0.021, 0.112], [0.105, 0.119, 0.126], yaw, { rotation: footRotation, metalness: 0.20 });
    drawEllipsoid(foreSoleCenter, [0.145, 0.026, 0.123], [0.062, 0.077, 0.088], yaw, { rotation: toeRotation, metalness: 0.18 });

    // Cabedal principal, biqueira e língua acompanham articulações diferentes.
    drawEllipsoid(bootCenter, [0.139, 0.071, 0.207], bootColor, yaw, { rotation: footRotation, metalness: 0.40 });
    drawEllipsoid(tongueCenter, [0.078, 0.026, 0.105], slotColor(footSlot, COLORS.armorLight), yaw, { rotation: footRotation, metalness: 0.52 });
    drawEllipsoid(vampCenter, [0.119, 0.028, 0.090], COLORS.armor, yaw, { rotation: footRotation, metalness: 0.54 });
    drawEllipsoid(toeCenter, [0.129, 0.054, 0.079], slotColor(footSlot, COLORS.armorLight), yaw, { rotation: toeRotation, metalness: 0.68 });

    // Ponteira, filetes e travas funcionais reforçam a leitura de uma bota
    // pesada articulada, sem transformar o pé em um bloco geométrico único.
    const toeSeal = rotateFootPart(ankle, 0.028, 0.266, footPitch, toeFlex, footYaw, ankleRoll);
    drawEllipsoid(toeSeal, [0.076, 0.012, 0.012], COLORS.gold, yaw, { rotation: toeRotation, metalness: 0.72 });
    const instepSeal = rotateFootOffset(ankle, 0.044, 0.095, footPitch, footYaw, ankleRoll);
    drawEllipsoid(instepSeal, [0.055, 0.012, 0.035], COLORS.goldLight, yaw, { rotation: footRotation, metalness: 0.68 });
    const outerAnkle = rotateFootOffset(ankle, 0.018, -0.012, footPitch, footYaw, ankleRoll);
    drawEllipsoid([outerAnkle[0] + side * 0.105, outerAnkle[1], outerAnkle[2]], [0.018, 0.032, 0.028], COLORS.gold, yaw, { rotation: footRotation, metalness: 0.70 });
  }

  function drawGlutealRegion(yaw, pose, lift = 0) {
    if (!pose) return;
    const drawSide = (side, hemisphere) => {
      const center = [
        side * 0.112 + hemisphere.lateralOffset,
        0.918 + lift + hemisphere.verticalOffset,
        -0.171 + hemisphere.posteriorOffset
      ];
      const dimensions = [
        0.142 * hemisphere.widthScale,
        0.107 * hemisphere.heightScale,
        0.108 * hemisphere.depthScale
      ];
      const localRotation = quatMultiply(quatRoll(hemisphere.roll), quatPitch(hemisphere.pitch));

      // Massa principal sob o tecido: a forma é masculina, compacta e integrada
      // à pelve, sem volumes exagerados ou aparência de duas peças rígidas.
      drawEllipsoid(center, dimensions, COLORS.clothLight, yaw, {
        rotation: localRotation,
        metalness: 0.045
      });

      // Painel superior flexível acompanha o glúteo máximo e suaviza a junção
      // com o cinturão. Ele não é um acessório separado nem uma armadura nova.
      const upperCenter = [
        center[0] + side * 0.006,
        center[1] + 0.050,
        center[2] - 0.010
      ];
      drawEllipsoid(upperCenter, [
        0.112 * hemisphere.widthScale,
        0.046 * hemisphere.heightScale,
        0.061 * hemisphere.depthScale
      ], COLORS.cloth, yaw, {
        rotation: localRotation,
        metalness: 0.025
      });
    };

    drawSide(-1, pose.left);
    drawSide(1, pose.right);
  }

  function drawAbdomenRegion(yaw, pose, lift = 0) {
    if (!pose) return;
    const armor = slotColor('abdomen', COLORS.armor);
    const lightArmor = slotColor('abdomen', COLORS.armorLight);
    const baseCenter = [0, 1.198 + lift, 0.064];

    // Volume flexível central e dois oblíquos laterais formam uma transição
    // masculina compacta entre cinturão e couraça, sem expor músculos.
    drawEllipsoid(baseCenter, [
      0.294 * pose.widthScale,
      0.166 * pose.heightScale,
      0.190 * pose.depthScale
    ], COLORS.clothLight, yaw, { metalness: 0.035 });
    drawEllipsoid([-0.190, 1.204 + lift, 0.142], [0.074, 0.116 * pose.heightScale, 0.125 * pose.depthScale], COLORS.cloth, yaw, {
      rotation: quatRoll(-pose.lateralBend * 0.35), metalness: 0.025
    });
    drawEllipsoid([0.190, 1.204 + lift, 0.142], [0.074, 0.116 * pose.heightScale, 0.125 * pose.depthScale], COLORS.cloth, yaw, {
      rotation: quatRoll(pose.lateralBend * 0.35), metalness: 0.025
    });

    // Três lâminas sobrepostas. Cada placa recebe um ângulo e uma pequena
    // variação de altura própria, para a armadura não se comportar como um aro
    // rígido durante a flexão e a transferência de peso.
    const panels = [
      { y: 1.286, z: 0.252, width: 0.252, height: 0.039, depth: 0.046, pitch: pose.upperPlatePitch, roll: -pose.lateralBend * 0.22 },
      { y: 1.207, z: 0.270, width: 0.244, height: 0.038, depth: 0.048, pitch: pose.middlePlatePitch, roll: -pose.lateralBend * 0.08 },
      { y: 1.132, z: 0.252, width: 0.222, height: 0.034, depth: 0.043, pitch: pose.lowerPlatePitch, roll: pose.lateralBend * 0.18 }
    ];
    for (let index = 0; index < panels.length; index++) {
      const panel = panels[index];
      const spread = pose.panelSpread * (index === 1 ? 1 : 0.72);
      const width = panel.width * pose.widthScale + spread;
      const panelY = panel.y + lift + (pose.plateVerticalOffsets?.[index] || 0);
      const verticalScale = pose.heightScale;
      const panelRotation = quatMultiply(quatPitch(panel.pitch), quatRoll(panel.roll));
      drawEllipsoid(
        [0, panelY, panel.z],
        [width, panel.height * verticalScale, panel.depth * pose.depthScale],
        index === 0 ? lightArmor : armor,
        yaw,
        { rotation: panelRotation, metalness: index === 0 ? 0.64 : 0.60 }
      );
      // Filete superior estreito acompanha a placa e mantém leitura da junta.
      drawSegment(
        [-width * 0.78, panelY + panel.height * 0.56 + lift * 0.0, panel.z + panel.depth * 0.68],
        [ width * 0.78, panelY + panel.height * 0.56 + lift * 0.0, panel.z + panel.depth * 0.68],
        0.0048, 0.0048, index === 1 ? COLORS.goldLight : COLORS.gold,
        yaw, { metalness: 0.68 }
      );
    }

    // Laterais articuladas unem as placas ao cinturão; a junta escura funciona
    // como folga mecânica para compressão e rotação sem atravessar a silhueta.
    drawSegment([-0.218, 1.292 + lift, 0.212], [-0.276, 1.125 + lift, 0.145], 0.018, 0.012, COLORS.armorDark, yaw, { metalness: 0.48 });
    drawSegment([ 0.218, 1.292 + lift, 0.212], [ 0.276, 1.125 + lift, 0.145], 0.018, 0.012, COLORS.armorDark, yaw, { metalness: 0.48 });
    drawSegment([-0.220, 1.284 + lift, 0.226], [-0.273, 1.132 + lift, 0.157], 0.0055, 0.0045, lightArmor, yaw, { metalness: 0.66 });
    drawSegment([ 0.220, 1.284 + lift, 0.226], [ 0.273, 1.132 + lift, 0.157], 0.0055, 0.0045, lightArmor, yaw, { metalness: 0.66 });
  }

  function drawChestRegion(yaw, pose, torsoY) {
    if (!pose) return;
    const armor = slotColor('chest', COLORS.armor);
    const lightArmor = slotColor('chest', COLORS.armorLight);
    const centerY = torsoY + 0.155 + pose.verticalLift;

    // O tecido subjacente define dois volumes peitorais masculinos discretos;
    // a couraça fica sobre eles, sem expor anatomia ou criar músculos rígidos.
    drawEllipsoid([-0.154, centerY - 0.006, 0.220], [
      0.174 * pose.leftPectoralScale,
      0.112 * pose.heightScale,
      0.078 * pose.depthScale
    ], COLORS.clothLight, yaw, {
      rotation: quatMultiply(quatPitch(pose.sternumPitch * 0.24), quatRoll(-pose.lateralBend * 0.18)),
      metalness: 0.035
    });
    drawEllipsoid([0.154, centerY - 0.006, 0.220], [
      0.174 * pose.rightPectoralScale,
      0.112 * pose.heightScale,
      0.078 * pose.depthScale
    ], COLORS.clothLight, yaw, {
      rotation: quatMultiply(quatPitch(pose.sternumPitch * 0.24), quatRoll(pose.lateralBend * 0.18)),
      metalness: 0.035
    });

    // Base da couraça e duas placas peitorais espelhadas. A junta central
    // permite ler o esterno e evita que a caixa torácica pareça um único oval.
    drawEllipsoid([0, centerY, 0.105], [
      0.342 * pose.widthScale,
      0.195 * pose.heightScale,
      0.218 * pose.depthScale
    ], armor, yaw, { metalness: 0.52 });
    drawEllipsoid([-0.151, centerY + 0.008, 0.255], [
      0.174 * pose.widthScale * pose.leftPectoralScale,
      0.145 * pose.heightScale,
      0.074 * pose.depthScale
    ], lightArmor, yaw, {
      rotation: quatMultiply(quatPitch(pose.sternumPitch), quatRoll(-pose.lateralBend * 0.22)),
      metalness: 0.66
    });
    drawEllipsoid([0.151, centerY + 0.008, 0.255], [
      0.174 * pose.widthScale * pose.rightPectoralScale,
      0.145 * pose.heightScale,
      0.074 * pose.depthScale
    ], armor, yaw, {
      rotation: quatMultiply(quatPitch(pose.sternumPitch), quatRoll(pose.lateralBend * 0.22)),
      metalness: 0.63
    });
    drawEllipsoid([0, centerY + 0.004, 0.299], [
      0.057 * pose.widthScale,
      0.157 * pose.heightScale,
      0.043 * pose.depthScale
    ], armor, yaw, {
      rotation: quatPitch(pose.sternumPitch * 0.75),
      metalness: 0.58
    });

    // Filetes claviculares e inferiores acompanham o volume peitoral. A folga
    // central permanece estreita para as placas não colidirem na respiração.
    drawSegment([-0.278, centerY + 0.105 + pose.clavicleLift, 0.226], [-0.055, centerY + 0.145 + pose.clavicleLift, 0.296], 0.009, 0.006, COLORS.goldLight, yaw, { metalness: 0.68 });
    drawSegment([0.278, centerY + 0.105 + pose.clavicleLift, 0.226], [0.055, centerY + 0.145 + pose.clavicleLift, 0.296], 0.009, 0.006, COLORS.goldLight, yaw, { metalness: 0.68 });
    drawSegment([-0.282, centerY - 0.110, 0.226], [-0.065, centerY - 0.142, 0.286], 0.006, 0.0045, COLORS.gold, yaw, { metalness: 0.62 });
    drawSegment([0.282, centerY - 0.110, 0.226], [0.065, centerY - 0.142, 0.286], 0.006, 0.0045, COLORS.gold, yaw, { metalness: 0.62 });

    // Núcleo arcano central fixado ao esterno, mantendo a identidade da classe.
    drawEllipsoid([0, centerY + 0.022, 0.354], [0.083, 0.10 * pose.heightScale, 0.035], COLORS.purpleGlow, yaw, {
      metalness: 0.45, emissive: 0.19
    });
    drawEllipsoid([0, centerY + 0.022, 0.390], [0.037, 0.052 * pose.heightScale, 0.018], [0.88, 0.84, 1.0], yaw, {
      metalness: 0.32, emissive: 0.26
    });
  }

  function drawShoulderRegion(yaw, pose, side, lift = 0) {
    if (!pose) return;
    const x = side * 0.405;
    const armor = slotColor(side < 0 ? 'leftShoulder' : 'rightShoulder', slotColor('shoulders', COLORS.armorDark));
    const lightArmor = side < 0
      ? slotColor('leftShoulder', slotColor('shoulders', COLORS.armorLight))
      : slotColor('rightShoulder', slotColor('shoulders', COLORS.armorLight));
    const E = (position, dimensions, color, options = {}) =>
      drawShoulderEllipsoid([position[0], position[1] + lift, position[2]], dimensions, color, yaw, pose, options);
    const S = (from, to, radiusA, radiusB, color, options = {}) =>
      drawShoulderSegment(
        [from[0], from[1] + lift, from[2]], [to[0], to[1] + lift, to[2]],
        radiusA, radiusB, color, yaw, pose, options
      );

    // Deltoide sob a proteção: volume contínuo com o braço, sem parecer uma
    // esfera colada na lateral do tórax.
    E([x, 1.565, 0.005], [0.158, 0.166, 0.163], COLORS.clothLight, { metalness: 0.045 });
    E([x, 1.548, -0.018], [0.184, 0.139, 0.172], COLORS.armorDark, { metalness: 0.46 });

    // Ombreira em três volumes sobrepostos: base articulada, cúpula e escudo
    // frontal. O encaixe acompanha a rotação do ombro em todos os eixos.
    E([x, 1.615, 0.045], [0.207, 0.137, 0.205], armor, { metalness: 0.55 });
    E([x, 1.665, 0.096], [0.169, 0.092, 0.161], lightArmor, { metalness: 0.67 });
    E([x + side * 0.126, 1.595, 0.062], [0.071, 0.115, 0.145], COLORS.armorDark, { metalness: 0.50 });

    // Nervura superior e filete de contorno dão leitura de placa forjada.
    S([x - side * 0.132, 1.682, 0.112], [x, 1.732, 0.145], 0.012, 0.0075, COLORS.goldLight, { metalness: 0.72 });
    S([x, 1.732, 0.145], [x + side * 0.133, 1.682, 0.112], 0.0075, 0.012, COLORS.goldLight, { metalness: 0.72 });
    S([x - side * 0.17, 1.612, 0.182], [x + side * 0.17, 1.612, 0.182], 0.006, 0.006, COLORS.gold, { metalness: 0.62 });

    // Rebites e pequeno emblema lateral, mantidos fora da folga do peitoral.
    E([x + side * 0.112, 1.642, 0.218], [0.022, 0.025, 0.014], COLORS.goldLight, { metalness: 0.72 });
    E([x - side * 0.112, 1.642, 0.218], [0.018, 0.021, 0.012], COLORS.gold, { metalness: 0.68 });

    // Junta inferior flexível: permite que o braço gire sem a placa atravessar
    // o peitoral ou ficar visualmente suspensa.
    S([x - side * 0.105, 1.505, 0.105], [x - side * 0.06, 1.438, 0.116], 0.012, 0.009, COLORS.armorDark, { metalness: 0.48 });
    S([x + side * 0.105, 1.505, 0.105], [x + side * 0.06, 1.438, 0.116], 0.012, 0.009, COLORS.armorDark, { metalness: 0.48 });
  }

  function drawUpperArmRegion(yaw, pose, side, shoulder, elbow, lift = 0) {
    if (!pose) return;
    const mid = [
      shoulder[0] * 0.47 + elbow[0] * 0.53,
      shoulder[1] * 0.47 + elbow[1] * 0.53 + lift,
      shoulder[2] * 0.47 + elbow[2] * 0.53
    ];
    const from = [shoulder[0], shoulder[1] + lift, shoulder[2]];
    const to = [elbow[0], elbow[1] + lift, elbow[2]];
    const bicepsCenter = [mid[0], mid[1] + 0.008, mid[2] + 0.073];
    const tricepsCenter = [mid[0], mid[1] - 0.012, mid[2] - 0.057];
    const brachialisCenter = [mid[0] + side * 0.064, mid[1] - 0.038, mid[2] + 0.024];
    const bicepsDims = [0.079 * pose.bicepsBulge, 0.137 * pose.bicepsBulge, 0.061 * pose.bicepsBulge];
    const tricepsDims = [0.077 * pose.tricepsBulge, 0.151 * pose.tricepsBulge, 0.060 * pose.tricepsBulge];
    const brachialisDims = [0.045 * pose.brachialisBulge, 0.087 * pose.brachialisBulge, 0.043 * pose.brachialisBulge];

    // O bíceps ocupa a face anterior e fica mais cheio durante a flexão; o
    // tríceps define a massa posterior e firma na extensão do braço.
    drawShoulderAlignedEllipsoid(
      bicepsCenter, from, to, bicepsDims, COLORS.clothLight, yaw, pose.shoulderPose,
      { metalness: 0.035, twist: pose.upperArmTwist }
    );
    drawShoulderAlignedEllipsoid(
      tricepsCenter, from, to, tricepsDims, COLORS.cloth, yaw, pose.shoulderPose,
      { metalness: 0.025, twist: -pose.upperArmTwist * 0.72 }
    );
    drawShoulderAlignedEllipsoid(
      brachialisCenter, from, to, brachialisDims, COLORS.clothLight, yaw, pose.shoulderPose,
      { metalness: 0.035, twist: pose.upperArmTwist * 0.5 }
    );

    // Inserções proximais/distais suaves dão continuidade entre o deltoide,
    // as massas musculares e o cotovelo, sem criar uma junta esférica solta.
    const tendonStart = [mid[0], mid[1] - 0.072, mid[2] + 0.058];
    const tendonEnd = [elbow[0] * 0.86 + mid[0] * 0.14, elbow[1] * 0.86 + mid[1] * 0.14 + lift, elbow[2] * 0.86 + mid[2] * 0.14 + 0.040];
    drawShoulderSegment(tendonStart, tendonEnd, 0.018, 0.010, COLORS.cloth, yaw, pose.shoulderPose, { metalness: 0.025 });
  }

  function drawForearmRegion(yaw, pose, side, elbow, wrist, lift = 0) {
    if (!pose) return;
    const forearmSlot = side < 0 ? 'leftForearm' : 'rightForearm';
    const legacySlot = side < 0 ? 'leftArm' : 'rightArm';
    const armor = slotColor(forearmSlot, slotColor('forearms', slotColor(legacySlot, COLORS.armor)));
    const lightArmor = slotColor(forearmSlot, slotColor('forearms', slotColor(legacySlot, COLORS.armorLight)));
    const from = [elbow[0], elbow[1] + lift, elbow[2]];
    const to = [wrist[0], wrist[1] + lift, wrist[2]];
    const axisLength = length3(sub3(to, from));
    if (axisLength < 0.04) return;
    const pointAt = (t, offsetX = 0, offsetZ = 0) => {
      const base = [
        lerp(from[0], to[0], t),
        lerp(from[1], to[1], t),
        lerp(from[2], to[2], t)
      ];
      base[0] += offsetX;
      base[2] += offsetZ;
      return base;
    };
    const anteriorOffset = 0.039;
    const posteriorOffset = -0.029;

    // Massa de base em tecido: mantém o contorno orgânico entre o cotovelo e
    // o punho. Os volumes anatômicos ficam aparentes nas laterais do brace.
    drawShoulderSegment(from, to, 0.105, 0.082, COLORS.clothLight, yaw, pose.shoulderPose, { metalness: 0.045 });
    drawShoulderAlignedEllipsoid(
      pointAt(0.52, 0, anteriorOffset), from, to,
      [0.063 * pose.flexorBulge, axisLength * 0.285, 0.043 * pose.flexorBulge],
      COLORS.clothLight, yaw, pose.shoulderPose,
      { metalness: 0.035, twist: pose.forearmTwist }
    );
    drawShoulderAlignedEllipsoid(
      pointAt(0.45, 0, posteriorOffset), from, to,
      [0.060 * pose.extensorBulge, axisLength * 0.265, 0.039 * pose.extensorBulge],
      COLORS.cloth, yaw, pose.shoulderPose,
      { metalness: 0.03, twist: -pose.forearmTwist * 0.72 }
    );
    drawShoulderAlignedEllipsoid(
      pointAt(0.34, side * 0.041, 0.012), from, to,
      [0.041 * pose.brachioradialisBulge, axisLength * 0.245, 0.034 * pose.brachioradialisBulge],
      COLORS.clothLight, yaw, pose.shoulderPose,
      { metalness: 0.035, twist: pose.forearmTwist * 0.58 }
    );

    // Inserções tendíneas discretas acompanham a transição distal dos grupos
    // flexor/extensor, sem invadir a articulação do punho.
    drawShoulderSegment(
      pointAt(0.27, side * 0.016, 0.035), pointAt(0.83, side * 0.025, 0.018),
      0.012, 0.0065, COLORS.cloth, yaw, pose.shoulderPose, { metalness: 0.025 }
    );
    drawShoulderSegment(
      pointAt(0.22, -side * 0.025, -0.022), pointAt(0.79, -side * 0.018, -0.018),
      0.010, 0.0055, COLORS.clothLight, yaw, pose.shoulderPose, { metalness: 0.025 }
    );

    // Braçadeira modular: uma placa dorsal principal com duas seções menores.
    // A rotação longitudinal acompanha a pronação/supinação calculada no rig.
    drawShoulderAlignedEllipsoid(
      pointAt(0.52, 0, 0.077), from, to,
      [0.091, axisLength * 0.365, 0.031], armor, yaw, pose.shoulderPose,
      { metalness: 0.66, twist: pose.forearmTwist }
    );
    drawShoulderAlignedEllipsoid(
      pointAt(0.25, 0, 0.071), from, to,
      [0.079, axisLength * 0.105, 0.027], lightArmor, yaw, pose.shoulderPose,
      { metalness: 0.61, twist: pose.forearmTwist }
    );
    drawShoulderAlignedEllipsoid(
      pointAt(0.78, 0, 0.064), from, to,
      [0.074, axisLength * 0.095, 0.023], slotColor(forearmSlot, COLORS.armorDark), yaw, pose.shoulderPose,
      { metalness: 0.58, twist: pose.forearmTwist }
    );

    // Nervura dourada central e trilhos laterais definem a leitura de armadura
    // sem transformar o antebraço numa manga cilíndrica uniforme.
    drawShoulderSegment(
      pointAt(0.30, 0, 0.108), pointAt(0.72, 0, 0.101),
      0.0065, 0.0045, COLORS.goldLight, yaw, pose.shoulderPose, { metalness: 0.74 }
    );
    drawShoulderSegment(
      pointAt(0.27, side * 0.066, 0.071), pointAt(0.70, side * 0.060, 0.060),
      0.008, 0.005, COLORS.armorDark, yaw, pose.shoulderPose, { metalness: 0.52 }
    );
    drawShoulderSegment(
      pointAt(0.27, -side * 0.066, 0.071), pointAt(0.70, -side * 0.060, 0.060),
      0.008, 0.005, COLORS.armorDark, yaw, pose.shoulderPose, { metalness: 0.52 }
    );

    // Aro proximal absorve a folga do cotovelo; o aro distal termina antes do
    // punho para não interferir com a futura etapa das mãos/luvas.
    const proximalL = pointAt(0.13, -side * 0.076, 0.018);
    const proximalR = pointAt(0.13, side * 0.076, 0.018);
    drawShoulderSegment(proximalL, proximalR, 0.012, 0.012, COLORS.gold, yaw, pose.shoulderPose, { metalness: 0.62 });
    const distalL = pointAt(0.87, -side * 0.061, 0.012);
    const distalR = pointAt(0.87, side * 0.061, 0.012);
    drawShoulderSegment(distalL, distalR, 0.010, 0.010, COLORS.armorLight, yaw, pose.shoulderPose, { metalness: 0.58 });
  }

  function drawHandRegion(yaw, pose, side, wrist, lift = 0) {
    if (!pose || !Array.isArray(wrist)) return;
    const sideSign = side < 0 ? -1 : 1;
    const handSlot = sideSign < 0 ? 'leftHand' : 'rightHand';
    const palmSlot = sideSign < 0 ? 'leftPalm' : 'rightPalm';
    const gauntletSlot = sideSign < 0 ? 'leftGauntlet' : 'rightGauntlet';
    const gloveColor = slotColor(handSlot, slotColor('hands', COLORS.clothLight));
    const armorColor = slotColor(gauntletSlot, slotColor(palmSlot, COLORS.armorDark));
    const armorLight = slotColor(gauntletSlot, COLORS.armorLight);
    const armorDeep = slotColor(gauntletSlot, COLORS.armorDark);
    const grip = pose.gripStrength;
    const mainGrip = grip > 0.55;
    // A mão direita envolve o cabo no mesmo ponto geométrico usado pela espada.
    // A esquerda repousa ligeiramente mais baixa, sem fingir segurar um objeto.
    const origin = mainGrip
      ? [wrist[0] + 0.035, wrist[1] + 0.020 + lift, wrist[2] + 0.060]
      : [wrist[0], wrist[1] - 0.027 + lift, wrist[2] + 0.026];
    const roll = Number(pose.handRoll) || 0;
    const c = Math.cos(roll);
    const sn = Math.sin(roll);
    const P = (x, y, z) => [
      origin[0] + x * c + z * sn,
      origin[1] + y + pose.breath,
      origin[2] - x * sn + z * c
    ];
    const E = (point, dimensions, color, options = {}) =>
      drawShoulderEllipsoid(point, dimensions, color, yaw, pose.shoulderPose, {
        metalness: options.metalness ?? 0.08,
        emissive: options.emissive ?? 0,
        rotation: quatYaw(roll)
      });
    const S = (from, to, radiusA, radiusB, color, options = {}) =>
      drawShoulderSegment(from, to, radiusA, radiusB, color, yaw, pose.shoulderPose, {
        metalness: options.metalness ?? 0.08,
        emissive: options.emissive ?? 0
      });

    // Palma acolchoada: o volume de base continua conectado ao punho e recebe
    // placas dorsais menores para que a luva não pareça uma esfera metálica.
    E(P(0, -0.004, 0.010), [0.079, 0.091, 0.057], gloveColor, { metalness: 0.045 });
    E(P(0, 0.004, 0.047), [0.063, 0.056, 0.018], armorColor, { metalness: 0.56 });
    E(P(0, 0.008, 0.061), [0.043, 0.034, 0.010], armorLight, { metalness: 0.66 });
    S(P(-0.055, 0.020, 0.047), P(0.055, 0.020, 0.047), 0.006, 0.006, COLORS.gold, { metalness: 0.70 });
    E(P(0, 0.029, 0.060), [0.012, 0.013, 0.008], COLORS.goldLight, { metalness: 0.72 });

    // Quatro dedos articulados. Cada falange tem seu próprio segmento e junta;
    // o curl fecha progressivamente em torno do punho da arma, não em um arco rígido.
    const fingerOffsets = [0.043, 0.014, -0.014, -0.041].map(value => value * sideSign);
    const fingerRadii = [0.0145, 0.0150, 0.0140, 0.0125];
    for (let index = 0; index < 4; index++) {
      const x = fingerOffsets[index];
      const curl = pose.fingerCurl[index];
      const spread = (index - 1.5) * pose.fingerSpread;
      const knuckle = P(x, -0.023, 0.030);
      const pip = P(x * 1.02 + spread, -0.048 - (1 - curl) * 0.022, 0.039 + curl * 0.018);
      const dip = P(x * 0.90 + spread * 0.66, -0.068 - (1 - curl) * 0.024 + curl * 0.019, 0.052 + curl * 0.038);
      const tip = P(x * 0.74 + spread * 0.32, -0.075 - (1 - curl) * 0.034 + curl * 0.032, 0.048 + curl * 0.064);
      const radius = fingerRadii[index];
      S(knuckle, pip, radius, radius * 0.86, gloveColor, { metalness: 0.05 });
      S(pip, dip, radius * 0.86, radius * 0.70, gloveColor, { metalness: 0.05 });
      S(dip, tip, radius * 0.70, radius * 0.43, gloveColor, { metalness: 0.05 });
      E(pip, [radius * 0.83, radius * 0.78, radius * 0.82], armorDeep, { metalness: 0.38 });
      E(dip, [radius * 0.68, radius * 0.66, radius * 0.70], armorDeep, { metalness: 0.36 });
      // Capas dorsais estreitas nas falanges proximais e médias.
      E(P(x * 0.99 + spread * 0.48, -0.035, 0.052), [radius * 0.82, 0.018, 0.008], armorLight, { metalness: 0.58 });
      E(P(x * 0.90 + spread * 0.72, -0.056 - (1 - curl) * 0.010, 0.066 + curl * 0.012), [radius * 0.62, 0.014, 0.007], armorColor, { metalness: 0.56 });
      E(tip, [radius * 0.45, radius * 0.48, radius * 0.46], gloveColor, { metalness: 0.035 });
    }

    // Polegar opositor: abre para a mão relaxada e cruza a palma quando há pegada.
    const opposition = pose.thumbOpposition;
    const thumbBase = P(sideSign * 0.056, 0.010, 0.022);
    const thumbKnuckle = P(sideSign * lerp(0.084, 0.058, opposition), -0.011, 0.039 + opposition * 0.012);
    const thumbMid = P(sideSign * lerp(0.093, 0.036, opposition), -0.030, 0.054 + opposition * 0.028);
    const thumbTip = P(sideSign * lerp(0.082, 0.012, opposition), -0.046 - pose.thumbCurl * 0.010, 0.057 + pose.thumbCurl * 0.045);
    S(thumbBase, thumbKnuckle, 0.018, 0.016, gloveColor, { metalness: 0.05 });
    S(thumbKnuckle, thumbMid, 0.016, 0.013, gloveColor, { metalness: 0.05 });
    S(thumbMid, thumbTip, 0.013, 0.009, gloveColor, { metalness: 0.05 });
    E(thumbKnuckle, [0.014, 0.014, 0.014], armorDeep, { metalness: 0.38 });
    E(thumbMid, [0.012, 0.012, 0.011], armorColor, { metalness: 0.52 });
    E(P(sideSign * lerp(0.084, 0.058, opposition), -0.011, 0.051 + opposition * 0.012), [0.012, 0.020, 0.007], armorLight, { metalness: 0.62 });
    E(thumbTip, [0.009, 0.010, 0.010], gloveColor, { metalness: 0.04 });

    // Pequena placa no dorso da mão e articulações visíveis entre a luva e os dedos.
    const knuckleBarA = P(-0.052, -0.004, 0.055);
    const knuckleBarB = P(0.052, -0.004, 0.055);
    S(knuckleBarA, knuckleBarB, 0.008, 0.008, armorDeep, { metalness: 0.58 });
    for (let index = 0; index < 4; index++) {
      E(P(fingerOffsets[index], -0.022, 0.048), [0.010, 0.011, 0.007], armorLight, { metalness: 0.62 });
    }
  }

  function drawCharacter(data) {
    activeNeckPose = null;
    activeHeadPose = null;
    const time = Number(data.time) || 0;
    const yaw = Math.PI * 0.5 - (Number(data.facingAngle) || 0);
    const moving = Boolean(data.moving);
    const legPhase = Number(data.walkPhase) || 0;
    const movementSpeed = Number(data.movementSpeed) || LEG_GAIT.walk.baseSpeed;
    const requestRun = normalizeRunBlend(data.runBlend ?? data.running);
    const sprintBlend = clamp01(Number(data.sprintBlend) || 0);
    // runBlend efetivo: walk → jog (pré-corrida) → run (plena após ~1 s).
    const runBlend = locomotionAmount(requestRun, sprintBlend);
    const runPose = sampleRunPose(requestRun, legPhase, sprintBlend);
    // A pelve lê a carga alternada dos dois pés e conduz o centro de massa.
    // Seu blend de entrada/saída é o mesmo já utilizado para suavizar a passada.
    const phase = legPhase;
    const stride = moving ? Math.sin(phase) : 0;
    const swingA = moving ? Math.sin(phase) * runPose.armSwing : Math.sin(time * 0.0017) * 0.012;
    const swingB = moving ? Math.sin(phase + Math.PI) * runPose.armSwing : -Math.sin(time * 0.0017) * 0.012;
    const idleBob = Math.sin(time * 0.0022) * 0.009;
    const walkBob = moving ? Math.abs(Math.sin(phase * 2)) * lerp(0.016, 0.020, runBlend) : idleBob;
    const footImpact = moving ? sampleFootImpact(legPhase, runBlend) : { net: 0, landing: 0 };
    // Impacto dos pés: o corpo desce no contato e sobe no voo (rootBounce).
    const impactBob = -footImpact.net * lerp(0.55, 1.0, runBlend);
    const bob = walkBob + runPose.rootBounce + impactBob;
    const jump = Math.max(0, Number(data.jumpHeight) || 0) * 0.21;
    const attackPose = data.attackPose || {};
    const actionArm = (Number(attackPose.armSwing) || 0) * 0.0045;
    const timestamp = Number(data.time) || 0;
    const frameSeconds = lastGaitTimestamp === null
      ? 1 / 60
      : Math.max(0, Math.min(0.06, (timestamp - lastGaitTimestamp) / 1000));
    lastGaitTimestamp = timestamp;
    const gaitTarget = moving ? 1 : 0;
    const blendRate = moving ? 10.5 : 7.5;
    gaitBlend += (gaitTarget - gaitBlend) * (1 - Math.exp(-blendRate * frameSeconds));
    gaitBlend = clamp01(gaitBlend);
    const pelvisPose = samplePelvisPose(legPhase, runBlend, gaitBlend);
    const glutePose = sampleGlutePose(legPhase, runBlend, gaitBlend);
    const abdomenPose = sampleAbdomenPose(legPhase, runBlend, gaitBlend, time, pelvisPose);
    const chestPose = sampleChestPose(legPhase, runBlend, gaitBlend, time, pelvisPose, abdomenPose);
    const shoulderPoses = sampleShoulderPose(legPhase, runBlend, gaitBlend, time, chestPose);
    const neckPose = sampleNeckPose(legPhase, runBlend, gaitBlend, time, chestPose, shoulderPoses);
    const headPose = sampleHeadPose(legPhase, runBlend, gaitBlend, neckPose);
    const eyePose = sampleEyePose(time, gaitBlend, runBlend);
    const upperArmPoses = {
      left: sampleUpperArmPose(legPhase, -1, runBlend, gaitBlend, time, shoulderPoses.left),
      right: sampleUpperArmPose(legPhase, 1, runBlend, gaitBlend, time, shoulderPoses.right)
    };
    const forearmPoses = {
      left: sampleForearmPose(legPhase, -1, runBlend, gaitBlend, time, upperArmPoses.left, shoulderPoses.left),
      right: sampleForearmPose(legPhase, 1, runBlend, gaitBlend, time, upperArmPoses.right, shoulderPoses.right)
    };
    const handPoses = {
      left: sampleHandPose(legPhase, -1, runBlend, gaitBlend, time, forearmPoses.left, equipment.offHand ? 0.88 : 0.16),
      right: sampleHandPose(legPhase, 1, runBlend, gaitBlend, time, forearmPoses.right, data.consumableUse ? 0.72 : 0.98)
    };
    const breathe = abdomenPose.breath;

    // As pernas terminam exatamente nos pontos de quadril transformados; o
    // renderizador não aplica a transformação da pelve duas vezes aos ossos.
    activePelvisPose = null;
    activeAbdomenPose = null;
    activeUpperBodyPose = null;
    activeChestPose = null;
    drawTankerLeg(-1, legPhase, movementSpeed, gaitBlend, bob, jump, yaw, runBlend, pelvisPose);
    drawTankerLeg(1, legPhase + Math.PI, movementSpeed, gaitBlend, bob, jump, yaw, runBlend, pelvisPose);

    // A caixa torácica acompanha a pelve, mas devolve parte da rotação axial
    // aos ombros para conservar o contrabalanço natural do tronco.
    activePelvisPose = pelvisPose;
    activeAbdomenPose = abdomenPose;
    const torsoPose = makeUpperBodyPose(
      runPose.forwardLean * 0.78,
      runPose.lateralRoll - pelvisPose.sideTilt * 0.22 - abdomenPose.lateralBend * 0.16,
      -pelvisPose.axialTwist * 0.42 - (abdomenPose.axialCounterRotation || 0) * 0.25
    );
    activeUpperBodyPose = torsoPose;

    // Capa segue a cadeia pelve -> abdômen -> tórax, mantendo a fixação dorsal.
    drawCape(yaw, time, stride, bob + jump);

    // Pelve e glúteos não recebem a flexão abdominal: continuam no nó pélvico.
    activeUpperBodyPose = null;
    activeAbdomenPose = null;
    drawEllipsoid([0, 0.99 + bob + jump, 0], [0.32, 0.19, 0.235], COLORS.cloth, yaw, { metalness: 0.03 });
    drawGlutealRegion(yaw, glutePose, bob + jump);
    drawEllipsoid([0, 1.045 + bob + jump, 0.018], [0.355, 0.075, 0.255], COLORS.gold, yaw, { metalness: 0.48 });
    drawEllipsoid([0, 1.045 + bob + jump, 0.266], [0.075, 0.072, 0.034], COLORS.purpleGlow, yaw, { metalness: 0.36, emissive: 0.10 });

    // O volume macio da cintura recebe a rotação abdominal; as placas flexíveis
    // são desenhadas sobre ele com amplitude própria e juntas estreitas.
    activeAbdomenPose = abdomenPose;
    activeUpperBodyPose = torsoPose;
    const torsoY = 1.36 + bob + jump + breathe * 0.32;
    drawEllipsoid([0, torsoY, 0], [0.375, 0.465, 0.255], COLORS.cloth, yaw, { metalness: 0.03 });
    activeUpperBodyPose = makeUpperBodyPose(
      runPose.forwardLean * 0.52,
      runPose.lateralRoll * 0.58 - abdomenPose.lateralBend * 0.10,
      -pelvisPose.axialTwist * 0.16
    );
    drawAbdomenRegion(yaw, abdomenPose, bob + jump);

    // Caixa torácica com nó próprio: recebe a onda do abdômen, mas estabiliza
    // o esterno e os dois lados peitorais com amplitudes menores.
    activeUpperBodyPose = torsoPose;
    activeChestPose = chestPose;
    drawChestRegion(yaw, chestPose, torsoY);
    // Mantém o nó torácico ativo para que cintura escapular, braços e arma
    // permaneçam presos à caixa torácica enquanto cada ombro articula localmente.

    // Ombros passam a ter articulação escapular própria. A ombreira, o volume
    // do deltoide e o úmero inicial compartilham o mesmo pivô de cada lado.
    const leftShoulder = [-0.405, 1.55 + bob + jump, 0];
    const rightShoulder = [0.405, 1.55 + bob + jump, 0];
    const leftShoulderPose = shoulderPoses.left;
    const rightShoulderPose = shoulderPoses.right;
    drawShoulderRegion(yaw, leftShoulderPose, -1, bob + jump);
    drawShoulderRegion(yaw, rightShoulderPose, 1, bob + jump);

    // A oscilação que antes acontecia apenas nas coordenadas do cotovelo e do
    // punho agora é dividida entre balanço do braço e rotação da articulação.
    // Balanço fluido: onda com harmônico + viés à frente; cotovelo sobe no avanço.
    const fluidSwingA = fluidWave(phase, lerp(0.08, 0.16, runBlend)) * runPose.armSwing;
    const fluidSwingB = fluidWave(phase + Math.PI, lerp(0.08, 0.16, runBlend)) * runPose.armSwing;
    const elbowZ = (swing) => 0.05 + swing * lerp(0.48, 0.68, runBlend)
      + Math.max(0, swing) * lerp(0.14, 0.26, runBlend);
    const elbowY = (swing) => 1.22 + bob + jump - Math.max(0, swing) * lerp(0.045, 0.09, runBlend);
    const leftElbow = [-0.50 - Math.abs(fluidSwingB) * 0.035, elbowY(fluidSwingB), elbowZ(fluidSwingB)];
    const rightElbow = [0.50 + Math.abs(fluidSwingA) * 0.035, elbowY(fluidSwingA), elbowZ(fluidSwingA) + actionArm];
    const leftWrist = [
      leftElbow[0] + forearmPoses.left.wristOffset[0],
      leftElbow[1] + forearmPoses.left.wristOffset[1],
      leftElbow[2] + forearmPoses.left.wristOffset[2]
    ];
    const rightWrist = [
      rightElbow[0] + forearmPoses.right.wristOffset[0],
      rightElbow[1] + forearmPoses.right.wristOffset[1],
      rightElbow[2] + forearmPoses.right.wristOffset[2] + actionArm
    ];
    drawShoulderSegment(leftShoulder, leftElbow, 0.13, 0.105, COLORS.clothLight, yaw, leftShoulderPose, { metalness: 0.05 });
    drawShoulderSegment(rightShoulder, rightElbow, 0.13, 0.105, COLORS.clothLight, yaw, rightShoulderPose, { metalness: 0.05 });
    drawUpperArmRegion(yaw, { ...upperArmPoses.left, shoulderPose: leftShoulderPose }, -1, leftShoulder, leftElbow, 0);
    drawUpperArmRegion(yaw, { ...upperArmPoses.right, shoulderPose: rightShoulderPose }, 1, rightShoulder, rightElbow, 0);
    drawShoulderEllipsoid(leftElbow, [0.12, 0.12, 0.12], COLORS.armorDark, yaw, leftShoulderPose, { metalness: 0.42 });
    drawShoulderEllipsoid(rightElbow, [0.12, 0.12, 0.12], COLORS.armorDark, yaw, rightShoulderPose, { metalness: 0.42 });
    drawForearmRegion(yaw, { ...forearmPoses.left, shoulderPose: leftShoulderPose }, -1, leftElbow, leftWrist, 0);
    drawForearmRegion(yaw, { ...forearmPoses.right, shoulderPose: rightShoulderPose }, 1, rightElbow, rightWrist, 0);
    drawShoulderEllipsoid(leftWrist, [0.095, 0.085, 0.09], COLORS.armorDark, yaw, leftShoulderPose, { metalness: 0.4 });
    drawShoulderEllipsoid(rightWrist, [0.095, 0.085, 0.09], COLORS.armorDark, yaw, rightShoulderPose, { metalness: 0.4 });
    // Punhos: aro de transição reduzido; a palma e os dedos são desenhados
    // separadamente após a arma para que a pegada envolva visualmente o cabo.
    drawShoulderEllipsoid(leftWrist, [0.073, 0.068, 0.068], COLORS.gold, yaw, leftShoulderPose, { metalness: 0.54 });
    drawShoulderEllipsoid(rightWrist, [0.073, 0.068, 0.068], COLORS.gold, yaw, rightShoulderPose, { metalness: 0.54 });

    // Pescoço e crânio são dois elos próprios: a cervical absorve a oscilação
    // torácica e o crânio recebe estabilização adicional, sem detalhes faciais.
    activeNeckPose = neckPose;
    activeHeadPose = headPose;
    drawHead(yaw, time, bob + jump + breathe, eyePose);
    activeNeckPose = null;
    activeHeadPose = null;

    // Equipamento da mão principal é uma entidade geométrica independente.
    if (data.consumableUse) drawPotion(yaw, rightWrist, data.consumableProgress || 0, data.consumableUse.kind, rightShoulderPose);
    else drawSword(yaw, rightWrist, attackPose, time, rightShoulderPose);
    drawHandRegion(yaw, { ...handPoses.left, shoulderPose: leftShoulderPose }, -1, leftWrist, bob + jump);
    drawHandRegion(yaw, { ...handPoses.right, shoulderPose: rightShoulderPose }, 1, rightWrist, bob + jump);

    // Manto e placas são procedurais; os pontos de encaixe públicos permitem
    // adicionar armaduras cosméticas sem alterar o rig ou as animações-base.
    activeChestPose = null;
    activeNeckPose = null;
    activeHeadPose = null;
    activeUpperBodyPose = null;
    activeAbdomenPose = null;
    activePelvisPose = null;
  }

  function render(data = {}) {
    if (!ensureInitialized()) {
      stats.fallbacks++;
      return false;
    }
    const startedAt = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    try {
      // Modo de inspeção (opcional): enquadra a cabeça em escala grande.
      const inspect = data.inspect && typeof data.inspect === 'object' ? data.inspect : null;
      const inspectView = inspect ? findHeadInspectionView(inspect.view || 'front') : null;
      const inspection = inspectView ? headInspectionCamera(inspectView) : null;
      setRenderSize(inspect ? inspect.size : TARGET_SIZE);
      gl.viewport(0, 0, renderSize, renderSize);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.useProgram(program);
      currentViewProjection = buildRendererMatrices(inspection);
      gl.uniform3fv(currentLocations.lightDirection, normalize3([-0.48, 0.82, 0.62]));
      gl.uniform3fv(currentLocations.cameraPosition, inspection ? inspection.eye : [0.10, 2.48, 6.45]);
      // yaw do personagem = π/2 − facingAngle; a vista de inspeção define o yaw desejado.
      drawCharacter(inspectView ? { ...data, facingAngle: Math.PI * 0.5 - inspectView.characterYaw } : data);
      const context = data.context;
      if (!context || typeof context.drawImage !== 'function') throw new Error('Contexto Canvas 2D ausente para compor o Magic Tanker.');
      if (inspect) {
        // Inspeção: desenha a imagem inteira na posição pedida, sem a escala do jogo.
        const destination = Math.max(48, Number(inspect.displaySize) || renderSize);
        context.save();
        context.drawImage(canvas, Number(data.x) || 0, Number(data.y) || 0, destination, destination);
        context.restore();
      } else {
        const scale = Math.max(0.48, Math.min(1.68, Number(data.scale) || 1));
        const size = 73 * scale;
        const groundX = Number(data.x) || 0;
        const groundY = Number(data.y) || 0;
        context.save();
        context.drawImage(canvas, groundX - size * 0.5, groundY - size * 0.87, size, size);
        context.restore();
      }
      stats.renders++;
      stats.lastRenderMs = Math.max(0, (typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt);
      return true;
    } catch (error) {
      lastError = String(error?.message || error);
      stats.fallbacks++;
      return false;
    }
  }

  function getHeadInspectionViews() {
    return HEAD_INSPECTION_VIEWS;
  }

  function setEquipment(slot, definition) {
    if (!Object.prototype.hasOwnProperty.call(EQUIPMENT_SLOTS, slot)) {
      throw new TypeError(`Slot de equipamento desconhecido: ${slot}`);
    }
    if (definition == null) delete equipment[slot];
    else if (typeof definition !== 'object' || Array.isArray(definition)) {
      throw new TypeError('A definição do equipamento precisa ser um objeto ou null.');
    } else equipment[slot] = Object.freeze({ ...definition });
    return getEquipment();
  }

  function getEquipment() {
    return Object.freeze({ ...equipment });
  }

  function getAttachmentPoints() {
    return EQUIPMENT_SLOTS;
  }

  function getDiagnostics() {
    return Object.freeze({ ...stats, initialized, lastError, slots: Object.keys(EQUIPMENT_SLOTS).length });
  }

  window.LimiarMagicTanker3D = Object.freeze({
    render,
    setEquipment,
    getEquipment,
    getAttachmentPoints,
    getDiagnostics,
    sampleLegStep,
    sampleFootPose,
    sampleFootImpact,
    footGroundAnchorHeight,
    sampleRunPose,
    samplePelvisPose,
    sampleGlutePose,
    sampleAbdomenPose,
    sampleChestPose,
    sampleNeckPose,
    sampleHeadPose,
    sampleEyePose,
    buildCraniumMeshData,
    buildMandibleMeshData,
    sampleMandibleSpine,
    getHeadInspectionViews,
    projectHeadPoint,
    headLandmarks: HEAD_LANDMARKS,
    sampleShoulderPose,
    sampleUpperArmPose,
    sampleForearmPose,
    sampleHandPose,
    getCycleDistance,
    locomotionAmount,
    gaitProfile,
    version: '0.8.21-head-review'
  });
})();
