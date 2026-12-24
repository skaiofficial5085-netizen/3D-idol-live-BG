import * as THREE from 'three';
import {
  AudioAnalysisFrame,
  LuxuryStudioState,
  LightingVibe,
  LightLevel,
} from '../types';
import {
  createAnamorphicFlareTexture,
  createDiffusedPanelTexture,
  createSoftBeamTexture,
  createSoftGlowTexture,
} from './proceduralTextures';

type FixtureGroup = 'key' | 'corner' | 'fill' | 'columns' | 'top' | 'rim' | 'backdrop';
type VectorTuple = [number, number, number];

interface FixtureSpec {
  id: string;
  group: FixtureGroup;
  position: VectorTuple;
  target: VectorTuple;
  parkTarget?: VectorTuple;
  angle: number;
  penumbra: number;
  distance: number;
  intensities: Record<LightLevel, number>;
  baseColor: number;
  castsShadow?: boolean;
  phase: number;
}

interface SpotlightFixture {
  id: string;
  group: FixtureGroup;
  specification: FixtureSpec;
  light: THREE.SpotLight;
  root: THREE.Group;
  target: THREE.Object3D;
  beam: THREE.Sprite;
  beamMaterial: THREE.SpriteMaterial;
  basePosition: THREE.Vector3;
  baseTarget: THREE.Vector3;
  startTarget: THREE.Vector3;
  targetTarget: THREE.Vector3;
  fixtureModel: THREE.Group | null;
  targetColor: THREE.Color;
  startColor: THREE.Color;
  startIntensity: number;
  startPowerLumens: number;
  startAngle: number;
  startPenumbra: number;
  startPosition: THREE.Vector3;
  targetIntensity: number;
  targetPowerLumens: number;
  targetBeamOpacity: number;
  startBeamOpacity: number;
  sourceGlow: THREE.Sprite | null;
  sourceGlowMaterial: THREE.SpriteMaterial | null;
  targetSourceGlowOpacity: number;
  startSourceGlowOpacity: number;
  rimFlare: THREE.Sprite | null;
  rimFlareMaterial: THREE.SpriteMaterial | null;
  targetRimFlareOpacity: number;
  startRimFlareOpacity: number;
  backdropHalo: THREE.Sprite | null;
  backdropHaloMaterial: THREE.SpriteMaterial | null;
  targetBackdropHaloOpacity: number;
  startBackdropHaloOpacity: number;
  phase: number;
}

interface BackdropFixtureModel {
  root: THREE.Group;
  head: THREE.Group;
  doors: THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial>[];
  lensMaterial: THREE.MeshStandardMaterial;
  glowMaterial: THREE.SpriteMaterial;
}

const FIXTURE_SPECS: FixtureSpec[] = [
  {
    id: 'cross-key',
    group: 'key',
    position: [-4.6, 5.45, 3.5],
    target: [-1.7, 2.5, -2.8],
    angle: 0.43,
    penumbra: 0.72,
    distance: 15,
    intensities: { dark: 230, medium: 125, bright: 150 },
    baseColor: 0xf8fbff,
    castsShadow: true,
    phase: 0,
  },
  {
    id: 'left-corner',
    group: 'corner',
    position: [-5.5, 6.35, 1.25],
    target: [-0.85, 1.8, -2.75],
    parkTarget: [-2.15, 0.15, -2.55],
    angle: 0.5,
    penumbra: 0.88,
    distance: 18,
    intensities: { dark: 115, medium: 82, bright: 72 },
    baseColor: 0xeaf4ff,
    phase: 0.65,
  },
  {
    id: 'cross-fill',
    group: 'fill',
    position: [4.5, 5.2, 3.25],
    target: [1.5, 2.3, -2.4],
    angle: 0.58,
    penumbra: 0.88,
    distance: 16,
    intensities: { dark: 0, medium: 36, bright: 60 },
    baseColor: 0xf5f8ff,
    phase: 1.2,
  },
  {
    id: 'overhead-columns',
    group: 'columns',
    position: [0, 6.2, -2.6],
    target: [0, 2.8, -2.6],
    angle: 0.82,
    penumbra: 0.92,
    distance: 13,
    intensities: { dark: 100, medium: 125, bright: 160 },
    baseColor: 0xffffff,
    phase: 2.1,
  },
  {
    id: 'top-soft',
    group: 'top',
    position: [0, 7.4, 0.4],
    target: [0, 2.65, -2.1],
    angle: 0.68,
    penumbra: 0.96,
    distance: 15,
    intensities: { dark: 18, medium: 30, bright: 42 },
    baseColor: 0xf6f8ff,
    phase: 2.45,
  },
  {
    id: 'back-rim-left',
    group: 'rim',
    position: [-4.8, 5.15, -4.05],
    target: [-2.55, 2.9, -2.65],
    angle: 0.39,
    penumbra: 0.68,
    distance: 11,
    intensities: { dark: 160, medium: 68, bright: 42 },
    baseColor: 0xfff6e8,
    phase: 2.8,
  },
  {
    id: 'back-rim-right',
    group: 'rim',
    position: [4.8, 5.15, -4.05],
    target: [2.55, 2.9, -2.65],
    angle: 0.39,
    penumbra: 0.68,
    distance: 11,
    intensities: { dark: 160, medium: 68, bright: 42 },
    baseColor: 0xfff6e8,
    phase: 3.7,
  },
  {
    id: 'backdrop-wash',
    group: 'backdrop',
    position: [5.1, 4.65, -1.58],
    target: [4.5, 4.0, -4.78],
    angle: 0.62,
    penumbra: 0.94,
    distance: 18,
    intensities: { dark: 0, medium: 0, bright: 0 },
    baseColor: 0xfff3d6,
    phase: 4.5,
  },
];

const BACKDROP_WALL_Z = -4.78;
const BACKDROP_ANGLE_MIN = Math.PI / 8;
const BACKDROP_ANGLE_MAX = Math.PI / 3;
const LEVEL_EXPOSURE: Record<LightLevel, number> = {
  dark: 0.68,
  medium: 0.9,
  bright: 1.18,
};

const LEVEL_AMBIENT: Record<LightLevel, [number, number]> = {
  dark: [0.025, 0.025],
  medium: [0.17, 0.2],
  bright: [0.28, 0.3],
};

const LEVEL_BACKGROUND: Record<LightingVibe, Record<LightLevel, number>> = {
  neutral: { dark: 0x0b111a, medium: 0x87909b, bright: 0xf8f9fb },
  warm: { dark: 0x1b100d, medium: 0x938176, bright: 0xfaf3ea },
  cool: { dark: 0x091624, medium: 0x788a9d, bright: 0xf0f6fb },
  sunset: { dark: 0x20110a, medium: 0x92755e, bright: 0xf8ede2 },
};

const GROUP_ON: Record<FixtureGroup, keyof LuxuryStudioState> = {
  key: 'keyLightOn',
  corner: 'leftCornerLightOn',
  fill: 'fillLightOn',
  columns: 'columnLightsOn',
  top: 'topLightOn',
  rim: 'rimLightOn',
  backdrop: 'backdropLightOn',
};

