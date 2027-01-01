import * as THREE from 'three';
import sw001StudioBackground from '../assets/sw001-bg.jpg';

/**
 * Red Studio S-WORLD 001 — reference frame and stage reproduction of the
 * "SW001 Studio livestream 3D" HTML source (984 × 1474 projection frame).
 */
export const RED_STUDIO_REF = {
  w: 984,
  h: 1474,
  f: 1711,
  cx: 492,
  cy: 536,
  camH: 1.7,
} as const;

/** Fixed home view used by the HTML studio scene. */
export const RED_STUDIO_VIEW = {
  h: 2.02,
  cy: 445,
} as const;

/**
 * Wall distance used by RedLightingManager inside the light-rig local space.
 * The light rig is offset by RED_STUDIO_LIGHT_RIG_POSITION so this maps onto
 * the new projected room's back wall behind the S-WORLD 001 mark.
 */
export const RED_STUDIO_WALL_Z = -4.2;

/** Offset that maps the legacy Red light-rig coordinates onto the new studio. */
export const RED_STUDIO_LIGHT_RIG_POSITION = {
  x: -0.08,
  y: 0,
  z: -5.45,
} as const;

export interface RedHtmlSpot {
  model: THREE.Group;
  beam: THREE.Mesh<THREE.CylinderGeometry, THREE.ShaderMaterial>;
  beamMat: THREE.ShaderMaterial;
  glow: THREE.Sprite;
  glowMat: THREE.SpriteMaterial;
  lensMat: THREE.MeshBasicMaterial;
}

export interface RedStudioSceneComponents {
  root: THREE.Group;
  stage: THREE.Group;
  petals: THREE.Group;
  rug: THREE.Mesh;
  dummy: THREE.Group;
  wall: THREE.Mesh;
  floor: THREE.Mesh;
  htmlSpot: RedHtmlSpot;
  tableTopY: number;
  platformTopY: number;
  stepY: number;
}

export function applyRedStudioRefProjection(
  camera: THREE.PerspectiveCamera,
  width: number,
  height: number,
  zoomPercent: number
) {
  const safeZoom = THREE.MathUtils.clamp(zoomPercent, 50, 150) / 100;
  const ref = RED_STUDIO_REF;
  const view = RED_STUDIO_VIEW;
  const s = Math.min(width / ref.w, height / ref.h) * safeZoom;
  const k = ref.f * s;
  const n = camera.near;
  const pcx = width / 2 + (ref.cx - ref.w / 2) * s;
  const pcy = (height - ref.h * s) / 2 + view.cy * s;

  camera.position.set(0, view.h, 0);
  camera.lookAt(0, view.h, -6);
  camera.aspect = width / height;
  camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(height / 2 / k));
  camera.projectionMatrix.makePerspective(
    (-pcx / k) * n,
    ((width - pcx) / k) * n,
    (pcy / k) * n,
    (-(height - pcy) / k) * n,
    n,
    camera.far
  );
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
}

