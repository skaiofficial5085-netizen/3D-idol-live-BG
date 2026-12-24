import * as THREE from 'three';
import { LuxuryStudioState, LightingVibe, LightLevel } from '../types';

export class LightingManager {
  private scene: THREE.Scene;
  private renderer: THREE.WebGLRenderer;

  public ambientLight!: THREE.AmbientLight;
  public hemiLight!: THREE.HemisphereLight;
  public keyLight!: THREE.DirectionalLight;
  public warmBackdropSpot!: THREE.SpotLight;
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
    this.renderer.toneMappingExposure = 1.05;
  }

  private initLights() {
    // 1. Ambient Light
    this.ambientLight = new THREE.AmbientLight(0xf3f6fa, 0.65);
    this.scene.add(this.ambientLight);

    // 2. Hemisphere Light
    this.hemiLight = new THREE.HemisphereLight(0xffffff, 0xe2e8f0, 0.45);
    this.hemiLight.position.set(0, 10, 0);
    this.scene.add(this.hemiLight);

    // 3. Key Light (Soft directional light with optimized shadow map)
    this.keyLight = new THREE.DirectionalLight(0xfffaf0, 0.95);
    this.keyLight.position.set(-6, 9, 7);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(2048, 2048);
    this.keyLight.shadow.camera.near = 1;
    this.keyLight.shadow.camera.far = 25;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.radius = 2.5;

    const d = 8;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.scene.add(this.keyLight);

    // 4. Warm Backdrop Spot Light (creates diagonal warm glow on wall)
    this.warmBackdropSpot = new THREE.SpotLight(0xffb86c, 2.2, 22, Math.PI / 5.5, 0.85, 1.2);
    this.warmBackdropSpot.position.set(-5.5, 8.5, 1.0);
    this.warmBackdropSpot.target.position.set(1.5, 3.2, -4.5);
    this.scene.add(this.warmBackdropSpot);
    this.scene.add(this.warmBackdropSpot.target);

    // 5. Fill Light
    this.fillLight = new THREE.DirectionalLight(0xdbeafe, 0.45);
    this.fillLight.position.set(7, 4, 5);
    this.scene.add(this.fillLight);

    // 6. Rim Light
    this.rimLight = new THREE.DirectionalLight(0xfff3d6, 0.4);
    this.rimLight.position.set(0, 6, -6);
    this.scene.add(this.rimLight);
  }

  public applyState(state: LuxuryStudioState) {
    this.keyLight.visible = state.keyLightOn;
    this.fillLight.visible = state.rimLightOn;
    this.rimLight.visible = state.backdropLightOn;
    this.renderer.shadowMap.enabled = state.shadowsEnabled;

    // Adjust color and intensity based on Vibe and Level
    this.updateVibeAndLevel(state.vibe, state.level);
  }

  private updateVibeAndLevel(vibe: LightingVibe, level: LightLevel) {
    // Vibe colors
    let ambCol = 0xf3f6fa;
    let keyCol = 0xfffaf0;
    let spotCol = 0xffb86c;

    if (vibe === 'cool') {
      ambCol = 0xe0f2fe;
      keyCol = 0xf0f9ff;
      spotCol = 0x93c5fd;
    } else if (vibe === 'sunset') {
      ambCol = 0xfff1e6;
      keyCol = 0xffd6a5;
      spotCol = 0xff8c42;
    }

    this.ambientLight.color.setHex(ambCol);
    this.keyLight.color.setHex(keyCol);
    this.warmBackdropSpot.color.setHex(spotCol);

    // Light level multipliers
    let mul = 1.0;
    if (level === 'dark') mul = 0.2;
    else if (level === 'medium') mul = 0.65;
    else mul = 1.1;

    this.ambientLight.intensity = 0.65 * mul;
    this.keyLight.intensity = 0.95 * mul;
    this.warmBackdropSpot.intensity = 2.2 * mul;
    this.fillLight.intensity = 0.45 * mul;
    this.rimLight.intensity = 0.4 * mul;
  }

  public dispose() {}
}