export class LightingManager {
  private readonly scene: THREE.Scene;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly camera: THREE.Camera;
  private readonly fog: THREE.FogExp2;
  private readonly lanternPointLight: THREE.PointLight;
  private readonly lightRig = new THREE.Group();
  private readonly fixtures: SpotlightFixture[] = [];
  private readonly backgroundColorTarget = new THREE.Color();
  private readonly softBeamTexture: THREE.CanvasTexture;
  private readonly glowTexture: THREE.CanvasTexture;
  private readonly panelTexture: THREE.CanvasTexture;
  private readonly anamorphicTexture: THREE.CanvasTexture;
  private readonly projectedStart = new THREE.Vector3();
  private readonly projectedEnd = new THREE.Vector3();
  private readonly dustDirection = new THREE.Vector3();
  private readonly dustRight = new THREE.Vector3();
  private readonly dustUp = new THREE.Vector3();
  private readonly dustPosition = new THREE.Vector3();
  private readonly ambientLight: THREE.AmbientLight;
  private readonly hemisphereLight: THREE.HemisphereLight;
  private readonly targetFogColor = new THREE.Color();
  private readonly startBackgroundColor = new THREE.Color();
  private readonly startFogColor = new THREE.Color();
  private readonly backdropForward = new THREE.Vector3(0, 0, 1);
  private readonly backdropDirection = new THREE.Vector3();
  private readonly audioAimStart = new THREE.Vector3();
  private readonly audioAimTarget = new THREE.Vector3();
  private readonly dustPhases = new Float32Array(28);
  private readonly audioGroupTargets = new Float32Array(7);
  private readonly audioGroupResponses = new Float32Array(7).fill(1);
  private dustPoints: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial> | null = null;
  private dustPositions: Float32Array | null = null;
  private dustMaterial: THREE.PointsMaterial | null = null;
  private backdropModel: BackdropFixtureModel | null = null;
  private startAmbient = 0;
  private startHemisphere = 0;
  private startExposure = LEVEL_EXPOSURE.bright;
  private startLantern = 0;
  private startFogDensity = 0.008;
  private targetAmbient = 0;
  private targetHemisphere = 0;
  private targetExposure = LEVEL_EXPOSURE.bright;
  private targetLantern = 0;
  private targetFogDensity = 0.008;
  private targetBackdropPower = 0;
  private targetBackdropAngle = Math.PI / 6;
  private targetBackdropPenumbra = 0.85;
  private targetBackdropZ = BACKDROP_WALL_Z + 3.2;
  private startBackdropZ = BACKDROP_WALL_Z + 3.2;
  private startDustOpacity = 0;
  private targetDustOpacity = 0;
  private currentDustOpacity = 0;
  private audioFrame: AudioAnalysisFrame | null = null;
  private readonly audioFrameSnapshot: AudioAnalysisFrame = {
    rms: 0,
    bass: 0,
    mid: 0,
    treble: 0,
    beat: false,
    beatStrength: 0,
    beatCount: 0,
    bpm: null,
  };
  private audioSensitivity = 1;
  private audioSmoothing = 58;
  private audioActive = false;
  private audioBlend = 0;
  private audioBlendStart = 0;
  private audioBlendTarget = 0;
  private audioBlendStartTime = 0;
  private audioBlendDurationMs = 1500;
  private audioBeatPulse = 0;
  private audioBeatPeak = 0;
  private audioBeatStartTime = 0;
  private audioBeatDurationMs = 500;
  private audioAimStartTime = 0;
  private audioAimDurationMs = 600;
  private audioAimHasTarget = false;
  private audioAimReturning = false;
  private lastAudioBeatCount = 0;
  private leftCornerEnabled = true;
  private ambientEnabled = true;
  private transitionStartTime = 0;
  private transitionDurationMs = 1500;
  private transitionActive = false;
  private autoCycleOn = false;
  private shadowsEnabled = true;
  private showBeams = false;
  private level: LightLevel = 'bright';
  private hasInitialized = false;

  constructor(
    scene: THREE.Scene,
    renderer: THREE.WebGLRenderer,
    camera: THREE.Camera,
    fog: THREE.FogExp2,
    lanternPointLight: THREE.PointLight
  ) {
    this.scene = scene;
    this.renderer = renderer;
    this.camera = camera;
    this.fog = fog;
    this.lanternPointLight = lanternPointLight;

    this.softBeamTexture = createSoftBeamTexture();
    this.glowTexture = createSoftGlowTexture();
    this.panelTexture = createDiffusedPanelTexture();
    this.anamorphicTexture = createAnamorphicFlareTexture();
    this.camera.updateMatrixWorld();

    this.setupRenderer();
    this.lightRig.name = 'Floating studio light fixtures and light sources';
    this.scene.add(this.lightRig);

    this.ambientLight = new THREE.AmbientLight(0xffffff, 0);
    this.hemisphereLight = new THREE.HemisphereLight(0xffffff, 0x343941, 0);
    this.hemisphereLight.position.set(0, 10, 0);
    this.lightRig.add(this.ambientLight, this.hemisphereLight);

    FIXTURE_SPECS.forEach((spec) => this.fixtures.push(this.createFixture(spec)));
    this.createDustMotes();
    const backdropFixture = this.fixtures.find((fixture) => fixture.group === 'backdrop');
    if (backdropFixture) {
      this.backdropModel = this.createBackdropFixtureModel(backdropFixture);
    }
  }

  private setupRenderer() {
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.VSMShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = LEVEL_EXPOSURE.bright;
  }

