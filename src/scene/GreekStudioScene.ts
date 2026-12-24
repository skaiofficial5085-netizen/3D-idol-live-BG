import * as THREE from 'three';

export interface FullStudioSceneOptions {
  isSoftwareGl?: boolean;
  maxAnisotropy?: number;
}

export interface FullStudioSceneComponents {
  root: THREE.Group;
  floor: THREE.Mesh;
  backdrop: THREE.Mesh;
  backdropMaterial: THREE.MeshStandardMaterial;
  columns: THREE.Group[];
  mantel: THREE.Group;
  stools: THREE.Group[];
  lantern: THREE.Group;
  lanternPointLight: THREE.PointLight;
  flowerPots: THREE.Group[];
  birdCage: THREE.Group;
  archStand: THREE.Group;
}

export function buildFullStudioScene(
  options: FullStudioSceneOptions = {}
): FullStudioSceneComponents {
  const isSoftwareGl = Boolean(options.isSoftwareGl);
  const root = new THREE.Group();

  // Procedural subtle marble texture for floor
  function createMarbleTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#fafaf8';
      ctx.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 40; i++) {
        ctx.beginPath();
        ctx.moveTo(Math.random() * 512, Math.random() * 512);
        ctx.bezierCurveTo(
          Math.random() * 512, Math.random() * 512,
          Math.random() * 512, Math.random() * 512,
          Math.random() * 512, Math.random() * 512
        );
        ctx.strokeStyle = `rgba(180, 188, 198, ${Math.random() * 0.15})`;
        ctx.lineWidth = Math.random() * 12 + 2;
        ctx.stroke();
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(4, 3);
    if (options.maxAnisotropy && options.maxAnisotropy > 1) {
      tex.anisotropy = options.maxAnisotropy;
    }
    return tex;
  }

  function createSoftBackdropTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#eef1f5';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const washes = [
        { x: 55, y: 90, radius: 180, color: '215, 233, 255', opacity: 0.24 },
        { x: 205, y: 110, radius: 165, color: '255, 232, 225', opacity: 0.18 },
        { x: 135, y: 40, radius: 175, color: '255, 255, 255', opacity: 0.32 },
      ];
      washes.forEach(({ x, y, radius, color, opacity }) => {
        const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
        gradient.addColorStop(0, `rgba(${color}, ${opacity})`);
        gradient.addColorStop(1, `rgba(${color}, 0)`);
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      });
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    return texture;
  }

  const floorMat = new THREE.MeshStandardMaterial({
    map: createMarbleTexture(),
    roughness: 0.38,
    metalness: 0.02,
    envMapIntensity: 0,
    color: 0xffffff,
  });

  const backdropMat = new THREE.MeshStandardMaterial({
    map: createSoftBackdropTexture(),
    color: 0xffffff,
    roughness: 0.94,
    metalness: 0,
    envMapIntensity: 0,
  });

  const plasterMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.56,
    metalness: 0.02,
    envMapIntensity: 0,
  });

  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xd4af37,
    metalness: 0.9,
    roughness: 0.18,
    envMapIntensity: 1.1,
  });

  const blackIronMat = new THREE.MeshStandardMaterial({
    color: 0x1e2024,
    roughness: 0.36,
    metalness: 0.72,
    envMapIntensity: 0.85,
  });

  const cushionMat = new THREE.MeshStandardMaterial({
    color: 0xf8f5ee,
    roughness: 0.8,
    envMapIntensity: 0,
  });

  // 1. Studio Floor & Widescreen Cyclorama Wall

  const floorGeo = new THREE.PlaneGeometry(36, 28);
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  root.add(floor);

  const wallGeo = new THREE.PlaneGeometry(36, 15);
  const backdrop = new THREE.Mesh(wallGeo, backdropMat);
  backdrop.position.set(0, 7.5, -4.8);
  backdrop.receiveShadow = true;
  root.add(backdrop);

  const coveGeo = new THREE.CylinderGeometry(2.2, 2.2, 36, 32, 1, true, Math.PI, Math.PI / 2);
  const cove = new THREE.Mesh(coveGeo, backdropMat);
  cove.rotation.z = Math.PI / 2;
  cove.position.set(0, 2.2, -2.6);
  cove.receiveShadow = true;
  root.add(cove);

  // 2. Classical Greek Ionic Column with Volutes & Flutes
  function createGreekColumn(height = 4.6, radius = 0.38, hasVolutes = true): THREE.Group {
    const group = new THREE.Group();

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(radius * 2.8, 0.18, radius * 2.8), plasterMat);
    plinth.position.y = 0.09;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    group.add(plinth);

    const base1 = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.2, radius * 1.3, 0.12, 24), plasterMat);
    base1.position.y = 0.25;
    base1.castShadow = true;
    group.add(base1);

    const shaftH = height - 0.85;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.9, radius, shaftH, 24), plasterMat);
    shaft.position.y = 0.3 + shaftH / 2;
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    group.add(shaft);

    // Flutes (ridges)
    const fluteCount = 14;
    const ridgeGeo = new THREE.CylinderGeometry(0.03, 0.035, shaftH, 6);
    const ridges = new THREE.InstancedMesh(ridgeGeo, plasterMat, fluteCount);
    const ridgeMatrix = new THREE.Matrix4();
    for (let i = 0; i < fluteCount; i++) {
      const angle = (i / fluteCount) * Math.PI * 2;
      const rDist = radius * 0.92;
      ridgeMatrix.makeTranslation(
        Math.cos(angle) * rDist,
        0.3 + shaftH / 2,
        Math.sin(angle) * rDist
      );
      ridges.setMatrixAt(i, ridgeMatrix);
    }
    ridges.castShadow = true;
    ridges.receiveShadow = true;
    ridges.computeBoundingSphere();
    group.add(ridges);

    const capY = 0.3 + shaftH;
    const echinus = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.2, radius * 0.9, 0.18, 24), plasterMat);
    echinus.position.y = capY + 0.1;
    echinus.castShadow = true;
    group.add(echinus);

    if (hasVolutes) {
      const createVoluteSide = (dirX: number) => {
        const volGroup = new THREE.Group();
        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, radius * 1.9, 16), plasterMat);
        cyl.rotation.x = Math.PI / 2;
        volGroup.add(cyl);

        const swirl = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.025, 8, 16), plasterMat);
        swirl.position.z = radius * 0.95;
        volGroup.add(swirl);

        const swirlB = swirl.clone();
        swirlB.position.z = -radius * 0.95;
        volGroup.add(swirlB);

        volGroup.position.set(dirX * radius * 1.05, capY + 0.12, 0);
        return volGroup;
      };
      group.add(createVoluteSide(-1));
      group.add(createVoluteSide(1));
    }

    const abacus = new THREE.Mesh(new THREE.BoxGeometry(radius * 2.8, 0.14, radius * 2.5), plasterMat);
    abacus.position.y = capY + 0.3;
    abacus.castShadow = true;
    abacus.receiveShadow = true;
    group.add(abacus);

    return group;
  }

  // 3. Fireplace Mantel Hearth
  function createFireplaceMantel(): THREE.Group {
    const group = new THREE.Group();

    const legLeft = new THREE.Mesh(new THREE.BoxGeometry(0.68, 2.2, 0.76), plasterMat);
    legLeft.position.set(-1.38, 1.1, 0);
    legLeft.castShadow = true;
    legLeft.receiveShadow = true;
    group.add(legLeft);

    const legRight = new THREE.Mesh(new THREE.BoxGeometry(0.68, 2.2, 0.76), plasterMat);
    legRight.position.set(1.38, 1.1, 0);
    legRight.castShadow = true;
    legRight.receiveShadow = true;
    group.add(legRight);

    const frieze = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.55, 0.72), plasterMat);
    frieze.position.set(0, 2.45, 0);
    frieze.castShadow = true;
    frieze.receiveShadow = true;
    group.add(frieze);

    const shelf = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.16, 0.92), plasterMat);
    shelf.position.set(0, 2.8, 0);
    shelf.castShadow = true;
    shelf.receiveShadow = true;
    group.add(shelf);

    const innerDark = new THREE.Mesh(
      new THREE.BoxGeometry(2.0, 2.1, 0.15),
      new THREE.MeshStandardMaterial({ color: 0xd8dce3, roughness: 0.9, envMapIntensity: 0 })
    );
    innerDark.position.set(0, 1.05, -0.2);
    group.add(innerDark);

    return group;
  }

  // 4. Gold Bar Stool
  function createGoldBarStool(): THREE.Group {
    const group = new THREE.Group();

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.08, 24), goldMat);
    base.position.y = 0.04;
    base.castShadow = true;
    group.add(base);

    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 1.5, 16), goldMat);
    stem.position.y = 0.8;
    stem.castShadow = true;
    group.add(stem);

    const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.4, 0.16, 24), cushionMat);
    seat.position.y = 1.62;
    seat.castShadow = true;
    seat.receiveShadow = true;
    group.add(seat);

    return group;
  }

  // 5. Black Lantern with PointLight
  let lanternPointLight!: THREE.PointLight;
  function createBlackLantern(): THREE.Group {
    const group = new THREE.Group();

    const base = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.08, 0.4), blackIronMat);
    base.position.y = 0.04;
    base.castShadow = true;
    group.add(base);

    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      transmission: isSoftwareGl ? 0 : 0.85,
      opacity: isSoftwareGl ? 0.35 : 1,
      transparent: true,
      roughness: 0.1,
      ior: 1.5,
      envMapIntensity: 0.45,
    });
    const glass = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.52, 0.34), glassMat);
    glass.position.y = 0.34;
    group.add(glass);

    const roof = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.22, 4), blackIronMat);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 0.72;
    roof.castShadow = true;
    group.add(roof);

    const candle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.06, 0.22, 12),
      new THREE.MeshStandardMaterial({ color: 0xfffaed, envMapIntensity: 0 })
    );
    candle.position.y = 0.19;
    candle.castShadow = true;
    group.add(candle);

    lanternPointLight = new THREE.PointLight(0xff9933, 1.2, 5.5, 2.0);
    lanternPointLight.position.y = 0.36;
    lanternPointLight.castShadow = false;
    group.add(lanternPointLight);

    return group;
  }

  // 6. Flower Bouquet / Cluster
  function createFlowerCluster(palette: 'warm' | 'cool' = 'warm'): THREE.Group {
    const group = new THREE.Group();
    const colors = palette === 'warm'
      ? [0xffffff, 0xfef08a, 0xfde047, 0xfbcfe8, 0x86efac]
      : [0xffffff, 0xbae6fd, 0x7dd3fc, 0x38bdf8, 0x86efac];

    const vase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.2, 0.15, 0.32, 16),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2, envMapIntensity: 0 })
    );
    vase.position.y = 0.16;
    vase.castShadow = true;
    group.add(vase);

    const bloomGeo = new THREE.DodecahedronGeometry(0.055, 0);
    const bloomMatrix = new THREE.Matrix4();
    colors.forEach((col, colorIndex) => {
      const bloomMat = new THREE.MeshStandardMaterial({
        color: col,
        roughness: 0.6,
        envMapIntensity: 0,
      });
      const blooms = new THREE.InstancedMesh(bloomGeo, bloomMat, 4);
      let instanceIndex = 0;
      for (let i = colorIndex; i < 18; i += colors.length) {
        const ang = i * 2.399963;
        const normalized = i / 18;
        const dist = 0.22 * Math.sqrt(normalized);
        const height = 0.34 + ((i * 0.61803398875) % 1) * 0.2;
        bloomMatrix.makeTranslation(Math.cos(ang) * dist, height, Math.sin(ang) * dist);
        blooms.setMatrixAt(instanceIndex++, bloomMatrix);
      }
      blooms.count = instanceIndex;
      blooms.castShadow = true;
      blooms.computeBoundingSphere();
      group.add(blooms);
    });
    return group;
  }

  // 7. Bird Cage
  function createBirdCage(): THREE.Group {
    const group = new THREE.Group();
    const whiteWire = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.4,
      metalness: 0.2,
      envMapIntensity: 0,
    });

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.05, 16), whiteWire);
    group.add(base);

    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2;
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.5, 6), whiteWire);
      bar.position.set(Math.cos(angle) * 0.28, 0.28, Math.sin(angle) * 0.28);
      group.add(bar);
    }

    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, envMapIntensity: 0 })
    );
    dome.position.y = 0.52;
    group.add(dome);

    return group;
  }

  // 8. Arch Stand with Floral Vine
  function createArchStand(): THREE.Group {
    const group = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({
      color: 0xf4f7fa,
      roughness: 0.5,
      envMapIntensity: 0,
    });

    const postGeo = new THREE.CylinderGeometry(0.03, 0.03, 4.0, 8);
    const left = new THREE.Mesh(postGeo, mat);
    left.position.set(-0.8, 2.0, 0);
    group.add(left);

    const right = new THREE.Mesh(postGeo, mat);
    right.position.set(0.8, 2.0, 0);
    group.add(right);

    const arch = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.03, 10, 24, Math.PI), mat);
    arch.position.set(0, 4.0, 0);
    group.add(arch);

    // Blue and green floral vines
    const blueMat = new THREE.MeshStandardMaterial({
      color: 0x60a5fa,
      roughness: 0.6,
      envMapIntensity: 0,
    });
    const leafMat = new THREE.MeshStandardMaterial({
      color: 0x4ade80,
      roughness: 0.7,
      envMapIntensity: 0,
    });
    for (let i = 0; i < 16; i++) {
      const isFlower = i % 2 === 0;
      const dot = new THREE.Mesh(new THREE.DodecahedronGeometry(isFlower ? 0.08 : 0.06, 0), isFlower ? blueMat : leafMat);
      const t = i / 15;
      if (t < 0.5) {
        dot.position.set(-0.8 + Math.sin(t * 8) * 0.08, t * 7.5, 0.06);
      } else {
        const ang = (t - 0.5) * Math.PI * 2;
        dot.position.set(Math.cos(ang) * 0.8, 4.0 + Math.sin(ang) * 0.8, 0.06);
      }
      group.add(dot);
    }
    return group;
  }

  // Assemble Complete Layout
  const columns: THREE.Group[] = [];
  const stools: THREE.Group[] = [];
  const flowerPots: THREE.Group[] = [];

  const mantel = createFireplaceMantel();
  mantel.position.set(0, 0, -3.0);
  root.add(mantel);

  const mantelBouquet = createFlowerCluster('warm');
  mantelBouquet.position.set(0.65, 2.88, -2.85);
  root.add(mantelBouquet);

  const colLeft = createGreekColumn(4.8, 0.4);
  colLeft.position.set(-2.6, 0, -3.1);
  root.add(colLeft);
  columns.push(colLeft);

  const colRight = createGreekColumn(4.8, 0.4);
  colRight.position.set(2.6, 0, -3.1);
  root.add(colRight);
  columns.push(colRight);

  const colFarLeft = createGreekColumn(4.0, 0.44);
  colFarLeft.position.set(-4.6, 0, -1.8);
  root.add(colFarLeft);
  columns.push(colFarLeft);

  const lantern = createBlackLantern();
  lantern.position.set(-4.6, 4.04, -1.8);
  root.add(lantern);

  const colFarRight = createGreekColumn(3.8, 0.42);
  colFarRight.position.set(4.5, 0, -1.6);
  root.add(colFarRight);
  columns.push(colFarRight);

  const bouquetRight = createFlowerCluster('warm');
  bouquetRight.position.set(4.5, 3.78, -1.6);
  root.add(bouquetRight);
  flowerPots.push(bouquetRight);

  const birdCage = createBirdCage();
  birdCage.position.set(2.6, 4.95, -3.1);
  root.add(birdCage);

  const archStand = createArchStand();
  archStand.position.set(5.2, 0, -2.2);
  archStand.rotation.y = -0.3;
  root.add(archStand);

  const stoolLeft = createGoldBarStool();
  stoolLeft.position.set(-1.3, 0, 0.3);
  stoolLeft.rotation.y = 0.2;
  root.add(stoolLeft);
  stools.push(stoolLeft);

  const stoolRight = createGoldBarStool();
  stoolRight.position.set(1.5, 0, 0.4);
  stoolRight.rotation.y = -0.25;
  root.add(stoolRight);
  stools.push(stoolRight);

  return {
    root,
    floor,
    backdrop,
    backdropMaterial: backdropMat,
    columns,
    mantel,
    stools,
    lantern,
    lanternPointLight,
    flowerPots,
    birdCage,
    archStand,
  };
}
