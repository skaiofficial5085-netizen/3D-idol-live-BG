import * as THREE from 'three';

export const RED_STUDIO_REF = {
  w: 985,
  h: 1331,
  f: 1350,
  cx: 492,
  cy: 620,
  camH: 1.45,
  yaw: THREE.MathUtils.degToRad(12),
  z0: 3.0,
} as const;

export const RED_STUDIO_REF_FRAME = {
  l: -RED_STUDIO_REF.cx / RED_STUDIO_REF.f,
  r: (RED_STUDIO_REF.w - RED_STUDIO_REF.cx) / RED_STUDIO_REF.f,
  t: RED_STUDIO_REF.cy / RED_STUDIO_REF.f,
  b: -(RED_STUDIO_REF.h - RED_STUDIO_REF.cy) / RED_STUDIO_REF.f,
} as const;

export const RED_STUDIO_WALL_Z = -1.9;

export interface RedStudioSceneComponents {
  root: THREE.Group;
  stage: THREE.Group;
  petals: THREE.Group;
  rug: THREE.Mesh;
  dummy: THREE.Group;
  wall: THREE.Mesh;
  floor: THREE.Mesh;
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
  const f = RED_STUDIO_REF_FRAME;
  const kBase = Math.min(width / (f.r - f.l), height / (f.t - f.b));
  const k = kBase * safeZoom;
  const pcx = width / 2 - ((f.l + f.r) / 2) * k;
  const pcy = height / 2 + ((f.t + f.b) / 2) * k;
  const n = camera.near;

  camera.position.set(0, RED_STUDIO_REF.camH, 0);
  camera.lookAt(0, RED_STUDIO_REF.camH, -3.35);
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
  const sinY = Math.sin(RED_STUDIO_REF.yaw);
  const cosY = Math.cos(RED_STUDIO_REF.yaw);