  private createFixture(spec: FixtureSpec): SpotlightFixture {
    const position = new THREE.Vector3(...spec.position);
    const targetPosition = new THREE.Vector3(...spec.target);
    const light = new THREE.SpotLight(
      spec.baseColor,
      0,
      spec.distance,
      spec.angle,
      spec.penumbra,
      2
    );
    light.name = `${spec.id} spotlight`;
    light.position.copy(position);
    light.target.position.copy(targetPosition);
    light.castShadow = Boolean(spec.castsShadow);
    light.visible = false;
    if (light.castShadow) {
      light.shadow.mapSize.set(1024, 1024);
      light.shadow.camera.near = 0.5;
      light.shadow.camera.far = spec.distance;
      light.shadow.camera.fov = THREE.MathUtils.radToDeg(spec.angle * 2);
      light.shadow.camera.updateProjectionMatrix();
      light.shadow.bias = -0.0004;
      light.shadow.normalBias = 0.025;
      light.shadow.radius = 4;
      light.shadow.blurSamples = 8;
    }

    const effectRoot = new THREE.Group();
    effectRoot.name = `${spec.id} light-beam effect`;
    const beamMaterial = new THREE.SpriteMaterial({
      map: this.softBeamTexture,
      color: spec.baseColor,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const beam = new THREE.Sprite(beamMaterial);
    beam.name = `${spec.id} soft beam`;
    beam.visible = false;
    effectRoot.add(beam);

    this.lightRig.add(light, light.target, effectRoot);

    const targetColor = new THREE.Color(spec.baseColor);
    const fixture: SpotlightFixture = {
      id: spec.id,
      group: spec.group,
      specification: spec,
      light,
      root: effectRoot,
      target: light.target,
      beam,
      beamMaterial,
      basePosition: position,
      baseTarget: targetPosition,
      targetColor,
      startColor: targetColor.clone(),
      startTarget: targetPosition.clone(),
      targetTarget: targetPosition.clone(),
      fixtureModel: null,
      startIntensity: 0,
      startPowerLumens: 0,
      startAngle: spec.angle,
      startPenumbra: spec.penumbra,
      startPosition: position.clone(),
      targetIntensity: 0,
      targetPowerLumens: 0,
      targetBeamOpacity: 0,
      startBeamOpacity: 0,
      sourceGlow: null,
      sourceGlowMaterial: null,
      targetSourceGlowOpacity: 0,
      startSourceGlowOpacity: 0,
      rimFlare: null,
      rimFlareMaterial: null,
      targetRimFlareOpacity: 0,
      startRimFlareOpacity: 0,
      backdropHalo: null,
      backdropHaloMaterial: null,
      targetBackdropHaloOpacity: 0,
      startBackdropHaloOpacity: 0,
      phase: spec.phase,
    };

    if (spec.group === 'top') {
      fixture.sourceGlowMaterial = new THREE.SpriteMaterial({
        map: this.panelTexture,
        color: spec.baseColor,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      });
      fixture.sourceGlow = new THREE.Sprite(fixture.sourceGlowMaterial);
      fixture.sourceGlow.name = 'Softbox diffusion-panel glow';
      fixture.sourceGlow.position.copy(position);
      fixture.sourceGlow.scale.set(0.9, 0.45, 1);
      this.lightRig.add(fixture.sourceGlow);
    }

    if (spec.group === 'corner') {
      const housing = new THREE.Mesh(
        new THREE.BoxGeometry(0.46, 0.3, 0.5),
        new THREE.MeshStandardMaterial({
          color: 0x171c25,
          metalness: 0.45,
          roughness: 0.5,
        })
      );
      housing.castShadow = false;
      housing.receiveShadow = false;

      const lens = new THREE.Mesh(
        new THREE.PlaneGeometry(0.32, 0.18),
        new THREE.MeshBasicMaterial({
          color: spec.baseColor,
          toneMapped: false,
        })
      );
      lens.position.z = 0.26;
      lens.castShadow = false;
      lens.receiveShadow = false;

      const hiddenModel = new THREE.Group();
      hiddenModel.name = 'Left-corner spotlight fixture (hidden)';
      hiddenModel.position.copy(position);
      hiddenModel.lookAt(targetPosition);
      hiddenModel.visible = false;
      hiddenModel.add(housing, lens);
      this.lightRig.add(hiddenModel);
      fixture.fixtureModel = hiddenModel;

      fixture.sourceGlowMaterial = new THREE.SpriteMaterial({
        map: this.glowTexture,
        color: spec.baseColor,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      });
      fixture.sourceGlow = new THREE.Sprite(fixture.sourceGlowMaterial);
      fixture.sourceGlow.name = 'Left-corner soft source glow';
      fixture.sourceGlow.position.copy(position);
      fixture.sourceGlow.scale.set(0.48, 0.48, 1);
      this.lightRig.add(fixture.sourceGlow);
    }

    if (spec.group === 'rim') {
      fixture.rimFlareMaterial = new THREE.SpriteMaterial({
        map: this.anamorphicTexture,
        color: spec.baseColor,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      });
      fixture.rimFlare = new THREE.Sprite(fixture.rimFlareMaterial);
      fixture.rimFlare.name = `${spec.id} anamorphic rim glow`;
      fixture.rimFlare.position.copy(position);
      fixture.rimFlare.scale.set(1.8, 0.16, 1);
      this.lightRig.add(fixture.rimFlare);
    }

    if (spec.group === 'backdrop') {
      fixture.backdropHaloMaterial = new THREE.SpriteMaterial({
        map: this.glowTexture,
        color: spec.baseColor,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      });
      fixture.backdropHalo = new THREE.Sprite(fixture.backdropHaloMaterial);
      fixture.backdropHalo.name = 'Soft backdrop falloff halo';
      fixture.backdropHalo.position.set(
        targetPosition.x,
        targetPosition.y,
        BACKDROP_WALL_Z + 0.025
      );
      fixture.backdropHalo.scale.set(2.4, 2.4, 1);
      this.lightRig.add(fixture.backdropHalo);
    }

    return fixture;
  }

  private createDustMotes() {
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(this.dustPhases.length * 3);
    this.dustPositions = positions;
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    this.dustMaterial = new THREE.PointsMaterial({
      color: 0xfff6dc,
      size: 0.028,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
      sizeAttenuation: true,
    });
    this.dustPoints = new THREE.Points(geometry, this.dustMaterial);
    this.dustPoints.name = 'Key-light atmospheric dust motes';
    this.dustPoints.frustumCulled = false;
    this.lightRig.add(this.dustPoints);

    for (let index = 0; index < this.dustPhases.length; index++) {
      this.dustPhases[index] = index / this.dustPhases.length;
    }
  }

  private createBackdropFixtureModel(fixture: SpotlightFixture): BackdropFixtureModel {
    const root = new THREE.Group();
    root.name = 'Backdrop spotlight stand with barn doors';
    root.visible = false;
    root.position.set(fixture.light.position.x, 0, fixture.light.position.z);

    const standMaterial = new THREE.MeshStandardMaterial({
      color: 0x171b22,
      metalness: 0.68,
      roughness: 0.38,
    });
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.05, fixture.light.position.y - 0.15, 8),
      standMaterial
    );
    pole.position.y = (fixture.light.position.y - 0.15) / 2;
    root.add(pole);

    const footStart = new THREE.Vector3(0, 0.14, 0);
    const footEnds = [
      new THREE.Vector3(-0.52, 0.035, 0.34),
      new THREE.Vector3(0.52, 0.035, 0.34),
      new THREE.Vector3(0, 0.035, -0.52),
    ];
    footEnds.forEach((end) => {
      const direction = end.clone().sub(footStart);
      const foot = new THREE.Mesh(
        new THREE.CylinderGeometry(0.018, 0.026, direction.length(), 6),
        standMaterial
      );
      foot.position.copy(footStart).add(end).multiplyScalar(0.5);
      foot.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        direction.normalize()
      );
      root.add(foot);
    });

    const headGroup = new THREE.Group();
    headGroup.position.y = fixture.light.position.y;
    root.add(headGroup);