export function buildRedLivestreamStudioScene(options: {
  isSoftwareGl: boolean;
  maxAnisotropy: number;
}): RedStudioSceneComponents {
  const ref = RED_STUDIO_REF;
  const maxAniso = options.isSoftwareGl ? 1 : Math.min(8, options.maxAnisotropy || 4);

  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  /* ---------- Vân gỗ tự nhiên, hơi cũ (port nguyên từ HTML) ---------- */
  const woodTexture = (base: string) => {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 256;
    const g = c.getContext('2d')!;
    g.fillStyle = base;
    g.fillRect(0, 0, 1024, 256);
    for (let i = 0; i < 40; i++) {
      g.fillStyle =
        rnd() < 0.5
          ? `rgba(70,35,10,${0.04 + rnd() * 0.07})`
          : `rgba(255,220,160,${0.03 + rnd() * 0.07})`;
      g.beginPath();
      g.ellipse(rnd() * 1024, rnd() * 256, 60 + rnd() * 220, 6 + rnd() * 30, 0, 0, 7);
      g.fill();
    }
    for (let i = 0; i < 120; i++) {
      const y0 = rnd() * 256;
      const amp = 1 + rnd() * 5;
      const ph = rnd() * 7;
      const k = 0.004 + rnd() * 0.012;
      g.strokeStyle = `rgba(75,38,12,${0.08 + rnd() * 0.3})`;
      g.lineWidth = 0.5 + rnd() * 1.8;
      g.beginPath();
      for (let x = 0; x <= 1024; x += 16) {
        const y = y0 + Math.sin(x * k + ph) * amp;
        if (x) g.lineTo(x, y);
        else g.moveTo(x, y);
      }
      g.stroke();
    }
    for (let i = 0; i < 5; i++) {
      const x = rnd() * 1024;
      const y = rnd() * 256;
      for (let r = 10; r > 1; r -= 2.5) {
        g.strokeStyle = 'rgba(70,32,10,.35)';
        g.beginPath();
        g.ellipse(x, y, r * 2, r * 0.8, 0, 0, 7);
        g.stroke();
      }
      g.fillStyle = 'rgba(60,28,10,.6)';
      g.beginPath();
      g.ellipse(x, y, 5, 3, 0, 0, 7);
      g.fill();
    }
    for (let i = 0; i < 260; i++) {
      g.fillStyle = rnd() < 0.5 ? 'rgba(255,232,190,.22)' : 'rgba(50,25,8,.25)';
      g.fillRect(rnd() * 1024, rnd() * 256, 2 + rnd() * 26, 1 + rnd() * 1.4);
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = maxAniso;
    return t;
  };

  /* ---------- Phép chiếu từ ảnh nền chuẩn 984 × 1474 ---------- */
  const X = (sx: number, z: number) => ((sx - 48 - ref.cx) * z) / ref.f;
  const Y = (sy: number, z: number) => ref.camH - ((sy - 481 - ref.cy) * z) / ref.f;

  const woods = ['#b8602c', '#c56a30', '#a85427', '#cf7636'].map(
    (b) =>
      new THREE.MeshStandardMaterial({
        map: woodTexture(b),
        roughness: 0.42,
        metalness: 0,
      })
  );
  // HTML wood grade: gain [0.92, 0.95, 1.05], offset [-5, -5, 6] / 255.
  const woodGain = new THREE.Vector3(0.92, 0.95, 1.05);
  const woodOff = new THREE.Vector3(-5 / 255, -5 / 255, 6 / 255);
  woods.forEach((mat) => {
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.gain = { value: woodGain };
      shader.uniforms.off = { value: woodOff };
      shader.fragmentShader =
        'uniform vec3 gain, off;\n' +
        shader.fragmentShader.replace(
          '#include <colorspace_fragment>',
          '#include <colorspace_fragment>\n  gl_FragColor.rgb = clamp(gl_FragColor.rgb * gain + off, 0., 1.);'
        );
    };
  });
  const pickWood = () => woods[Math.floor(rnd() * woods.length)];

  const root = new THREE.Group();
  const stage = new THREE.Group();
  root.add(stage);

  const edgeMat = new THREE.LineBasicMaterial({
    color: '#2a1206',
    transparent: true,
    opacity: 0.4,
  });

  const grainUV = (geo: THREE.BoxGeometry, size: [number, number, number]) => {
    const p = geo.attributes.position;
    const n = geo.attributes.normal;
    const uv = geo.attributes.uv;
    const long = size.indexOf(Math.max(...size));
    const ou = rnd();
    const ov = rnd();
    for (let i = 0; i < p.count; i++) {
      const v = [p.getX(i), p.getY(i), p.getZ(i)];
      const nn = [Math.abs(n.getX(i)), Math.abs(n.getY(i)), Math.abs(n.getZ(i))];
      const face = nn.indexOf(Math.max(...nn));
      let a = [0, 1, 2].filter((k) => k !== face);
      if (a[1] === long) a = [a[1], a[0]];
      uv.setXY(i, v[a[0]] / 1.3 + ou, v[a[1]] / 0.34 + ov);
    }
  };

  const woodMesh = (sx: number, sy: number, sz: number, parent: THREE.Object3D = stage) => {
    const geo = new THREE.BoxGeometry(sx, sy, sz);
    grainUV(geo, [sx, sy, sz]);
    const m = new THREE.Mesh(geo, pickWood());
    m.castShadow = true;
    m.receiveShadow = true;
    m.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), edgeMat));
    parent.add(m);
    return m;
  };

  const box = (
    x1: number,
    x2: number,
    y1: number,
    y2: number,
    z1: number,
    z2: number,
    parent: THREE.Object3D = stage
  ) => {
    const m = woodMesh(x2 - x1, y2 - y1, z2 - z1, parent);
    m.position.set((x1 + x2) / 2, (y1 + y2) / 2, -(z1 + z2) / 2);
    return m;
  };

  const strut = (
    a: [number, number, number],
    b: [number, number, number],
    wide = 0.065,
    thick = 0.035
  ) => {
    const A = new THREE.Vector3(a[0], a[1], -a[2]);
    const B = new THREE.Vector3(b[0], b[1], -b[2]);
    const dir = B.clone().sub(A);
    const len = dir.length();
    dir.normalize();
    const m = woodMesh(len, wide, thick);
    const up = new THREE.Vector3()
      .crossVectors(new THREE.Vector3(0, 0, 1), dir)
      .normalize();
    m.quaternion.setFromRotationMatrix(
      new THREE.Matrix4().makeBasis(dir, up, new THREE.Vector3().crossVectors(dir, up))
    );
    m.position.copy(A).add(B).multiplyScalar(0.5);
  };

  /* ====== Bục chính ====== */
  const PT = 1.01;
  const PF = 5.6;
  const PB = 6.75;
  const PL = X(103, PF);
  const PR = X(938, PF);
  const PJ = X(418, PF);
  for (let i = 0; i < 5; i++) {
    const z = PF - 0.015 + i * 0.235;
    box(PL - 0.01, PJ - 0.002, PT - 0.035, PT, z, z + 0.232);
    box(PJ + 0.002, PR + 0.01, PT - 0.035, PT, z, z + 0.232);
  }
  box(PL, PJ - 0.002, PT - 0.14, PT - 0.035, PF, PF + 0.045);
  box(PJ + 0.002, PR, PT - 0.14, PT - 0.035, PF, PF + 0.045);
  box(PL, PR, PT - 0.14, PT - 0.035, PB - 0.045, PB);
  box(PL, PL + 0.045, PT - 0.14, PT - 0.035, PF + 0.045, PB - 0.045);
  box(PR - 0.045, PR, PT - 0.14, PT - 0.035, PF + 0.045, PB - 0.045);
  for (const [a, b] of [
    [103, 142],
    [893, 935],
  ]) {
    box(X(a, PF), X(b, PF), 0, PT - 0.035, PF, PF + 0.12);
  }
  for (const [a, b] of [
    [167, 200],
    [202, 236],
    [790, 815],
    [836, 867],
  ]) {
    box(X(a, 6.65), X(b, 6.65), 0, PT - 0.14, 6.65, 6.74);
  }
  box(X(236, 6.6), X(838, 6.6), 0.06, 0.16, 6.6, 6.65);
  strut([X(702, 6.55), Y(1272, 6.55), 6.55], [X(825, 6.55), Y(1405, 6.55), 6.55], 0.085, 0.04);
  for (const x of [PL + 0.02, PR - 0.06]) {
    box(x, x + 0.04, 0.1, 0.19, PF + 0.12, 6.65);
  }

  /* ====== Bậc dài thấp phía trước bục + hộp ====== */
  const ST = 0.14;
  const SF = 4.85;
  for (const [a, b] of [
    [-0.01, 524],
    [528, 962],
  ]) {
    const x1 = a < 0 ? X(10, SF) : X(a, SF);
    const x2 = X(b, SF);
    for (let i = 0; i < 3; i++) {
      box(x1, x2, ST - 0.035, ST, SF + i * 0.2, SF + i * 0.2 + 0.195);
    }
    box(x1 + 0.02, x2 - 0.02, ST - 0.085, ST - 0.035, SF + 0.02, SF + 0.05);
    for (const x of [x1 + 0.03, x2 - 0.08]) {
      for (const z of [SF + 0.03, SF + 0.5]) {
        box(x, x + 0.05, 0, ST - 0.035, z, z + 0.06);
      }
    }
  }
  box(X(444, 4.9), X(579, 4.9), ST, Y(1512, 4.9), 4.9, 5.22);
  box(X(443, 4.9), X(580, 4.9), Y(1512, 4.9), Y(1503, 4.9), 4.89, 5.23);
  box(X(20, 5.72), X(165, 5.72), ST, Y(1462, 5.72), 5.72, 6.2); // bục nhỏ bên trái

  /* ====== Bàn cao mép phải ====== */
  {
    const z = 5.55;
    const x1 = X(908, z);
    const x2 = X(1062, z);
    const top = Y(1192, z);
    box(x1, x2, top - 0.04, top, z, z + 0.45);
    box(x1 + 0.02, x2 - 0.02, top - 0.12, top - 0.04, z + 0.02, z + 0.05);
    for (const x of [x1 + 0.07, x2 - 0.13]) {
      for (const d of [0.03, 0.36]) {
        box(x, x + 0.065, 0, top - 0.04, z + d, z + d + 0.065);
      }
    }
    for (const d of [0.01, 0.43]) {
      box(x1 + 0.06, x2 - 0.06, 0.1, 0.18, z + d, z + d + 0.025);
    }
  }

  /* ====== Giàn cao + lan can ====== */
  const GF = 6.62;
  const GB = 6.98;
  const DT = Y(902, GF);
  const DB = Y(938, GF);
  const RT = Y(771, GB - 0.05);
  const RB = Y(805, GB - 0.05);
  box(X(198, 6.93), X(820, 6.93), RB, RT, 6.93, 6.99); // tay vịn
  for (const [a, b] of [
    [200, 228],
    [793, 820],
  ]) {
    box(X(a, 6.99), X(b, 6.99), 0, RB, 6.99, 7.08);
  }
  box(X(160, GF), X(856, GF), DB, DT - 0.012, GF, GF + 0.05); // dầm trước
  box(X(160, GF), X(856, GF), DB, DT - 0.012, GB - 0.05, GB);
  for (let i = 0; i < 2; i++) {
    box(X(158, GF), X(859, GF), DT - 0.022, DT, GF - 0.01 + i * 0.19, GF - 0.01 + i * 0.19 + 0.186);
  }
  for (const [a, b] of [
    [162, 190],
    [825, 855],
  ]) {
    box(X(a, GF + 0.05), X(b, GF + 0.05), 0, DB, GF + 0.05, GF + 0.14);
  }
  strut([X(152, GF), DT - 0.02, GF], [X(195, 6.95), RT - 0.05, 6.95], 0.075, 0.04); // đầu xiên
  box(X(150, GF), X(163, GF), Y(1070, GF), DB, GF, GF + 0.06);
  strut([X(393, 6.8), DB + 0.02, 6.8], [X(612, 6.8), PT, 6.8], 0.085, 0.04); // chống chéo

  /* ====== Cầu thang 4 bậc trên bục ====== */
  (
    [
      [135, 350, 1142, 5.72],
      [153, 357, 1075, 5.94],
      [169, 363, 1013, 6.16],
      [184, 371, 956, 6.38],
    ] as [number, number, number, number][]
  ).forEach(([a, b, sy, z]) => {
    const x1 = X(a, z);
    const x2 = X(b, z);
    const top = Y(sy, z);
    box(x1, x2, top - 0.036, top, z, z + 0.22);
    box(x1 + 0.02, x1 + 0.09, PT, top - 0.036, z + 0.02, z + 0.2);
    box(x2 - 0.075, x2 - 0.012, PT, top - 0.036, z + 0.02, z + 0.2);
    box(x1 + 0.09, x2 - 0.075, top - 0.1, top - 0.036, z + 0.17, z + 0.2);
  });

  /* ====== Hai khung ghế nhỏ trên bục ====== */
  (
    [
      [385, 570, false],
      [610, 771, true],
    ] as [number, number, boolean][]
  ).forEach(([a, b, low]) => {
    const z = 6.22;
    const x1 = X(a, z);
    const x2 = X(b, z);
    const top = Y(1072, z);
    box(x1, x2, top - 0.035, top, z, z + 0.28);
    box(x1 + 0.02, x2 - 0.02, top - 0.11, top - 0.035, z + 0.015, z + 0.04);
    for (const x of [x1 + 0.02, x2 - 0.075]) {
      for (const d of [0.02, 0.2]) {
        box(x, x + 0.055, PT, top - 0.035, z + d, z + d + 0.055);
      }
    }
    if (low) {
      for (const d of [-0.005, 0.255]) {
        box(x1, x2, PT + 0.02, PT + 0.11, z + d, z + d + 0.025);
      }
    }
  });

  /* ====== Ba ghế đẩu phía trước ====== */
  const stools = new THREE.Group();
  stage.add(stools);
  const stool = (
    [ax, az]: [number, number],
    [bx, bz]: [number, number],
    d: number,
    h: number
  ) => {
    const g = new THREE.Group();
    g.position.set(ax, 0, -az);
    g.rotation.y = Math.atan2(bz - az, bx - ax);
    stools.add(g);
    const w = Math.hypot(bx - ax, bz - az);
    for (let i = 0; i < 4; i++) {
      box(-0.025, w + 0.025, h - 0.032, h, -0.02 + (i * (d + 0.04)) / 4, -0.02 + ((i + 1) * (d + 0.04)) / 4 - 0.003, g);
    }
    for (const z of [0.004, d - 0.026]) {
      box(0.02, w - 0.02, h - 0.105, h - 0.032, z, z + 0.022, g);
    }
    for (const x of [0.004, w - 0.026]) {
      box(x, x + 0.022, h - 0.105, h - 0.032, 0.026, d - 0.026, g);
    }
    for (const x of [0, w - 0.052]) {
      for (const z of [0, d - 0.052]) {
        box(x, x + 0.052, 0, h - 0.032, z, z + 0.052, g);
      }
    }
    for (const z of [-0.026, d]) {
      box(-0.026, w + 0.026, 0.11, 0.2, z, z + 0.026, g);
    }
    for (const x of [-0.026, w]) {
      box(x, x + 0.026, 0.11, 0.2, 0, d, g);
    }
  };
  stool([-0.724, 4.0], [-0.381, 4.21], 0.31, 0.68);
  stool([0.151, 4.31], [0.486, 4.16], 0.31, 0.68);
  stool([0.7, 4.33], [1.16, 4.27], 0.32, 0.565);

  /* ====== Phòng: dán ảnh nền bằng phép chiếu từ máy quay chuẩn ====== */
  const WH = 4.31;
  const C = [0.73, 10.0];
  const eb = [-0.88523, -0.46513];
  const es = [0.46214, -0.88681];
  const LB = 10.5;
  const LS = 13;
  const g2 = (v: number[]) => `vec2(${v[0]}, ${v[1]})`;

  const photo = new THREE.TextureLoader().load(sw001StudioBackground);
  photo.colorSpace = THREE.SRGBColorSpace;
  photo.wrapS = photo.wrapT = THREE.MirroredRepeatWrapping;
  photo.minFilter = THREE.LinearFilter;
  photo.generateMipmaps = false;
  photo.anisotropy = maxAniso;

  const ROOM_COMMON = /* glsl */ `
    uniform sampler2D uBgMap;
    varying vec3 vRoomWorldPos;
    const vec2 ROOM_C = ${g2(C)};
    const vec2 ROOM_EB = ${g2(eb)};
    const vec2 ROOM_ES = ${g2(es)};
    float roomPP(float x, float a, float b) {
      float s = b - a;
      return a + s - abs(mod(x - a, 2.0 * s) - s);
    }
    vec3 roomTex(vec2 q, float h) {
      vec2 p = vec2(
        ${ref.cx}. + ${ref.f}. * q.x / q.y,
        ${ref.cy}. - ${ref.f}. * (h - ${ref.camH}) / q.y
      );
      return texture2D(uBgMap, vec2(p.x / ${ref.w}. , 1.0 - p.y / ${ref.h}.)).rgb;
    }
    vec3 roomWall(vec2 q, float wy) {
      return roomTex(q, roomPP(wy, 0.07, min(${ref.camH} + ${ref.cy - 8}. * q.y / ${ref.f}., 4.2)));
    }
  `;

  const roomBody = (kind: 'back' | 'side' | 'floor' | 'ceil') => {
    if (kind === 'back') {
      return /* glsl */ `
        float a = dot(P - ROOM_C, ROOM_EB);
        c = mix(
          roomWall(ROOM_C + ROOM_EB * roomPP(a, 0.07, 3.45), vRoomWorldPos.y),
          roomWall(ROOM_C + ROOM_EB * roomPP(a + 0.8, 0.3, 2.8), vRoomWorldPos.y),
          smoothstep(3.45, 3.9, a)
        );
      `;
    }
    if (kind === 'side') {
      return /* glsl */ `
        float a = dot(P - ROOM_C, ROOM_ES);
        float u = roomPP(a, 0.07, 2.92);
        c = roomWall(ROOM_C + ROOM_ES * u, vRoomWorldPos.y);
      `;
    }
    if (kind === 'floor') {
      return /* glsl */ `
        float a = dot(P - ROOM_C, ROOM_EB);
        float b = dot(P - ROOM_C, ROOM_ES);
        vec2 q = ROOM_C + ROOM_EB * max(a, 0.07) + ROOM_ES * max(b, 0.07);
        float k = smoothstep(0.0, 0.35, min(q.y - 3.14, 0.282 * q.y - abs(q.x)));
        vec3 patch_ = roomTex(vec2(roomPP(q.x, -0.8, 0.8), roomPP(q.y, 3.16, 6.4)), 0.0);
        c = mix(patch_, roomTex(vec2(q.x, max(q.y, 3.14)), 0.0), k);
      `;
    }
    return /* glsl */ `
      c = texture2D(
        uBgMap,
        vec2(${(480 / ref.w).toFixed(4)}, ${(1 - 24 / ref.h).toFixed(4)})
      ).rgb;
    `;
  };

  const createRoomMaterial = (kind: 'back' | 'side' | 'floor' | 'ceil') => {
    const mat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.93,
      metalness: 0,
      envMapIntensity: 0,
      side: THREE.DoubleSide,
    });
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uBgMap = { value: photo };
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vRoomWorldPos;')
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nvRoomWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;'
        );
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\n${ROOM_COMMON}`)
        .replace(
          '#include <map_fragment>',
          /* glsl */ `
            {
              vec2 P = vec2(vRoomWorldPos.x, -vRoomWorldPos.z);
              vec3 c = vec3(0.0);
              ${roomBody(kind)}
              diffuseColor.rgb = c * diffuseColor.rgb;
            }
          `
        );
    };
    mat.customProgramCacheKey = () => `red-sw001-room-${kind}`;
    return mat;
  };

  const quad = (pts: [number, number, number][], mat: THREE.Material) => {
    const g = new THREE.BufferGeometry();
    const v = [0, 1, 2, 0, 2, 3].flatMap((i) => [pts[i][0], pts[i][1], -pts[i][2]]);
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat);
    m.receiveShadow = true;
    stage.add(m);
    return m;
  };

  const at = (a: number, b: number): [number, number] => [
    C[0] + eb[0] * a + es[0] * b,
    C[1] + eb[1] * a + es[1] * b,
  ];
  const K = at(0, 0);
  const A = at(LB, 0);
  const B = at(0, LS);
  const D = at(LB, LS);
  const mBack = createRoomMaterial('back');
  const mSide = createRoomMaterial('side');
  const mFloor = createRoomMaterial('floor');
  const mCeil = createRoomMaterial('ceil');
  const wallQ = (p: [number, number], q: [number, number], m: THREE.Material) =>
    quad(
      [
        [p[0], 0, p[1]],
        [q[0], 0, q[1]],
        [q[0], WH, q[1]],
        [p[0], WH, p[1]],
      ],
      m
    );
  const flatQ = (y: number, m: THREE.Material) =>
    quad(
      [
        [A[0], y, A[1]],
        [K[0], y, K[1]],
        [B[0], y, B[1]],
        [D[0], y, D[1]],
      ],
      m
    );

  const wall = wallQ(A, K, mBack);
  wallQ(K, B, mSide);
  wallQ(A, D, mSide);
  const floor = flatQ(0, mFloor);
  flatQ(WH, mCeil);

  /* ====== Hanging spot fixture over the stage (HTML model, hidden by "tàn hình") ====== */
  const htmlSpotModel = new THREE.Group();
  stage.add(htmlSpotModel);
  let htmlSpot: RedHtmlSpot;
  {
    const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, -z);
    const UP = new THREE.Vector3(0, 1, 0);
    const black = new THREE.MeshStandardMaterial({
      color: '#17171a',
      roughness: 0.4,
      metalness: 0.55,
    });
    const part = (
      parent: THREE.Object3D,
      geo: THREE.BufferGeometry,
      mat: THREE.Material = black
    ) => {
      const m = new THREE.Mesh(geo, mat);
      parent.add(m);
      return m;
    };
    const rod = (a: THREE.Vector3, b: THREE.Vector3, r: number) => {
      const d = b.clone().sub(a);
      const m = part(htmlSpotModel, new THREE.CylinderGeometry(r, r, d.length(), 16));
      m.position.copy(a).addScaledVector(d, 0.5);
      m.quaternion.setFromUnitVectors(UP, d.normalize());
    };
    const P = V(0, 3.3, 5.9);
    const T = V(0, 0.9, 6.1);
    rod(V(-0.55, 3.5, 5.9), V(0.55, 3.5, 5.9), 0.025);
    for (const x of [-0.5, 0.5]) rod(V(x, 3.5, 5.9), V(x, WH, 5.9), 0.006);
    rod(V(0, 3.38, 5.9), V(0, 3.5, 5.9), 0.016);
    const htmlSpotHead = new THREE.Group();
    htmlSpotHead.position.copy(P);
    htmlSpotModel.add(htmlSpotHead);
    htmlSpotHead.lookAt(T);
    part(
      htmlSpotHead,
      new THREE.CylinderGeometry(0.11, 0.085, 0.22, 32).rotateX(Math.PI / 2)
    ).position.z = -0.02;
    const lensMat = new THREE.MeshBasicMaterial({ color: '#fff8ea' });
    part(htmlSpotHead, new THREE.CircleGeometry(0.096, 32), lensMat).position.z = 0.092;
    for (const s of [-1, 1]) {
      const a = part(htmlSpotHead, new THREE.BoxGeometry(0.16, 0.008, 0.1));
      a.position.set(0, s * 0.125, 0.13);
      a.rotation.x = -s * 0.45;
      const b = part(htmlSpotHead, new THREE.BoxGeometry(0.008, 0.16, 0.1));
      b.position.set(s * 0.125, 0, 0.13);
      b.rotation.y = s * 0.45;
    }

    const dir = T.clone().sub(P);
    const beamLen = dir.length() * 1.05;
    dir.normalize();

    const glowCanvas = document.createElement('canvas');
    glowCanvas.width = glowCanvas.height = 128;
    const gg = glowCanvas.getContext('2d')!;
    const gr = gg.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.12, 'rgba(255,246,230,.62)');
    gr.addColorStop(0.35, 'rgba(255,235,205,.18)');
    gr.addColorStop(0.7, 'rgba(255,225,190,.035)');
    gr.addColorStop(1, 'rgba(255,220,180,0)');
    gg.fillStyle = gr;
    gg.fillRect(0, 0, 128, 128);
    const glowMat = new THREE.SpriteMaterial({
      map: new THREE.CanvasTexture(glowCanvas),
      color: '#fff0dc',
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const spotGlow = new THREE.Sprite(glowMat);
    spotGlow.position.copy(P).addScaledVector(dir, 0.12);
    spotGlow.scale.setScalar(0.52);
    stage.add(spotGlow);

    const beamGeo = new THREE.CylinderGeometry(
      0.09,
      beamLen * Math.tan(0.5) * 0.75,
      beamLen,
      96,
      1,
      true
    );
    const beamMat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color('#fff0dc') },
        uOpacity: { value: 0.1 },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vN;
        varying vec3 vV;
        void main() {
          vUv = uv;
          vec4 m = modelViewMatrix * vec4(position, 1.0);
          vN = normalize(normalMatrix * normal);
          vV = normalize(-m.xyz);
          gl_Position = projectionMatrix * m;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uOpacity;
        varying vec2 vUv;
        varying vec3 vN;
        varying vec3 vV;
        void main() {
          float axial = clamp(1.0 - vUv.y, 0.0, 1.0);
          float facing = clamp(abs(dot(normalize(vN), normalize(vV))), 0.0, 1.0);
          float edge = pow(facing, 2.6);
          float nearFade = smoothstep(0.0, 0.2, axial);
          float farFade = pow(clamp(1.0 - axial, 0.0, 1.0), 1.45)
            * (1.0 - smoothstep(0.68, 1.0, axial));
          float alpha = clamp(edge * nearFade * farFade * uOpacity, 0.0, 0.15);
          gl_FragColor = vec4(uColor, alpha);
        }
      `,
    });
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.copy(P).addScaledVector(dir, beamLen / 2 + 0.08);
    beam.quaternion.setFromUnitVectors(UP, dir.clone().negate());
    stage.add(beam);

    htmlSpot = { model: htmlSpotModel, beam, beamMat, glow: spotGlow, glowMat, lensMat };
  }

  // The HTML studio has no extra props; keep empty placeholders so the Red
  // lighting manager/UI interface stays stable.
  const petals = new THREE.Group();
  petals.visible = false;
  const rug = new THREE.Mesh(
    new THREE.PlaneGeometry(0.01, 0.01),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  rug.visible = false;
  const dummy = new THREE.Group();
  dummy.visible = false;
  root.add(petals, rug, dummy);

  return {
    root,
    stage,
    petals,
    rug,
    dummy,
    wall,
    floor,
    htmlSpot,
    tableTopY: Y(1462, 5.72),
    platformTopY: PT,
    stepY: ST,
  };
}
