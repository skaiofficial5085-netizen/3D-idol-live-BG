import * as THREE from 'three';

export interface OptimizedSceneComponents {
  root: THREE.Group;
  floor: THREE.Mesh;
  backdrop: THREE.Mesh;
  columns: THREE.Group[];
  mantel: THREE.Group;
}

export function buildOptimizedStudioScene(): OptimizedSceneComponents {
  const root = new THREE.Group();

  // 1. Optimized Materials (Clean, balanced PBR, no overexposure)
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0xf2f4f8,
    roughness: 0.35,
    metalness: 0.05,
  });

  const backdropMat = new THREE.MeshStandardMaterial({
    color: 0xf8f9fc,
    roughness: 0.85,
    metalness: 0.0,
  });

  const plasterMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.5,
    metalness: 0.0,
  });

  // 2. Studio Floor & Widescreen Cyclorama Wall
  const floorGeo = new THREE.PlaneGeometry(30, 24);
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  root.add(floor);

  const wallGeo = new THREE.PlaneGeometry(30, 14);
  const backdrop = new THREE.Mesh(wallGeo, backdropMat);
  backdrop.position.set(0, 7, -4.5);
  backdrop.receiveShadow = true;
  root.add(backdrop);

  // 3. Optimized Greek Column (Simplified geometry for 60 FPS performance)
  function createColumn(): THREE.Group {
    const group = new THREE.Group();

    // Plinth base
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.18, 1.2), plasterMat);
    base.position.y = 0.09;
    base.castShadow = true;
    base.receiveShadow = true;
    group.add(base);

    // Shaft (Cylinder with optimized segment count)
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 3.8, 20), plasterMat);
    shaft.position.y = 2.08;
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    group.add(shaft);

    // Capital top
    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.16, 1.25), plasterMat);
    cap.position.y = 4.06;
    cap.castShadow = true;
    cap.receiveShadow = true;
    group.add(cap);

    return group;
  }

  // 4. Fireplace Mantel Hearth
  function createMantel(): THREE.Group {
    const group = new THREE.Group();
    const legL = new THREE.Mesh(new THREE.BoxGeometry(0.65, 2.2, 0.7), plasterMat);
    legL.position.set(-1.3, 1.1, 0);
    legL.castShadow = true;
    legL.receiveShadow = true;
    group.add(legL);

    const legR = new THREE.Mesh(new THREE.BoxGeometry(0.65, 2.2, 0.7), plasterMat);
    legR.position.set(1.3, 1.1, 0);
    legR.castShadow = true;
    legR.receiveShadow = true;
    group.add(legR);

    const shelf = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.15, 0.85), plasterMat);
    shelf.position.set(0, 2.75, 0);
    shelf.castShadow = true;
    shelf.receiveShadow = true;
    group.add(shelf);

    return group;
  }

  // Assemble Scene Layout
  const columns: THREE.Group[] = [];
  const mantel = createMantel();
  mantel.position.set(0, 0, -2.8);
  root.add(mantel);

  const colL = createColumn();
  colL.position.set(-2.6, 0, -3.0);
  root.add(colL);
  columns.push(colL);

  const colR = createColumn();
  colR.position.set(2.6, 0, -3.0);
  root.add(colR);
  columns.push(colR);

  const colFarL = createColumn();
  colFarL.position.set(-4.5, 0, -1.5);
  root.add(colFarL);
  columns.push(colFarL);

  const colFarR = createColumn();
  colFarR.position.set(4.5, 0, -1.5);
  root.add(colFarR);
  columns.push(colFarR);

  return {
    root,
    floor,
    backdrop,
    columns,
    mantel,
  };
}