    const headBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.15, 0.18, 0.34, 12),
      standMaterial
    );
    headBody.rotation.x = Math.PI / 2;
    headBody.position.z = -0.035;
    headGroup.add(headBody);

    const lensMaterial = new THREE.MeshStandardMaterial({
      color: 0x17202d,
      emissive: fixture.light.color,
      emissiveIntensity: 0.03,
      roughness: 0.24,
      metalness: 0.08,
      side: THREE.DoubleSide,
    });
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.125, 24), lensMaterial);
    lens.position.z = 0.15;
    headGroup.add(lens);

    const doorMaterial = new THREE.MeshStandardMaterial({
      color: 0x243347,
      metalness: 0.52,
      roughness: 0.36,
    });
    const doorGeometry = new THREE.BoxGeometry(0.25, 0.19, 0.025);
    const doorPlacements: Array<[number, number, number]> = [
      [0, 0.175, 0.16],
      [0, -0.175, 0.16],
      [-0.175, 0, 0.16],
      [0.175, 0, 0.16],
    ];
    const doors = doorPlacements.map(([x, y, z]) => {
      const door = new THREE.Mesh(doorGeometry, doorMaterial);
      door.position.set(x, y, z);
      headGroup.add(door);
      return door;
    });

    const glowMaterial = new THREE.SpriteMaterial({
      map: this.glowTexture,
      color: fixture.light.color,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const glow = new THREE.Sprite(glowMaterial);
    glow.position.z = 0.18;
    glow.scale.set(0.58, 0.58, 1);
    headGroup.add(glow);

    this.lightRig.add(root);
    const model = { root, head: headGroup, doors, lensMaterial, glowMaterial };
    this.updateBackdropFixtureModel(fixture, model, false);
    return model;
  }

  private updateBackdropFixtureModel(
    fixture: SpotlightFixture,
    model: BackdropFixtureModel,
    lightActive: boolean
  ) {
    model.root.position.set(fixture.light.position.x, 0, fixture.light.position.z);
    model.head.position.y = fixture.light.position.y;
    this.backdropDirection
      .copy(fixture.target.position)
      .sub(fixture.light.position)
      .normalize();
    model.head.quaternion.setFromUnitVectors(this.backdropForward, this.backdropDirection);

    const doorOpen = THREE.MathUtils.mapLinear(
      fixture.light.angle,
      BACKDROP_ANGLE_MIN,
      BACKDROP_ANGLE_MAX,
      0.08,
      0.48
    );
    model.doors[0].rotation.x = -doorOpen;
    model.doors[1].rotation.x = doorOpen;
    model.doors[2].rotation.y = doorOpen;
    model.doors[3].rotation.y = -doorOpen;

    const powerRatio = THREE.MathUtils.clamp(fixture.light.power / 1200, 0, 1);
    model.lensMaterial.emissive.copy(fixture.light.color);
    model.lensMaterial.emissiveIntensity = lightActive ? 0.25 + powerRatio * 1.25 : 0.03;
    model.glowMaterial.color.copy(fixture.light.color);
    model.glowMaterial.opacity = lightActive ? 0.08 + powerRatio * 0.2 : 0;
  }

  public applyState(state: LuxuryStudioState) {
    this.captureTransitionStart();
    this.transitionDurationMs = THREE.MathUtils.clamp(state.fadeDurationMs, 100, 5000);
    this.ambientEnabled = state.ambientLightOn;
    this.leftCornerEnabled = state.leftCornerLightOn;

    const [ambient, hemisphere] = LEVEL_AMBIENT[state.level];
    this.targetAmbient = state.ambientLightOn ? ambient : 0;
    this.targetHemisphere = state.ambientLightOn ? hemisphere : 0;
    this.targetExposure = LEVEL_EXPOSURE[state.level];
    this.targetLantern = state.lanternLightOn
      ? state.level === 'dark' ? 0.45 : state.level === 'medium' ? 0.65 : 0.8
      : 0;
    this.autoCycleOn = state.autoCycleOn;
    this.showBeams = state.lightBeamsOn;
    this.level = state.level;
    this.targetBackdropPower = state.backdropLightOn
      ? Math.max(0, state.backdropPowerLumens)
      : 0;
    this.targetBackdropAngle = THREE.MathUtils.clamp(
      state.backdropBeamAngle,
      BACKDROP_ANGLE_MIN,
      BACKDROP_ANGLE_MAX
    );
    this.targetBackdropPenumbra = THREE.MathUtils.clamp(state.backdropPenumbra, 0.1, 1);
    this.targetBackdropZ =
      BACKDROP_WALL_Z + THREE.MathUtils.clamp(state.backdropDistance, 1.5, 6);

    const topLightIntensity = state.topLightOn
      ? FIXTURE_SPECS.find((spec) => spec.group === 'top')?.intensities[state.level] ?? 0
      : 0;
    const fillLightIntensity = state.fillLightOn && state.level !== 'dark'
      ? FIXTURE_SPECS.find((spec) => spec.group === 'fill')?.intensities[state.level] ?? 0
      : 0;
    this.targetFogDensity =
      0.008 + (topLightIntensity / 42) * 0.0006 + (fillLightIntensity / 60) * 0.0002;

    const background = LEVEL_BACKGROUND[state.vibe][state.level];
    this.backgroundColorTarget.setHex(background);
    this.targetFogColor.setHex(background);

    if (state.shadowsEnabled !== this.shadowsEnabled) {
      this.renderer.shadowMap.needsUpdate = true;
    }
    this.shadowsEnabled = state.shadowsEnabled;
    this.renderer.shadowMap.enabled = state.shadowsEnabled;

    for (const fixture of this.fixtures) {
      const specification = fixture.specification;
      const isEnabled = Boolean(state[GROUP_ON[fixture.group]]);
      const fixtureCanRunAtLevel = fixture.group !== 'fill' || state.level !== 'dark';
      fixture.targetIntensity = fixture.group === 'backdrop'
        ? 0
        : isEnabled && fixtureCanRunAtLevel ? specification.intensities[state.level] : 0;
      fixture.targetTarget.copy(fixture.baseTarget);
      if (
        fixture.group === 'corner' &&
        !isEnabled &&
        fixture.specification.parkTarget
      ) {
        fixture.targetTarget.set(...fixture.specification.parkTarget);
        this.audioAimHasTarget = false;
        this.audioAimReturning = false;
      }
      fixture.targetPowerLumens =
        fixture.group === 'backdrop' ? this.targetBackdropPower : 0;
      if (fixture.group === 'backdrop') {
        fixture.targetColor.set(state.backdropColor);
      } else {
        fixture.targetColor.setHex(
          this.getFixtureColor(fixture.id, fixture.group, specification.baseColor, state)
        );
      }

      const targetOutput = fixture.group === 'backdrop'
        ? fixture.targetPowerLumens
        : fixture.targetIntensity;
      const beamOpacity = state.level === 'dark' ? 0.22 : state.level === 'medium' ? 0.14 : 0.09;
      fixture.targetBeamOpacity =
        this.showBeams && targetOutput > 0.002
          ? fixture.group === 'backdrop' ? 0.06 : beamOpacity
          : 0;
      fixture.targetSourceGlowOpacity =
        fixture.group === 'top' && fixture.targetIntensity > 0.002
          ? 0.1
          : fixture.group === 'corner' && fixture.targetIntensity > 0.002 ? 0.035 : 0;
      fixture.targetRimFlareOpacity =
        fixture.group === 'rim' && fixture.targetIntensity > 0.002 ? 0.12 : 0;
      fixture.targetBackdropHaloOpacity =
        fixture.group === 'backdrop' && fixture.targetPowerLumens > 0.002 ? 0.14 : 0;
    }

    const keyFixture = this.fixtures.find((fixture) => fixture.group === 'key');
    this.targetDustOpacity =
      this.showBeams && (keyFixture?.targetIntensity ?? 0) > 0.002 ? 0.22 : 0;

    const wasInitialized = this.hasInitialized;
    this.transitionStartTime = performance.now();
    this.transitionActive = wasInitialized && this.hasTargetChanges();
    this.hasInitialized = true;
  }

  private captureTransitionStart() {
    this.startAmbient = this.ambientLight.intensity;
    this.startHemisphere = this.hemisphereLight.intensity;
    this.startLantern = this.lanternPointLight.intensity;
    this.startExposure = this.renderer.toneMappingExposure;
    this.startBackgroundColor.copy(this.scene.background as THREE.Color);
    this.startFogColor.copy(this.fog.color);
    this.startFogDensity = this.fog.density;
    this.startDustOpacity = this.dustMaterial?.opacity ?? 0;

    for (const fixture of this.fixtures) {
      fixture.startIntensity = fixture.light.intensity;
      fixture.startPowerLumens = fixture.light.power;
      fixture.startColor.copy(fixture.light.color);
      fixture.startAngle = fixture.light.angle;
      fixture.startPenumbra = fixture.light.penumbra;
      fixture.startPosition.copy(fixture.light.position);
      fixture.startTarget.copy(fixture.target.position);
      fixture.startBeamOpacity = fixture.beamMaterial.opacity;
      fixture.startSourceGlowOpacity = fixture.sourceGlowMaterial?.opacity ?? 0;
      fixture.startRimFlareOpacity = fixture.rimFlareMaterial?.opacity ?? 0;
      fixture.startBackdropHaloOpacity = fixture.backdropHaloMaterial?.opacity ?? 0;
      if (fixture.group === 'backdrop') {
        this.startBackdropZ = fixture.light.position.z;
      }
    }
  }

  private hasTargetChanges(): boolean {
    if (
      Math.abs(this.startAmbient - this.targetAmbient) > 0.002 ||
      Math.abs(this.startHemisphere - this.targetHemisphere) > 0.002 ||
      Math.abs(this.startLantern - this.targetLantern) > 0.002 ||
      Math.abs(this.startExposure - this.targetExposure) > 0.002 ||
      Math.abs(this.startFogDensity - this.targetFogDensity) > 0.00001 ||
      Math.abs(this.startDustOpacity - this.targetDustOpacity) > 0.002 ||
      this.colorIsChanging(this.startBackgroundColor, this.backgroundColorTarget) ||
      this.colorIsChanging(this.startFogColor, this.targetFogColor)
    ) {
      return true;
    }

    return this.fixtures.some((fixture) => {
      const isBackdrop = fixture.group === 'backdrop';
      const startOutput = isBackdrop ? fixture.startPowerLumens : fixture.startIntensity;
      const targetOutput = isBackdrop ? fixture.targetPowerLumens : fixture.targetIntensity;
      return (
        Math.abs(startOutput - targetOutput) > (isBackdrop ? 0.5 : 0.002) ||
        (fixture.group === 'corner' &&
          fixture.startTarget.distanceToSquared(fixture.targetTarget) > 0.0001) ||
        (isBackdrop && Math.abs(fixture.startAngle - this.targetBackdropAngle) > 0.001) ||
        (isBackdrop && Math.abs(fixture.startPenumbra - this.targetBackdropPenumbra) > 0.001) ||
        (isBackdrop && Math.abs(fixture.startPosition.z - this.targetBackdropZ) > 0.001) ||
        Math.abs(fixture.startBeamOpacity - fixture.targetBeamOpacity) > 0.002 ||
        Math.abs(fixture.startSourceGlowOpacity - fixture.targetSourceGlowOpacity) > 0.002 ||
        Math.abs(fixture.startRimFlareOpacity - fixture.targetRimFlareOpacity) > 0.002 ||
        Math.abs(fixture.startBackdropHaloOpacity - fixture.targetBackdropHaloOpacity) > 0.002 ||
        this.colorIsChanging(fixture.startColor, fixture.targetColor)
      );
    });
  }

  private getFixtureColor(
    id: string,
    group: FixtureGroup,
    baseColor: number,
    state: LuxuryStudioState
  ): number {
    if (state.accentLightsOn && group === 'rim') {
      if (state.accentPalette === 'violet') return id.endsWith('left') ? 0xa99aff : 0xe98af7;
      if (state.accentPalette === 'cyan') return id.endsWith('left') ? 0x53d4e7 : 0x8cebd0;
      return id.endsWith('left') ? 0x79aaff : 0xff7cba;
    }
    if (group === 'key' || group === 'corner' || group === 'fill') {
      if (state.vibe === 'warm') return group === 'key' ? 0xfff2df : 0xffe7d2;
      if (state.vibe === 'cool') return group === 'key' ? 0xeaf5ff : 0xdceeff;
      if (state.vibe === 'sunset') return group === 'key' ? 0xffd6aa : 0xffc9a2;
    }
    if (group === 'top') {
      if (state.vibe === 'warm' || state.vibe === 'sunset') return 0xfff2e2;
      if (state.vibe === 'cool') return 0xeaf4ff;
    }
    if (group === 'rim' && state.vibe === 'cool') return 0xc6e3ff;
    if (group === 'rim' && state.vibe === 'sunset') return 0xffd4ad;
    return baseColor;
  }

  public setAudioAnalysis(
    frame: AudioAnalysisFrame | null,
    enabled: boolean,
    sensitivity: number,
    smoothing: number,
    fadeDurationMs: number,
    nowMs: number
  ) {
    const shouldBeActive = enabled && frame !== null;
    if (shouldBeActive !== this.audioActive) {
      this.advanceAudioBlend(nowMs);
      this.audioBlendStart = this.audioBlend;
      this.audioBlendTarget = shouldBeActive ? 1 : 0;
      this.audioBlendStartTime = nowMs;
      this.audioBlendDurationMs = THREE.MathUtils.clamp(fadeDurationMs, 100, 5000);
      if (shouldBeActive) {
        this.audioAimHasTarget = false;
        this.audioAimReturning = false;
        this.lastAudioBeatCount = frame?.beatCount ?? 0;
      } else {
        this.beginAudioAimReturn(nowMs, this.audioBlendDurationMs);
      }
    }

    this.audioActive = shouldBeActive;
    if (shouldBeActive && frame) {
      this.audioFrameSnapshot.rms = frame.rms;
      this.audioFrameSnapshot.bass = frame.bass;
      this.audioFrameSnapshot.mid = frame.mid;
      this.audioFrameSnapshot.treble = frame.treble;
      this.audioFrameSnapshot.beat = frame.beat;
      this.audioFrameSnapshot.beatStrength = frame.beatStrength;
      this.audioFrameSnapshot.beatCount = frame.beatCount;
      this.audioFrameSnapshot.bpm = frame.bpm;
      this.audioFrame = this.audioFrameSnapshot;
    }
    this.audioSensitivity = THREE.MathUtils.clamp(sensitivity, 0.5, 2.5);
    this.audioSmoothing = THREE.MathUtils.clamp(smoothing, 0, 100);

    if (
      shouldBeActive &&
      frame?.beat &&
      frame.beatCount !== this.lastAudioBeatCount
    ) {
      this.lastAudioBeatCount = frame.beatCount;
      this.audioBeatPeak = 0.55 + frame.beatStrength * 0.45;
      this.audioBeatStartTime = nowMs;
      this.audioBeatDurationMs = this.getAudioFadeDuration(frame.bpm, fadeDurationMs);
      this.beginAudioBeatAim(frame.beatCount, frame.bpm, nowMs);
    }
  }

  private advanceAudioBlend(nowMs: number) {
    const rawProgress = THREE.MathUtils.clamp(
      (nowMs - this.audioBlendStartTime) / this.audioBlendDurationMs,
      0,
      1
    );
    const easedProgress = rawProgress * rawProgress * (3 - 2 * rawProgress);
    this.audioBlend = THREE.MathUtils.lerp(
      this.audioBlendStart,
      this.audioBlendTarget,
      easedProgress
    );
  }

  private getAudioFadeDuration(bpm: number | null, fallback: number) {
    if (bpm === null || !Number.isFinite(bpm)) {
      return THREE.MathUtils.clamp(fallback, 180, 2200);
    }
    if (bpm < 90) {
      return THREE.MathUtils.mapLinear(THREE.MathUtils.clamp(bpm, 40, 90), 40, 90, 2200, 1200);
    }
    if (bpm < 115) {
      return THREE.MathUtils.mapLinear(bpm, 90, 115, 1200, 500);
    }
    return THREE.MathUtils.mapLinear(THREE.MathUtils.clamp(bpm, 115, 200), 115, 200, 500, 180);
  }

  private beginAudioAimReturn(nowMs: number, durationMs: number) {
    const cornerFixture = this.fixtures.find((fixture) => fixture.group === 'corner');
    if (!cornerFixture || !this.audioAimHasTarget) {
      this.audioAimReturning = false;
      return;
    }
    this.audioAimStart.copy(cornerFixture.target.position);
    this.audioAimTarget.copy(cornerFixture.targetTarget);
    this.audioAimStartTime = nowMs;
    this.audioAimDurationMs = durationMs;
    this.audioAimReturning = true;
    this.audioAimHasTarget = false;
  }

  private beginAudioBeatAim(beatCount: number, bpm: number | null, nowMs: number) {
    const cornerFixture = this.fixtures.find((fixture) => fixture.group === 'corner');
    if (!cornerFixture || !this.leftCornerEnabled) return;

    const beatPhase = beatCount % 4;
    const offsetX = beatPhase === 1 ? 0.34 : beatPhase === 3 ? -0.34 : 0;
    const offsetY = beatPhase === 0 ? 0.12 : beatPhase === 2 ? -0.1 : 0;
    const offsetZ = beatPhase === 1 ? -0.12 : beatPhase === 3 ? 0.12 : 0;
    this.audioAimStart.copy(cornerFixture.target.position);
    this.audioAimTarget.set(
      cornerFixture.baseTarget.x + offsetX,
      cornerFixture.baseTarget.y + offsetY,
      cornerFixture.baseTarget.z + offsetZ
    );
    this.audioAimStartTime = nowMs;
    this.audioAimDurationMs =
      bpm !== null && bpm > 0
        ? THREE.MathUtils.clamp((60000 / bpm) * 0.75, 180, 1400)
        : 650;
    this.audioAimHasTarget = true;
    this.audioAimReturning = false;
  }

  public update(deltaSeconds: number, elapsedSeconds: number): boolean {
    const nowMs = performance.now();
    this.advanceAudioBlend(nowMs);
    if (this.audioBeatPeak > 0.002) {
      const pulseProgress = THREE.MathUtils.clamp(
        (nowMs - this.audioBeatStartTime) / this.audioBeatDurationMs,
        0,
        1
      );
      this.audioBeatPulse =
        this.audioBeatPeak * (1 - pulseProgress) * (1 - pulseProgress);
      if (pulseProgress >= 1) this.audioBeatPeak = 0;
    } else {
      this.audioBeatPulse = 0;
    }

    const rawProgress = this.transitionActive
      ? THREE.MathUtils.clamp(
          (performance.now() - this.transitionStartTime) / this.transitionDurationMs,
          0,
          1
        )
      : 1;
    const easedProgress = rawProgress * rawProgress * (3 - 2 * rawProgress);

    this.applyTransitionFrame(easedProgress, elapsedSeconds);
    this.updateAudioGroupResponses(deltaSeconds);
    this.applyAudioOverlay();
    if (!this.audioActive && this.audioBlend <= 0.002) {
      this.audioFrame = null;
    }
    if (rawProgress >= 1) {
      this.transitionActive = false;
    }

    const keyFixture = this.fixtures.find((fixture) => fixture.group === 'key');
    const animateDust =
      this.currentDustOpacity > 0.002 && (keyFixture?.light.intensity ?? 0) > 0.002;
    return (
      this.transitionActive ||
      this.autoCycleOn ||
      animateDust ||
      Math.abs(this.audioBlendTarget - this.audioBlend) > 0.002 ||
      this.audioBeatPulse > 0.002 ||
      this.audioAimReturning
    );
  }

  private updateAudioGroupResponses(deltaSeconds: number) {
    if (!this.audioActive || !this.audioFrame) return;

    const sensitivity = this.audioSensitivity;
    const bass = THREE.MathUtils.clamp(this.audioFrame.bass * sensitivity, 0, 1);
    const mid = THREE.MathUtils.clamp(this.audioFrame.mid * sensitivity, 0, 1);
    const treble = THREE.MathUtils.clamp(this.audioFrame.treble * sensitivity, 0, 1);
    const rms = THREE.MathUtils.clamp(this.audioFrame.rms * sensitivity, 0, 1);
    const beat = this.audioBeatPulse;
    const bassFactor = this.audioBandFactor(bass, 0.045);
    const keyFactor = Math.max(bassFactor, beat > 0.04 ? 0.7 + beat * 0.5 : 0);
    this.audioGroupTargets[0] = keyFactor;
    this.audioGroupTargets[1] =
      beat > 0.08 ? Math.min(1.25, 0.78 + beat * 0.45) : bassFactor * 0.45;
    this.audioGroupTargets[2] = this.audioBandFactor(mid, 0.04);
    this.audioGroupTargets[3] = bassFactor;
    this.audioGroupTargets[4] = this.audioBandFactor(rms, 0.035);
    this.audioGroupTargets[5] = this.audioBandFactor(treble, 0.045);
    this.audioGroupTargets[6] = this.audioBandFactor(mid, 0.035);
    const smoothing = THREE.MathUtils.mapLinear(this.audioSmoothing, 0, 100, 22, 4);
    for (let index = 0; index < this.audioGroupTargets.length; index++) {
      this.audioGroupResponses[index] = THREE.MathUtils.damp(
        this.audioGroupResponses[index],
        this.audioGroupTargets[index],
        smoothing,
        deltaSeconds
      );
    }
  }

  private audioBandFactor(energy: number, gate: number) {
    if (energy < gate) return 0.025;
    return THREE.MathUtils.clamp(0.35 + energy * 1.7, 0.35, 1.25);
  }

  private getAudioGroupResponse(group: FixtureGroup) {
    switch (group) {
      case 'key':
        return this.audioGroupResponses[0];
      case 'corner':
        return this.audioGroupResponses[1];
      case 'fill':
        return this.audioGroupResponses[2];
      case 'columns':
        return this.audioGroupResponses[3];
      case 'top':
        return this.audioGroupResponses[4];
      case 'rim':
        return this.audioGroupResponses[5];
      case 'backdrop':
        return this.audioGroupResponses[6];
    }
  }

  private applyAudioOverlay() {
    const frame = this.audioFrame;
    const blend = this.audioBlend;
    if (!frame || blend <= 0.002) return;

    const sensitivity = this.audioSensitivity;
    const mid = THREE.MathUtils.clamp(frame.mid * sensitivity, 0, 1);
    const rms = THREE.MathUtils.clamp(frame.rms * sensitivity, 0, 1);

    if (this.ambientEnabled) {
      this.ambientLight.intensity += rms * 0.06 * blend;
      this.hemisphereLight.intensity += rms * 0.035 * blend;
    }
    this.renderer.toneMappingExposure += rms * 0.06 * blend;
    this.fog.density += mid * 0.00008 * blend;

    for (const fixture of this.fixtures) {
      const response = this.getAudioGroupResponse(fixture.group);
      const responseScale = THREE.MathUtils.lerp(1, response, blend);

      if (fixture.group === 'backdrop') {
        if (fixture.light.power > 0.002) {
          fixture.light.power *= responseScale;
        }
      } else if (fixture.light.intensity > 0.002) {
        fixture.light.intensity *= responseScale;
      }
      fixture.light.visible = fixture.light.visible && responseScale > 0.05;

      if (fixture.beam.visible) {
        fixture.beamMaterial.opacity *= responseScale;
      }
      if (fixture.sourceGlowMaterial && fixture.sourceGlow?.visible) {
        fixture.sourceGlowMaterial.opacity *= responseScale;
      }
      if (fixture.rimFlareMaterial && fixture.rimFlare?.visible) {
        fixture.rimFlareMaterial.opacity *= responseScale;
      }
      if (fixture.backdropHaloMaterial && fixture.backdropHalo?.visible) {
        fixture.backdropHaloMaterial.opacity *= responseScale;
      }
    }

    if (this.dustMaterial && this.dustPoints?.visible) {
      this.dustMaterial.opacity *= THREE.MathUtils.lerp(
        1,
        this.audioGroupResponses[0],
        blend
      );
    }
  }

  private applyTransitionFrame(progress: number, elapsedSeconds: number) {
    this.ambientLight.intensity = THREE.MathUtils.lerp(
      this.startAmbient,
      this.targetAmbient,
      progress
    );
    this.hemisphereLight.intensity = THREE.MathUtils.lerp(
      this.startHemisphere,
      this.targetHemisphere,
      progress
    );
    this.lanternPointLight.intensity = THREE.MathUtils.lerp(
      this.startLantern,
      this.targetLantern,
      progress
    );
    this.renderer.toneMappingExposure = THREE.MathUtils.lerp(
      this.startExposure,
      this.targetExposure,
      progress
    );
    if (this.scene.background instanceof THREE.Color) {
      this.scene.background
        .copy(this.startBackgroundColor)
        .lerp(this.backgroundColorTarget, progress);
    }
    this.fog.color.copy(this.startFogColor).lerp(this.targetFogColor, progress);
    this.fog.density = THREE.MathUtils.lerp(
      this.startFogDensity,
      this.targetFogDensity,
      progress
    );
    this.ambientLight.visible =
      this.ambientLight.intensity > 0.002 || this.targetAmbient > 0.002;
    this.hemisphereLight.visible =
      this.hemisphereLight.intensity > 0.002 || this.targetHemisphere > 0.002;

    for (const fixture of this.fixtures) {
      const isBackdrop = fixture.group === 'backdrop';
      if (isBackdrop) {
        fixture.light.angle = THREE.MathUtils.lerp(
          fixture.startAngle,
          this.targetBackdropAngle,
          progress
        );
        fixture.light.penumbra = THREE.MathUtils.lerp(
          fixture.startPenumbra,
          this.targetBackdropPenumbra,
          progress
        );
        fixture.light.power = THREE.MathUtils.lerp(
          fixture.startPowerLumens,
          fixture.targetPowerLumens,
          progress
        );
      } else {
        fixture.light.intensity = THREE.MathUtils.lerp(
          fixture.startIntensity,
          fixture.targetIntensity,
          progress
        );
      }
      fixture.light.color.copy(fixture.startColor).lerp(fixture.targetColor, progress);

      const currentOutput = isBackdrop ? fixture.light.power : fixture.light.intensity;
      const targetOutput = isBackdrop ? fixture.targetPowerLumens : fixture.targetIntensity;
      fixture.light.visible = currentOutput > 0.002 || targetOutput > 0.002;
      fixture.light.castShadow = fixture.id === 'cross-key' && this.shadowsEnabled;

      fixture.beamMaterial.color.copy(fixture.light.color);
      fixture.beamMaterial.opacity = THREE.MathUtils.lerp(
        fixture.startBeamOpacity,
        fixture.targetBeamOpacity,
        progress
      );
      fixture.beam.visible = fixture.beamMaterial.opacity > 0.002;

      if (fixture.sourceGlowMaterial) {
        fixture.sourceGlowMaterial.color.copy(fixture.light.color);
        fixture.sourceGlowMaterial.opacity = THREE.MathUtils.lerp(
          fixture.startSourceGlowOpacity,
          fixture.targetSourceGlowOpacity,
          progress
        );
        fixture.sourceGlow!.visible = fixture.sourceGlowMaterial.opacity > 0.002;
      }
      if (fixture.rimFlareMaterial) {
        fixture.rimFlareMaterial.color.copy(fixture.light.color);
        fixture.rimFlareMaterial.opacity = THREE.MathUtils.lerp(
          fixture.startRimFlareOpacity,
          fixture.targetRimFlareOpacity,
          progress
        );
        fixture.rimFlare!.visible = fixture.rimFlareMaterial.opacity > 0.002;
      }
      if (fixture.backdropHaloMaterial) {
        fixture.backdropHaloMaterial.color.copy(fixture.light.color);
        fixture.backdropHaloMaterial.opacity = THREE.MathUtils.lerp(
          fixture.startBackdropHaloOpacity,
          fixture.targetBackdropHaloOpacity,
          progress
        );
        fixture.backdropHalo!.visible = fixture.backdropHaloMaterial.opacity > 0.002;
      }

      if (isBackdrop && this.backdropModel) {
        this.updateBackdropFixtureModel(fixture, this.backdropModel, fixture.light.visible);
      }
    }

    this.currentDustOpacity = THREE.MathUtils.lerp(
      this.startDustOpacity,
      this.targetDustOpacity,
      progress
    );
    if (this.dustMaterial && this.dustPoints) {
      this.dustMaterial.opacity = this.currentDustOpacity;
      const keyFixture = this.fixtures.find((fixture) => fixture.group === 'key');
      if (keyFixture) this.dustMaterial.color.copy(keyFixture.light.color);
      this.dustPoints.visible = this.currentDustOpacity > 0.002;
    }

    this.updateFixtureMotion(elapsedSeconds, progress);
    this.updateDustMotes(elapsedSeconds);
  }

  private updateFixtureMotion(elapsedSeconds: number, progress: number) {
    for (const fixture of this.fixtures) {
      const canSway =
        this.autoCycleOn &&
        !fixture.light.castShadow &&
        fixture.group !== 'backdrop' &&
        fixture.group !== 'corner';
      const motion = canSway ? Math.sin(elapsedSeconds * 0.32 + fixture.phase) : 0;
      const backdropZ =
        fixture.group === 'backdrop'
          ? THREE.MathUtils.lerp(this.startBackdropZ, this.targetBackdropZ, progress)
          : fixture.basePosition.z;
      fixture.light.position.set(
        fixture.basePosition.x,
        fixture.basePosition.y + motion * 0.035,
        backdropZ
      );
      if (fixture.group === 'corner') {
        fixture.target.position
          .copy(fixture.startTarget)
          .lerp(fixture.targetTarget, progress);
        if (this.audioActive && this.audioAimHasTarget && this.leftCornerEnabled) {
          this.applyAudioAim(fixture, performance.now());
        } else if (this.audioAimReturning) {
          if (this.applyAudioAim(fixture, performance.now())) {
            this.audioAimReturning = false;
          }
        }
      } else {
        fixture.target.position.set(
          fixture.baseTarget.x + motion * 0.045,
          fixture.baseTarget.y,
          fixture.baseTarget.z
        );
      }
      if (fixture.fixtureModel) {
        fixture.fixtureModel.position.copy(fixture.light.position);
        fixture.fixtureModel.lookAt(fixture.target.position);
      }
      this.projectedStart.copy(fixture.light.position).project(this.camera);
      this.projectedEnd.copy(fixture.target.position).project(this.camera);
      const screenAngle = Math.atan2(
        this.projectedEnd.y - this.projectedStart.y,
        this.projectedEnd.x - this.projectedStart.x
      ) - Math.PI / 2;
      const beamDistance = fixture.light.position.distanceTo(fixture.target.position);
      fixture.root.position.copy(fixture.light.position).lerp(fixture.target.position, 0.5);
      const beamWidth =
        fixture.group === 'backdrop'
          ? beamDistance * 2 * Math.tan(fixture.light.angle)
          : beamDistance * 0.3;
      const beamSoftening = this.fadeOutSoftening(
        fixture.startBeamOpacity,
        fixture.targetBeamOpacity,
        progress
      );
      fixture.beam.scale.set(
        Math.max(0.85, beamWidth * (1 + beamSoftening)),
        beamDistance * (1.12 + beamSoftening * 0.12),
        1
      );
      fixture.beamMaterial.rotation = screenAngle;

      if (fixture.sourceGlow) {
        fixture.sourceGlow.position.copy(fixture.light.position);
        const softening = this.fadeOutSoftening(
          fixture.startSourceGlowOpacity,
          fixture.targetSourceGlowOpacity,
          progress
        );
        fixture.sourceGlow.scale.set(0.9 * (1 + softening), 0.45 * (1 + softening), 1);
      }
      if (fixture.rimFlare) {
        fixture.rimFlare.position.copy(fixture.light.position);
        this.backdropDirection
          .copy(fixture.target.position)
          .sub(fixture.light.position)
          .normalize();
        this.projectedStart.copy(this.camera.position).sub(fixture.light.position).normalize();
        fixture.rimFlare.visible =
          fixture.rimFlareMaterial!.opacity > 0.002 &&
          this.backdropDirection.dot(this.projectedStart) > 0.55;
        const softening = this.fadeOutSoftening(
          fixture.startRimFlareOpacity,
          fixture.targetRimFlareOpacity,
          progress
        );
        fixture.rimFlare.scale.set(1.8 * (1 + softening * 1.5), 0.16 * (1 + softening), 1);
      }
      if (fixture.backdropHalo && fixture.backdropHaloMaterial) {
        fixture.backdropHalo.position.set(
          fixture.target.position.x,
          fixture.target.position.y,
          BACKDROP_WALL_Z + 0.025
        );
        const softening = this.fadeOutSoftening(
          fixture.startBackdropHaloOpacity,
          fixture.targetBackdropHaloOpacity,
          progress
        );
        const haloDiameter = Math.max(0.7, beamWidth * 0.72 * (1 + softening));
        fixture.backdropHalo.scale.set(haloDiameter, haloDiameter * 0.72, 1);
        fixture.backdropHaloMaterial.color.copy(fixture.light.color);
      }
    }
  }

  private applyAudioAim(fixture: SpotlightFixture, nowMs: number) {
    const progress = THREE.MathUtils.clamp(
      (nowMs - this.audioAimStartTime) / this.audioAimDurationMs,
      0,
      1
    );
    const easedProgress = progress * progress * (3 - 2 * progress);
    fixture.target.position.copy(this.audioAimStart).lerp(this.audioAimTarget, easedProgress);
    return progress >= 1;
  }

  private fadeOutSoftening(startOpacity: number, targetOpacity: number, progress: number): number {
    return targetOpacity < startOpacity ? 0.55 * progress : 0;
  }

  private updateDustMotes(elapsedSeconds: number) {
    const keyFixture = this.fixtures.find((fixture) => fixture.group === 'key');
    if (
      !keyFixture ||
      !this.dustPoints ||
      !this.dustPositions ||
      this.currentDustOpacity <= 0.002
    ) {
      return;
    }

    this.dustDirection
      .copy(keyFixture.target.position)
      .sub(keyFixture.light.position)
      .normalize();
    this.dustRight.set(0, 1, 0).cross(this.dustDirection).normalize();
    if (this.dustRight.lengthSq() < 0.001) {
      this.dustRight.set(1, 0, 0);
    }
    this.dustUp.copy(this.dustDirection).cross(this.dustRight).normalize();
    const beamLength = keyFixture.light.position.distanceTo(keyFixture.target.position);
    const coneTangent = Math.tan(keyFixture.light.angle * 0.65);
    const trebleEnergy = this.audioFrame
      ? THREE.MathUtils.clamp(this.audioFrame.treble * this.audioSensitivity, 0, 1) *
        this.audioBlend
      : 0;
    const dustSpeed = 1 + trebleEnergy * 0.85;

    for (let index = 0; index < this.dustPhases.length; index++) {
      const phase = this.dustPhases[index];
      const alongRatio = (phase + elapsedSeconds * 0.035 * dustSpeed) % 1;
      const angle = phase * Math.PI * 2 + elapsedSeconds * 0.18 * dustSpeed;
      const radius =
        alongRatio * beamLength * coneTangent * (0.42 + 0.35 * Math.sin(angle * 1.7));
      this.dustPosition
        .copy(keyFixture.light.position)
        .addScaledVector(this.dustDirection, alongRatio * beamLength)
        .addScaledVector(this.dustRight, Math.cos(angle) * radius)
        .addScaledVector(this.dustUp, Math.sin(angle) * radius);
      const offset = index * 3;
      this.dustPositions[offset] = this.dustPosition.x;
      this.dustPositions[offset + 1] = this.dustPosition.y;
      this.dustPositions[offset + 2] = this.dustPosition.z;
    }

    const positionAttribute = this.dustPoints.geometry.getAttribute(
      'position'
    ) as THREE.BufferAttribute;
    positionAttribute.needsUpdate = true;
  }

  private colorIsChanging(current: THREE.Color, target: THREE.Color): boolean {
    const epsilon = 0.002;
    return (
      Math.abs(current.r - target.r) > epsilon ||
      Math.abs(current.g - target.g) > epsilon ||
      Math.abs(current.b - target.b) > epsilon
    );
  }

  public dispose() {
    this.scene.remove(this.lightRig);

    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    const textures = new Set<THREE.Texture>();
    this.lightRig.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (mesh.geometry) geometries.add(mesh.geometry);
      if (mesh.material) {
        const meshMaterials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        meshMaterials.forEach((material) => {
          materials.add(material);
          Object.values(material).forEach((value) => {
            if (value instanceof THREE.Texture) textures.add(value);
          });
        });
      }
    });
    geometries.forEach((geometry) => geometry.dispose());
    materials.forEach((material) => material.dispose());
    textures.forEach((texture) => texture.dispose());
  }
}
