import * as THREE from 'three';
import { LuxuryStudioState } from '../types';

export class LightingManager {
  private scene: THREE.Scene;
  private renderer: THREE.WebGLRenderer;

  public ambientLight!: THREE.AmbientLight;
  public keyLight!: THREE.DirectionalLight;
  public fillLight!: THREE.DirectionalLight;
  public rimLight!: THREE.DirectionalLight;

  constructor(scene: THREE.Scene, renderer: THREE.WebGLRenderer) {
    this.scene = scene;
    this.renderer = renderer;

    this.setupRenderer();
    this.initLights();
  }

  private setupRenderer() {
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0; // Perfect exposure, prevents overexposure
  }

  private initLights() {
    // 1. Soft Ambient Light (prevents pitch black shadows)
    this.ambientLight = new THREE.AmbientLight(0xffffff, 0.45);
    this.scene.add(this.ambientLight);

    // 2. Main Key Light (Soft directional light with optimized shadow map)
    this.keyLight = new THREE.DirectionalLight(0xfff8ee, 1.2);
    this.keyLight.position.set(6, 9, 5);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(1024, 1024); // Optimized resolution for 60 FPS
    this.keyLight.shadow.camera.near = 0.5;
    this.keyLight.shadow.camera.far = 25;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.radius = 2.5;

    const d = 8;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;

    this.scene.add(this.keyLight);

    // 3. Soft Fill Light (opposite side)
    this.fillLight = new THREE.DirectionalLight(0xe2e8f0, 0.5);
    this.fillLight.position.set(-6, 6, 4);
    this.fillLight.castShadow = false;
    this.scene.add(this.fillLight);

    // 4. Rim Light (background separation)
    this.rimLight = new THREE.DirectionalLight(0xffffff, 0.4);
    this.rimLight.position.set(0, 6, -6);
    this.rimLight.castShadow = false;
    this.scene.add(this.rimLight);
  }

  public applyState(state: LuxuryStudioState) {
    this.keyLight.visible = state.keyLightOn;
    this.fillLight.visible = state.rimLightOn;
    this.rimLight.visible = state.backdropLightOn;
    this.renderer.shadowMap.enabled = state.shadowsEnabled;
  }

  public dispose() {}
}