  const bp = (px: number, py: number, w: number) => {
    const dx = (px - RED_STUDIO_REF.cx) / RED_STUDIO_REF.f;
    const dy = -(py - RED_STUDIO_REF.cy) / RED_STUDIO_REF.f;
    const t = (w + RED_STUDIO_REF.z0 * cosY) / (cosY + dx * sinY);
    return {
      u: t * dx * cosY + (RED_STUDIO_REF.z0 - t) * sinY,
      y: RED_STUDIO_REF.camH + t * dy,
    };
  };
  const U = (px: number, py: number, w: number) => bp(px, py, w).u;
  const Y = (px: number, py: number, w: number) => bp(px, py, w).y;

  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const maxAniso = options.isSoftwareGl ? 1 : Math.min(8, options.maxAnisotropy || 4);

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
      g.fillStyle =
        rnd() < 0.5 ? 'rgba(255,232,190,.22)' : 'rgba(50,25,8,.25)';
      g.fillRect(rnd() * 1024, rnd() * 256, 2 + rnd() * 26, 1 + rnd() * 1.4);
    }

    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = maxAniso;
    return t;
  };

  // Non-metal wood keeps envMapIntensity = 0 so Dark mode stays deeply cinematic
  const woods = ['#7d321b', '#883920', '#722a16', '#914025'].map(
    (b) =>
      new THREE.MeshStandardMaterial({
        map: woodTexture(b),
        roughness: 0.68,
        metalness: 0,
        envMapIntensity: 0,
      })
  );
  const pickWood = () => woods[Math.floor(rnd() * woods.length)];

  const root = new THREE.Group();
  const stage = new THREE.Group();
  stage.position.set(0, 0, -RED_STUDIO_REF.z0);
  stage.rotation.y = -RED_STUDIO_REF.yaw;
  root.add(stage);

  const edgeMat = new THREE.LineBasicMaterial({
    color: '#3b1d0a',
    transparent: true,
    opacity: 0.45,
  });

  const grainUV = (geo: THREE.BoxGeometry, sx: number, sy: number, sz: number) => {
    const p = geo.attributes.position;
    const n = geo.attributes.normal;
    const uv = geo.attributes.uv;
    const size = [sx, sy, sz];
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
    grainUV(geo, sx, sy, sz);
    const m = new THREE.Mesh(geo, pickWood());
    m.castShadow = m.receiveShadow = true;
    m.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), edgeMat));
    parent.add(m);
    return m;
  };

  const box = (
    u1: number,
    u2: number,
    y1: number,
    y2: number,
    w1: number,
    w2: number,
    parent: THREE.Object3D = stage
  ) => {
    const m = woodMesh(u2 - u1, y2 - y1, w2 - w1, parent);
    m.position.set((u1 + u2) / 2, (y1 + y2) / 2, -(w1 + w2) / 2);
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
    const side = Math.abs(dir.z) > 0.7 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1);
    const up = new THREE.Vector3().crossVectors(side, dir).normalize();
    const z = new THREE.Vector3().crossVectors(dir, up).normalize();
    m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(dir, up, z));
    m.position.copy(A).add(B).multiplyScalar(0.5);
    return m;
  };

  const nailGeo = new THREE.CircleGeometry(0.008, 10);
  const nailMat = new THREE.MeshStandardMaterial({
    color: '#3a2c22',
    roughness: 0.36,
    metalness: 0.72,
    envMapIntensity: 0.85,
  });
  const nail = (u: number, y: number, w: number, parent: THREE.Object3D = stage) => {
    const m = new THREE.Mesh(nailGeo, nailMat);
    m.position.set(u, y, -(w - 0.0015));
    parent.add(m);
  };

  // BỤC CHÍNH
  const PY = Y(950, 722, 0.22);
  const pL = U(322, 735, 0.22);
  const pR = U(985, 735, 0.22) + 0.22;
  const pJ = U(742, 750, 0.22);
  for (let i = 0; i < 6; i++) {
    const w1 = 0.205 + i * 0.15;
    const w2 = w1 + 0.147;
    box(pL, pJ - 0.002, PY - 0.035, PY, w1, w2);
    box(pJ + 0.002, pR, PY - 0.035, PY, w1, w2);
  }
  box(pL + 0.008, pJ - 0.002, PY - 0.135, PY - 0.035, 0.22, 0.255);
  box(pJ + 0.002, pR - 0.008, PY - 0.135, PY - 0.035, 0.22, 0.255);
  box(pL + 0.008, pR - 0.008, PY - 0.135, PY - 0.035, 1.05, 1.085);
  box(pL + 0.008, pL + 0.043, PY - 0.135, PY - 0.035, 0.255, 1.05);
  box(pR - 0.043, pR - 0.008, PY - 0.135, PY - 0.035, 0.255, 1.05);

  const STEP = Y(270, 1200, 0.02);
  const postL = U(340, 900, 0.275);
  const postM = U(688, 1000, 0.275);
  const postR = pR - 0.09;
  const P = 0.037;
  for (const u of [postL, postM, postR]) {
    box(u - P, u + P, 0, PY - 0.035, 0.256, 0.326);
    box(u - P, u + P, 0, PY - 0.135, 0.975, 1.047);
    nail(u - 0.012, PY - 0.065, 0.22);
    nail(u + 0.014, PY - 0.105, 0.22);
  }
  const LY = 0.27;
  box(postL + P, postR - P, LY, LY + 0.085, 0.995, 1.028);
  box(postL + P, postR - P, LY - 0.045, LY + 0.04, 0.62, 0.655);
  for (const u of [postL, postM, postR]) {
    box(u - 0.018, u + 0.018, LY - 0.045, LY + 0.04, 0.326, 0.975);
  }
  const kneeY = Y(356, 916, 0.25);
  strut([postL + P - 0.01, kneeY, 0.274], [U(450, 775, 0.25), PY - 0.13, 0.274], 0.062, 0.03);
  strut([postR - P + 0.01, kneeY + 0.08, 0.274], [postR - 0.42, PY - 0.13, 0.274], 0.062, 0.03);
  strut([postL, kneeY, 0.31], [postL, PY - 0.15, 0.78], 0.062, 0.03);
  strut([postL, LY + 0.1, 1.0], [postL, PY - 0.16, 0.55], 0.055, 0.028);

  // BẬC GỖ THẤP PHÍA TRƯỚC
  const addStep = (u1: number, w1: number, u2: number, w2: number) => {
    const g = new THREE.Group();
    g.position.set(u1, 0, -w1);
    g.rotation.y = Math.atan2(w2 - w1, u2 - u1);
    stage.add(g);
    const L = Math.hypot(u2 - u1, w2 - w1);
    const d = 0.37;
    box(0, L, STEP - 0.032, STEP, 0, d / 2 - 0.004, g);
    box(0, L, STEP - 0.032, STEP, d / 2 + 0.004, d, g);
    for (const u of [0.008, L - 0.063]) {
      box(u, u + 0.055, 0, STEP - 0.032, 0.012, 0.06, g);
      box(u, u + 0.055, 0, STEP - 0.032, d - 0.06, d - 0.012, g);
      box(u, u + 0.055, STEP - 0.075, STEP - 0.032, 0.06, d - 0.06, g);
      nail(u + 0.027, STEP - 0.05, 0.012, g);
    }
  };
  const sJ = U(774, 1224, 0.09);
  addStep(U(270, 1200, 0.02), 0.02, sJ - 0.004, 0.09);
  addStep(sJ + 0.006, -0.097, pR + 0.02, -0.065);

  {
    const r = U(702, 1100, 0.09);
    const l = r - 0.44;
    const w1 = 0.075;
    const w2 = 0.335;
    const top = STEP + 0.62;
    for (let i = 0; i < 3; i++) {
      box(l - 0.02, r + 0.02, top - 0.035, top, w1 - 0.015 + i * 0.097, w1 - 0.015 + i * 0.097 + 0.094);
    }
    for (const u of [l, r - 0.055]) {
      for (const w of [w1, w2 - 0.055]) {
        box(u, u + 0.055, STEP, top - 0.035, w, w + 0.055);
      }
    }
    for (const w of [w1 - 0.028, w2]) {
      box(l - 0.025, r + 0.025, STEP + 0.085, STEP + 0.15, w, w + 0.028);
    }
    for (const u of [l - 0.025, r - 0.003]) {
      box(u, u + 0.028, STEP + 0.085, STEP + 0.15, w1, w2);
    }
  }

  // BÀN GỖ RIÊNG BÊN TRÁI
  const TY = PY;
  const tL = U(-8, 718, 0.35);
  const tR = Math.min(U(304, 718, 0.35), pL - 0.015);
  const tB = 0.93;
  box(tL, tR, TY - 0.03, TY, 0.35, 0.8);
  box(tL, U(455, 675, 0.9), TY - 0.03, TY, 0.8, tB + 0.03);
  box(tL + 0.012, tR - 0.012, TY - 0.065, TY - 0.03, 0.365, 0.39);
  box(tL + 0.012, tR - 0.012, TY - 0.065, TY - 0.03, tB - 0.045, tB - 0.02);
  const legs: [number, number][] = [
    [tL + 0.045, 0.39],
    [tR - 0.045, 0.39],
    [tL + 0.045, tB - 0.03],
    [tR - 0.045, tB - 0.03],
  ];
  for (const [u, w] of legs) {
    box(u - 0.028, u + 0.028, 0, TY - 0.03, w - 0.028, w + 0.028);
  }
  const BY = Y(160, 1048, 0.36);
  box(tL + 0.006, tR - 0.006, BY - 0.033, BY + 0.033, 0.335, 0.362);
  box(tL + 0.073, tR - 0.073, BY - 0.03, BY + 0.03, tB - 0.045, tB - 0.015);
  box(tL + 0.022, tL + 0.055, BY - 0.03, BY + 0.03, 0.42, tB - 0.06);
  box(tR - 0.055, tR - 0.022, BY - 0.03, BY + 0.03, 0.42, tB - 0.06);
  const midU = (tL + tR) / 2 - 0.06;
  box(midU - 0.026, midU + 0.026, 0, TY - 0.03, tB - 0.055, tB - 0.003);
  strut([tL + 0.07, TY - 0.09, tB - 0.03], [midU - 0.03, BY + 0.05, tB - 0.03], 0.048, 0.024);
  strut([tR - 0.07, TY - 0.09, tB - 0.03], [midU + 0.03, BY + 0.05, tB - 0.03], 0.048, 0.024);
  strut([tL + 0.045, TY - 0.09, 0.42], [tL + 0.045, BY + 0.05, tB - 0.07], 0.048, 0.024);
  for (const u of [tL + 0.045, tR - 0.045]) {
    nail(u, TY - 0.05, 0.365);
    nail(u, BY, 0.335);
  }

  // KHUNG GIÀN CAO PHÍA SAU (LAN CAN)
  const railW = 1.14;
  const railTop = (Y(470, 188, railW) + Y(985, 150, railW)) / 2;
  const railBot = (Y(470, 217, railW) + Y(985, 186, railW)) / 2;
  const deckW = 0.85;
  const deckTop = (Y(452, 332, deckW) + Y(985, 305, deckW)) / 2;
  const deckBot = (Y(452, 366, deckW) + Y(985, 349, deckW)) / 2;
  const dL = U(408, 350, deckW);
  const dR = U(985, 325, deckW) + 0.2;
  const rL = U(468, 200, railW);
  const rR = dR + 0.06;

  box(dL, dR, deckBot, deckTop - 0.008, deckW, deckW + 0.04);
  box(dL, dR, deckBot, deckTop - 0.008, 1.31, 1.35);
  for (let i = 0; i < 3; i++) {
    box(dL, dR, deckTop - 0.03, deckTop, deckW + i * 0.168, deckW + i * 0.168 + (i === 2 ? 0.164 : 0.163));
  }
  for (const u of [dL, (dL + dR) / 2, dR - 0.04]) {
    box(u, u + 0.04, deckBot, deckTop - 0.03, deckW + 0.04, 1.31);
  }
  box(rL, rR, railBot, railTop, railW, railW + 0.045);
  const cL = U(710, 165, railW - 0.02);
  const cR = U(852, 160, railW - 0.02);
  box(cL, cR, railTop, railTop + 0.045, railW - 0.02, railW + 0.06);
  box(cL, cR, railBot, railTop, railW - 0.022, railW - 0.001);
  const post = (px1: number, px2: number, py: number, w: number): [number, number] => [
    U(px1, py, w),
    U(px2, py, w),
  ];
  for (const [a, b] of [
    post(473, 501, 270, railW),
    post(712, 731, 270, railW),
    post(842, 858, 260, railW),
  ]) {
    box(a, b, deckTop, railBot, railW + 0.005, railW + 0.065);
    nail((a + b) / 2, railBot + 0.04, railW);
  }
  box(rR - 0.1, rR - 0.045, deckTop, railBot, railW + 0.005, railW + 0.065);
  box(U(712, 300, railW - 0.02), U(858, 290, railW - 0.02), deckTop, deckTop + 0.085, railW - 0.02, railW + 0.02);
  strut([dL + 0.035, deckTop - 0.01, deckW + 0.04], [rL + 0.025, railTop - 0.035, railW + 0.022], 0.075, 0.04);
  const lp = U(472, 450, 0.9);
  box(lp - 0.045, lp + 0.035, 0, deckBot, 0.89, 0.96);
  box(lp, lp + 0.075, 0, deckBot, 1.27, 1.335);
  const mp = U(850, 450, 1.15);
  box(mp - 0.035, mp + 0.035, 0, deckBot, 1.12, 1.19);
  box(mp - 0.035, mp + 0.035, 0, deckBot, 1.31, 1.38);
  box(dR - 0.11, dR - 0.04, 0, deckBot, 0.89, 0.96);
  box(dR - 0.11, dR - 0.04, 0, deckBot, 1.31, 1.38);
  strut([U(665, 372, 1.11), deckBot + 0.01, 1.105], [U(885, 655, 1.11), PY + 0.07, 1.105], 0.08, 0.035);
  const lad = U(925, 500, 1.45);
  box(lad - 0.03, lad + 0.03, 0, deckBot, 1.42, 1.48);
  for (const py of [482, 610]) {
    box(lad + 0.03, dR, Y(960, py, 1.45) - 0.03, Y(960, py, 1.45) + 0.03, 1.43, 1.47);
  }
  box(dR - 0.06, dR, 0, deckBot, 1.42, 1.48);
  for (const u of [dL + 0.05, mp]) nail(u, (deckTop + deckBot) / 2, deckW);
  for (let u = dL + 0.5; u < dR; u += 0.55) nail(u, deckBot + 0.03, deckW);

  // GHẾ / BỤC NHỎ TRÊN MẶT BỤC
  const s1 = U(878, 600, 0.45);
  const s2 = s1 + 0.44;
  const SY = PY + 0.41;
  box(s1 - 0.02, s2 + 0.02, SY - 0.045, SY, 0.43, 0.77);
  for (const u of [s1, s2 - 0.06]) {
    for (const w of [0.45, 0.69]) box(u, u + 0.06, PY, SY - 0.045, w, w + 0.06);
  }
  for (const w of [0.455, 0.695]) box(s1 + 0.06, s2 - 0.06, PY + 0.035, PY + 0.095, w, w + 0.045);
  for (const u of [s1 + 0.008, s2 - 0.053]) box(u, u + 0.045, PY + 0.035, PY + 0.095, 0.51, 0.69);

  // TƯỜNG + SÀN ĐỎ (non-metal envMapIntensity = 0 for authentic deep Dark mode)
  const mottled = (base: string) => {
    const c = document.createElement('canvas');
    c.width = c.height = 512;
    const g = c.getContext('2d')!;
    g.fillStyle = base;
    g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 500; i++) {
      g.fillStyle = `rgba(30,0,0,${0.07 * rnd()})`;
      g.beginPath();
      g.arc(rnd() * 512, rnd() * 512, 3 + rnd() * 22, 0, 7);
      g.fill();
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(6, 4);
    t.anisotropy = maxAniso;
    return t;
  };

  const wall = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 10),
    new THREE.MeshStandardMaterial({
      color: '#73040b',
      roughness: 0.94,
      metalness: 0.0,
      envMapIntensity: 0,
    })
  );
  wall.position.set(0, 4.9, RED_STUDIO_WALL_Z);
  wall.receiveShadow = true;
  stage.add(wall);

  // S-WORLD 001 Wall Graphic (matte dark crimson lettering + thin top accent rule)
  {
    const signCanvas = document.createElement('canvas');
    signCanvas.width = 2048;
    signCanvas.height = 512;
    const sg = signCanvas.getContext('2d')!;
    sg.clearRect(0, 0, signCanvas.width, signCanvas.height);

    // Thin dark top horizontal rule (matching reference framing above S-WORLD 001)
    sg.fillStyle = 'rgba(28, 3, 5, 0.72)';
    sg.fillRect(140, 118, signCanvas.width - 280, 10);

    // Subtle soft highlight edge directly under bar for physical depth
    sg.fillStyle = 'rgba(255, 190, 160, 0.08)';
    sg.fillRect(140, 128, signCanvas.width - 280, 3);

    // Crisp classic serif typography: "S-WORLD  001"
    sg.font = '600 198px "Georgia", "Times New Roman", serif';
    sg.textAlign = 'center';
    sg.textBaseline = 'middle';

    // Subtle recessed drop shadow so lettering reads sharply under Backdrop Cone Spot
    sg.fillStyle = 'rgba(18, 1, 2, 0.55)';
    sg.fillText('S - W O R L D   0 0 1', signCanvas.width / 2 + 4, 304);

    sg.fillStyle = '#1b0204';
    sg.fillText('S - W O R L D   0 0 1', signCanvas.width / 2, 298);

    const signTex = new THREE.CanvasTexture(signCanvas);
    signTex.colorSpace = THREE.SRGBColorSpace;
    signTex.anisotropy = maxAniso;

    const signWidth = 2.68;
    const signHeight = signWidth * (signCanvas.height / signCanvas.width);
    const signMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(signWidth, signHeight),
      new THREE.MeshStandardMaterial({
        map: signTex,
        transparent: true,
        roughness: 0.92,
        metalness: 0.0,
        envMapIntensity: 0,
        depthWrite: false,
      })
    );
    // Centered cleanly above the high wooden railing on the back wall
    signMesh.position.set(0.08, 2.38, RED_STUDIO_WALL_Z + 0.012);
    signMesh.receiveShadow = true;
    stage.add(signMesh);
  }

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 12),
    new THREE.MeshStandardMaterial({
      map: mottled('#a5090f'),
      roughness: 0.72,
      metalness: 0.04,
      envMapIntensity: 0,
    })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, RED_STUDIO_WALL_Z + 6.0);
  floor.receiveShadow = true;
  stage.add(floor);

  const rug = new THREE.Mesh(
    new THREE.PlaneGeometry(2.9, 1.05),
    new THREE.MeshStandardMaterial({
      color: '#5c0a0c',
      roughness: 0.95,
      metalness: 0,
      envMapIntensity: 0,
    })
  );
  rug.rotation.x = -Math.PI / 2;
  rug.position.set(0, 0.0025, 0.78);
  rug.receiveShadow = true;
  rug.visible = false;
  stage.add(rug);

  // CÁNH HOA
  const petals = new THREE.Group();
  stage.add(petals);
  {
    const shape = new THREE.Shape();
    shape.moveTo(0, -0.022);
    shape.bezierCurveTo(0.028, -0.014, 0.024, 0.022, 0.004, 0.02);
    shape.lineTo(0, 0.014);
    shape.lineTo(-0.004, 0.02);
    shape.bezierCurveTo(-0.024, 0.022, -0.028, -0.014, 0, -0.022);
    const geo = new THREE.ShapeGeometry(shape, 5);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.75,
      metalness: 0,
      envMapIntensity: 0,
      side: THREE.DoubleSide,
    });
    const spots: [number, number, number][] = [];
    const area = (n: number, u1: number, u2: number, w1: number, w2: number, y: number) => {
      for (let i = 0; i < n; i++) {
        spots.push([u1 + rnd() * (u2 - u1), y, w1 + rnd() * (w2 - w1)]);
      }
    };
    const blob = (n: number, cu: number, cw: number, ru: number, rw: number, y: number) => {
      for (let i = 0; i < n; i++) {
        const a = rnd() * 7;
        const r = rnd();
        spots.push([cu + Math.cos(a) * r * ru, y, cw + Math.sin(a) * r * rw]);
      }
    };
    area(330, -1.7, 1.8, -1.0, -0.1, 0.004);
    area(170, -1.7, 1.8, 0.42, 1.7, 0.004);
    blob(230, -0.15, -0.3, 0.75, 0.28, 0.006);
    area(45, U(270, 1200, 0.02), sJ, 0.03, 0.24, STEP + 0.003);
    area(140, pL + 0.03, pR - 0.05, 0.23, 1.03, PY + 0.003);
    blob(120, U(600, 720, 0.65), 0.62, 0.42, 0.3, PY + 0.005);
    area(90, tL + 0.03, tR - 0.02, 0.37, 0.9, TY + 0.003);

    const im = new THREE.InstancedMesh(geo, mat, spots.length);
    const o = new THREE.Object3D();
    const col = new THREE.Color();
    const tones = ['#c92ad6', '#df3bea', '#a81fc8', '#e858f2', '#8f1bb8'];
    spots.forEach(([u, y, w], i) => {
      o.position.set(u, y + rnd() * 0.004, -w);
      o.rotation.set((rnd() - 0.5) * 0.25, rnd() * 7, (rnd() - 0.5) * 0.25);
      o.scale.setScalar(0.7 + rnd() * 0.55);
      o.updateMatrix();
      im.setMatrixAt(i, o.matrix);
      im.setColorAt(i, col.set(tones[Math.floor(rnd() * tones.length)]));
    });
    im.receiveShadow = true;
    im.computeBoundingSphere();
    petals.add(im);
  }

  // MA-NƠ-CANH
  const dummy = new THREE.Group();
  dummy.visible = false;
  stage.add(dummy);
  {
    const w = 0.62;
    const u = U(112, 450, w);
    const top = Y(105, 166, w);
    const hem = Y(105, 432, w);
    const H = top - hem;
    const cloth = new THREE.MeshStandardMaterial({
      color: '#161314',
      roughness: 0.9,
      metalness: 0,
      envMapIntensity: 0,
    });
    const skin = new THREE.MeshStandardMaterial({
      color: '#d9c7b4',
      roughness: 0.7,
      metalness: 0,
      envMapIntensity: 0,
    });
    const metal = new THREE.MeshStandardMaterial({
      color: '#8d857c',
      roughness: 0.35,
      metalness: 0.85,
      envMapIntensity: 0.9,
    });
    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      dummy.add(m);
      return m;
    };
    add(new THREE.CylinderGeometry(0.13, 0.14, 0.025, 32), metal, u, TY + 0.013, -w);
    add(new THREE.CylinderGeometry(0.012, 0.012, hem - TY + 0.1, 12), metal, u, (hem + 0.1 + TY) / 2, -w);
    const prof = [
      [0, 0],
      [0.175, 0],
      [0.15, 0.22],
      [0.165, 0.42],
      [0.19, 0.6],
      [0.17, 0.66],
      [0.055, 0.73],
      [0, 0.73],
    ].map(([r, k]) => new THREE.Vector2(r, (k * H) / 0.86));
    add(new THREE.LatheGeometry(prof, 32), cloth, u, hem, -w).scale.z = 0.6;
    add(new THREE.CylinderGeometry(0.037, 0.05, H * 0.17, 20), skin, u, top - H * 0.085, -w);
    for (const s of [-1, 1]) {
      const arm = add(new THREE.CylinderGeometry(0.045, 0.032, H * 0.68, 14), cloth, u + s * 0.2, hem + H * 0.39, -w);
      arm.rotation.z = s * 0.11;
    }
    const v = new THREE.Shape();
    v.moveTo(-0.04, 0);
    v.lineTo(0.04, 0);
    v.lineTo(0, -0.18);
    v.closePath();
    add(new THREE.ShapeGeometry(v), skin, u, top - H * 0.16, -w + 0.118);
  }

  return {
    root,
    stage,
    petals,
    rug,
    dummy,
    wall,
    floor,
    tableTopY: TY,
    platformTopY: PY,
    stepY: STEP,
  };
}
