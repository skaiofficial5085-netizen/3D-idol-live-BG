import * as THREE from 'three';
import {
  AudioAnalysisFrame,
  AudioLightId,
  AudioSyncProfile,
  LightLevel,
  LightingVibe,
  LuxuryStudioState,
} from '../types';
import { AUDIO_LIGHT_IDS, createDefaultAudioProfile } from '../audio/audioPresets';
import { createSoftGlowTexture } from './proceduralTextures';
import { RED_STUDIO_WALL_Z, RedStudioSceneComponents } from './RedStudioScene';

type RedCueKey = 'KEY' | 'FILL' | 'TOP' | 'RIM_L' | 'RIM_R' | 'BACKDROP';

const RED_CUE_KEYS: readonly RedCueKey[] = ['KEY', 'FILL', 'TOP', 'RIM_L', 'RIM_R', 'BACKDROP'];

interface RedCueState {
  currentInt: number;
  targetInt: number;
  attack: number;
  release: number;
  isActive: boolean;
  fadeFrom: number;
  fadeStartTime: number;
  fadeDurationMs: number;
}

interface RedCuePreset {
  name: string;
  active: readonly RedCueKey[];
}

const RED_CUE_PRESETS = {
  smoothSequence: [
    { name: 'red-dual-rim', active: ['RIM_L', 'RIM_R'] },
    { name: 'red-key-backdrop', active: ['KEY', 'BACKDROP'] },
    { name: 'red-top-rim-l-backdrop', active: ['TOP', 'RIM_L', 'BACKDROP'] },
    { name: 'red-solo-key', active: ['KEY'] },
    { name: 'red-solo-rim-l', active: ['RIM_L'] },
    { name: 'red-key-rim-r', active: ['KEY', 'RIM_R'] },
  ] as readonly RedCuePreset[],
  dynamicLow: [
    { name: 'red-low-dual-rim', active: ['RIM_L', 'RIM_R'] },
    { name: 'red-low-key-rim-r', active: ['KEY', 'RIM_R'] },
    { name: 'red-low-rim-l-key', active: ['RIM_L', 'KEY'] },
    { name: 'red-low-solo-rim-l', active: ['RIM_L'] },
  ] as readonly RedCuePreset[],
  chase: [
    { name: 'red-chase-key-rim-r', active: ['KEY', 'RIM_R'] },
    { name: 'red-chase-top-backdrop', active: ['TOP', 'BACKDROP'] },
    { name: 'red-chase-fill-rim-l', active: ['FILL', 'RIM_L'] },
    { name: 'red-chase-rims-backdrop', active: ['RIM_L', 'RIM_R', 'BACKDROP'] },
  ] as readonly RedCuePreset[],
  fullStage: {
    name: 'red-full-stage',
    active: ['KEY', 'FILL', 'TOP', 'RIM_L', 'RIM_R', 'BACKDROP'],
  } as RedCuePreset,
};

const DROP_DIM_ROTATION: readonly (readonly RedCueKey[])[] = [
  ['FILL', 'TOP'],
  ['RIM_L', 'BACKDROP'],
  ['FILL'],
  ['KEY', 'RIM_R'],
  ['TOP', 'RIM_L'],
  ['BACKDROP'],
  ['RIM_R', 'FILL'],
  ['TOP'],
];

const RED_BG_COLORS: Record<LightingVibe, Record<LightLevel, number>> = {
  neutral: { bright: 0x5c0810, medium: 0x2e0409, dark: 0x090204 },
  warm: { bright: 0x62030a, medium: 0x350408, dark: 0x0b0203 },
  cool: { bright: 0x240b18, medium: 0x160916, dark: 0x05060c },
  sunset: { bright: 0x5c1808, medium: 0x380d05, dark: 0x0c0402 },
};

const RED_LEVEL_EXPOSURE: Record<LightLevel, number> = {
  dark: 0.72,
  medium: 0.94,
  bright: 1.06,
};

const RED_LEVEL_AMBIENT: Record<LightLevel, [number, number]> = {
  dark: [0.028, 0.055],
  medium: [0.3, 0.55],
  bright: [0.65, 1.25],
};

const RED_LEVEL_INTENSITIES = {
  key: { dark: 0.34, medium: 0.96, bright: 1.55 },
  warmSpot: { dark: 4.0, medium: 3.8, bright: 4.5 },
  fill: { dark: 0.0, medium: 0.55, bright: 1.2 },
  top: { dark: 0.5, medium: 1.25, bright: 2.2 },
  rim: { dark: 3.25, medium: 2.25, bright: 2.0 },
  corner: { dark: 2.1, medium: 2.25, bright: 2.4 },
  woodAccent: { dark: 2.3, medium: 2.1, bright: 2.6 },
} as const;

const RED_VOLUMETRIC_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vViewNormal;
  varying vec3 vViewDir;

  void main() {
    vUv = uv;
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    vViewNormal = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPosition.xyz);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const RED_VOLUMETRIC_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uTime;
  uniform float uPhase;

  varying vec2 vUv;
  varying vec3 vViewNormal;
  varying vec3 vViewDir;

  void main() {
    float axial = 1.0 - vUv.y;
    float edgeSoftness = pow(abs(dot(normalize(vViewNormal), normalize(vViewDir))), 1.75);
    float nearFade = smoothstep(0.0, 0.1, axial);
    float farFade = pow(clamp(1.0 - axial, 0.0, 1.0), 1.45) * smoothstep(1.0, 0.72, axial);
    float shimmer = 0.9 + 0.1 * sin(axial * 12.0 - uTime * 1.25 + uPhase * 3.0);
    float alpha = clamp(edgeSoftness * nearFade * farFade * shimmer * uOpacity, 0.0, 0.14);
    gl_FragColor = vec4(uColor, alpha);
  }
`;

function cubicEaseInOut(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
}

function cubicEaseOut(t: number): number {
  return 1 - (1 - t) ** 3;
}

function createInitialCueState(): RedCueState {
  return {
    currentInt: 1,
    targetInt: 1,
    attack: 0.12,
    release: 0.05,
    isActive: true,
    fadeFrom: 1,
    fadeStartTime: 0,
    fadeDurationMs: 0,
  };
}

interface RedPhysicalFixture {
  id: 'warmSpot' | 'fill' | 'top' | 'rimL' | 'rimR' | 'corner' | 'woodAccent';
  audioId: AudioLightId;
  cueKey?: RedCueKey;
  group: THREE.Group;
  spot: THREE.SpotLight;
  targetObj: THREE.Object3D;
  emissiveMat: THREE.MeshBasicMaterial;
  glowSprite: THREE.Sprite;
  glowMat: THREE.SpriteMaterial;
  coneMesh: THREE.Mesh<THREE.ConeGeometry, THREE.ShaderMaterial>;
  coneMat: THREE.ShaderMaterial;
  basePos: THREE.Vector3;
  baseTarget: THREE.Vector3;
  baseAngle: number;
  basePenumbra: number;
  startIntensity: number;
  targetIntensity: number;
  startColor: THREE.Color;
  targetColor: THREE.Color;
  phase: number;
}

export class RedLightingManager {
  private readonly scene: THREE.Scene;
  private readonly stage: THREE.Group;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly fog: THREE.FogExp2;
  private readonly components: RedStudioSceneComponents;
  private readonly lightRig = new THREE.Group();
  private readonly glowTexture: THREE.CanvasTexture;
  private readonly sharedConeGeo: THREE.ConeGeometry;

  private readonly ambientLight: THREE.AmbientLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly keyLight: THREE.DirectionalLight;

  private readonly fixtures: RedPhysicalFixture[] = [];
  private readonly backdropStand = new THREE.Group();
  private readonly backdropHead = new THREE.Group();
  private readonly backdropDoors: THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial>[] = [];
  private readonly backdropSpot: THREE.SpotLight;
  private readonly backdropTarget = new THREE.Object3D();
  private readonly backdropLensMat: THREE.MeshBasicMaterial;
  private readonly backdropGlowSprite: THREE.Sprite;
  private readonly backdropGlowMat: THREE.SpriteMaterial;
  private readonly backdropConeMesh: THREE.Mesh<THREE.ConeGeometry, THREE.ShaderMaterial>;
  private readonly backdropConeMat: THREE.ShaderMaterial;
  private readonly backdropHaloSprite: THREE.Sprite;
  private readonly backdropHaloMat: THREE.SpriteMaterial;

  private readonly dustPoints: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  private readonly dustPositions: Float32Array;
  private readonly dustBaseX: Float32Array;
  private readonly dustBaseY: Float32Array;
  private readonly dustBaseZ: Float32Array;
  private readonly dustPhases: Float32Array;
  private readonly dustMat: THREE.PointsMaterial;

  // Reusable scratch objects (Zero-GC in animation loop)
  private readonly startBgColor = new THREE.Color(0x62030a);
  private readonly targetBgColor = new THREE.Color(0x62030a);
  private readonly startAmbientColor = new THREE.Color(0xfff5f0);
  private readonly targetAmbientColor = new THREE.Color(0xfff5f0);
  private readonly startKeyColor = new THREE.Color(0xfffaf0);
  private readonly targetKeyColor = new THREE.Color(0xfffaf0);
  private readonly startBackdropColor = new THREE.Color(0x3b82f6);
  private readonly targetBackdropColor = new THREE.Color(0x3b82f6);
  private readonly audioWarmColor = new THREE.Color(0xffd7a1);
  private readonly audioCoolColor = new THREE.Color(0x9ec6f2);
  private readonly audioTempColor = new THREE.Color();
  private readonly scratchVec = new THREE.Vector3();

  private startAmbient = 0.65;
  private targetAmbient = 0.65;
  private startHemi = 1.25;
  private targetHemi = 1.25;
  private startKey = 1.55;
  private targetKey = 1.55;
  private startExposure = 1.06;
  private targetExposure = 1.06;
  private startEnvIntensity = 0.25;
  private targetEnvIntensity = 0.25;
  private startFogDensity = 0.032;
  private targetFogDensity = 0.032;
  private startBackdropPower = 4.5;
  private targetBackdropPower = 4.5;
  private startBackdropAngle = THREE.MathUtils.degToRad(42);
  private targetBackdropAngle = THREE.MathUtils.degToRad(42);
  private startBackdropPenumbra = 0.75;
  private targetBackdropPenumbra = 0.75;
  private startBackdropDist = 1.6;
  private targetBackdropDist = 1.6;

  private level: LightLevel = 'bright';
  private lastObservedLevel: LightLevel = 'bright';
  private lastPeakDropTriggerId = 0;
  private latestStateSnapshot: LuxuryStudioState | null = null;
  private onPeakDropComplete: (() => void) | null = null;
  private peakDropActive = false;
  private peakDropStartTime = 0;
  private readonly peakDropDurationMs = 2000;

  private transitionStartTime = 0;
  private transitionDurationMs = 1500;
  private transitionActive = false;
  private hasInitialized = false;
  private ambientEnabled = true;
  private keyEnabled = true;
  private backdropEnabled = true;
  private shadowsEnabled = true;
  private showBeams = false;
  private autoCycleOn = false;

  // Audio-reactive & Cue engine state
  private audioProfile: AudioSyncProfile = createDefaultAudioProfile('luxuryBright');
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
    energy: 0,
    phase: 'intro',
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
  private audioBeatDurationMs = 450;
  private lastAudioBeatCount = 0;
  private audioColorPhase = 0;

  // Cross-mode frequency coordinators
  private readonly recentBeatTimesMs = new Float64Array(10);
  private recentBeatCursor = 0;
  private smoothedMusicIntensity = 0.35;
  private ambientBassMul = 1;
  private midColumnFollow = 0;
  private midKeyFollow = 0;
  private backdropBassSlow = 0;
  private backdropSmoothPenumbra = 0.75;
  private backdropSmoothDist = 1.6;
  private cornerBeatPeakOffset = 0;
  private cornerBeatPulseStartMs = 0;
  private cornerBeatPulseDurationMs = 420;
  private cornerBeatMul = 1;
  private smoothVol = 0;

  // 6-fixture DMX Cue state
  private readonly cueStates: Record<RedCueKey, RedCueState> = {
    KEY: createInitialCueState(),
    FILL: createInitialCueState(),
    TOP: createInitialCueState(),
    RIM_L: createInitialCueState(),
    RIM_R: createInitialCueState(),
    BACKDROP: createInitialCueState(),
  };
  private readonly cueSignalLevels: Record<RedCueKey, number> = {
    KEY: 1,
    FILL: 1,
    TOP: 1,
    RIM_L: 1,
    RIM_R: 1,
    BACKDROP: 1,
  };
  private readonly audioChannelLevels: Record<AudioLightId, number> = {
    ambient: 0,
    key: 0,
    corner: 0,
    fill: 0,
    columns: 0,
    top: 0,
    rim: 0,
    backdrop: 0,
    lantern: 0,
  };
  private lastCueSwitchMs = 0;
  private lastCueBeatCount = -1;
  private cueSequenceIndex = 0;
  private activeCuePresetName = 'default-base';
  private lastCuePresetId = 'luxuryBright';
  private lastDynamicTier: 'low' | 'chase' | 'drop' = 'low';
  private lastDropDimSwitchMs = 0;
  private lastDropDimBeatCount = -1;
  private dropDimRotationIndex = 0;

  constructor(
    scene: THREE.Scene,
    renderer: THREE.WebGLRenderer,
    fog: THREE.FogExp2,
    components: RedStudioSceneComponents,
    isSoftwareGl: boolean
  ) {
    this.scene = scene;
    this.stage = components.stage;
    this.renderer = renderer;
    this.fog = fog;
    this.components = components;

    this.glowTexture = createSoftGlowTexture();
    // Open cone oriented along +Z (origin at apex)
    this.sharedConeGeo = new THREE.ConeGeometry(1, 1, 24, 1, true);
    this.sharedConeGeo.translate(0, -0.5, 0);
    this.sharedConeGeo.rotateX(-Math.PI / 2);

    this.stage.add(this.lightRig);

    // 1. Original Base Ambient, Hemisphere & Directional Key
    this.ambientLight = new THREE.AmbientLight(0xfff5f0, 0.65);
    this.hemiLight = new THREE.HemisphereLight('#ffffff', '#8f8886', 1.25);
    this.keyLight = new THREE.DirectionalLight('#fffaf0', 1.55);
    this.keyLight.position.set(-1.7, 5.0, 1.8);
    this.keyLight.target.position.set(0.1, 0.9, -0.5);
    this.keyLight.castShadow = !isSoftwareGl;
    this.keyLight.shadow.mapSize.set(isSoftwareGl ? 512 : 2048, isSoftwareGl ? 512 : 2048);
    Object.assign(this.keyLight.shadow.camera, {
      left: -3.5,
      right: 3.5,
      top: 3.5,
      bottom: -3.5,
      near: 0.5,
      far: 12,
    });
    this.keyLight.shadow.bias = -0.0004;
    this.keyLight.shadow.normalBias = 0.012;
    this.keyLight.shadow.radius = 4;
    this.lightRig.add(this.ambientLight, this.hemiLight, this.keyLight, this.keyLight.target);

    // 2. Original Physical Floating Fixtures (kept as base!)
    this.createFixture({
      id: 'warmSpot',
      audioId: 'lantern',
      pos: [-2.6, 3.8, 1.2],
      target: [0.4, 1.6, -1.8],
      color: 0xffb86c,
      intensity: RED_LEVEL_INTENSITIES.warmSpot.bright,
      angle: Math.PI / 5.5,
      penumbra: 0.85,
      isSoftbox: false,
      phase: 0.2,
    });
    this.createFixture({
      id: 'fill',
      audioId: 'fill',
      cueKey: 'FILL',
      pos: [2.8, 3.1, 1.4],
      target: [0.0, 1.2, -0.5],
      color: 0xdbeafe,
      intensity: RED_LEVEL_INTENSITIES.fill.bright,
      angle: Math.PI / 4.2,
      penumbra: 0.9,
      isSoftbox: true,
      phase: 1.4,
    });
    this.createFixture({
      id: 'top',
      audioId: 'top',
      cueKey: 'TOP',
      pos: [0.0, 4.3, 0.1],
      target: [0.0, 0.9, -0.6],
      color: 0xffffff,
      intensity: RED_LEVEL_INTENSITIES.top.bright,
      angle: Math.PI / 4.5,
      penumbra: 0.9,
      isSoftbox: true,
      phase: 2.3,
    });
    this.createFixture({
      id: 'rimL',
      audioId: 'rim',
      cueKey: 'RIM_L',
      pos: [-2.2, 3.2, -1.55],
      target: [-0.3, 1.2, 0.3],
      color: 0xfff3d6,
      intensity: RED_LEVEL_INTENSITIES.rim.bright,
      angle: Math.PI / 5,
      penumbra: 0.7,
      isSoftbox: false,
      phase: 3.1,
    });
    this.createFixture({
      id: 'rimR',
      audioId: 'rim',
      cueKey: 'RIM_R',
      pos: [2.4, 3.2, -1.55],
      target: [0.4, 1.2, 0.3],
      color: 0xfff3d6,
      intensity: RED_LEVEL_INTENSITIES.rim.bright,
      angle: Math.PI / 5,
      penumbra: 0.7,
      isSoftbox: false,
      phase: 4.5,
    });

    // 3. Added Completing Fixtures tailored for Red Livestream Studio:
    //    - Corner Accent Spot (highlights left side table & mannequin; ±25% beat bounce)
    //    - Rear Wood Accent Spot (rakes across rear high platform & steps; Mid % staggered ahead of Key)
    this.createFixture({
      id: 'corner',
      audioId: 'corner',
      pos: [-2.95, 2.55, 0.95],
      target: [-1.15, components.tableTopY + 0.35, -0.62],
      color: 0xffe4b5,
      intensity: RED_LEVEL_INTENSITIES.corner.bright,
      angle: Math.PI / 6.2,
      penumbra: 0.72,
      isSoftbox: false,
      phase: 0.9,
    });
    this.createFixture({
      id: 'woodAccent',
      audioId: 'columns',
      pos: [1.85, 1.35, 0.65],
      target: [0.25, components.platformTopY + 0.95, -1.25],
      color: 0xffcfa0,
      intensity: RED_LEVEL_INTENSITIES.woodAccent.bright,
      angle: Math.PI / 4.8,
      penumbra: 0.85,
      isSoftbox: false,
      phase: 2.8,
    });

    // 4. Upgraded Backdrop Barn Doors Stand (true 1/d² falloff + red-wall halo)
    const blackMat = new THREE.MeshStandardMaterial({
      color: 0x16191d,
      roughness: 0.38,
      metalness: 0.78,
      envMapIntensity: 0.9,
    });
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 1.6, 12), blackMat);
    pole.position.y = 0.8;
    this.backdropStand.add(pole);

    for (let i = 0; i < 3; i++) {
      const ang = (i / 3) * Math.PI * 2;
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.025, 0.55), blackMat);
      leg.position.set(Math.sin(ang) * 0.22, 0.08, Math.cos(ang) * 0.22);
      leg.rotation.y = ang;
      leg.rotation.x = 0.25;
      this.backdropStand.add(leg);
    }

    this.backdropHead.position.set(0, 1.62, 0);
    this.backdropHead.add(new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.24), blackMat));
    const doorGeoH = new THREE.BoxGeometry(0.28, 0.015, 0.18);
    const doorGeoV = new THREE.BoxGeometry(0.015, 0.28, 0.18);
    const topDoor = new THREE.Mesh(doorGeoH, blackMat);
    topDoor.position.set(0, 0.18, 0.17);
    const botDoor = new THREE.Mesh(doorGeoH, blackMat);
    botDoor.position.set(0, -0.18, 0.17);
    const leftDoor = new THREE.Mesh(doorGeoV, blackMat);
    leftDoor.position.set(-0.18, 0, 0.17);
    const rightDoor = new THREE.Mesh(doorGeoV, blackMat);
    rightDoor.position.set(0.18, 0, 0.17);
    this.backdropDoors.push(topDoor, botDoor, leftDoor, rightDoor);
    this.backdropHead.add(topDoor, botDoor, leftDoor, rightDoor);

    this.backdropLensMat = new THREE.MeshBasicMaterial({ color: 0x3b82f6 });
    const lens = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.26), this.backdropLensMat);
    lens.position.z = 0.125;
    this.backdropHead.add(lens);

    this.backdropGlowMat = new THREE.SpriteMaterial({
      map: this.glowTexture,
      color: 0x3b82f6,
      transparent: true,
      opacity: 0.6,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    this.backdropGlowSprite = new THREE.Sprite(this.backdropGlowMat);
    this.backdropGlowSprite.scale.set(1.15, 1.15, 1);
    this.backdropGlowSprite.position.z = 0.18;
    this.backdropHead.add(this.backdropGlowSprite);

    this.backdropConeMat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(0x3b82f6) },
        uOpacity: { value: 0.05 },
        uTime: { value: 0 },
        uPhase: { value: 1.7 },
      },
      vertexShader: RED_VOLUMETRIC_VERTEX_SHADER,
      fragmentShader: RED_VOLUMETRIC_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    this.backdropConeMesh = new THREE.Mesh(this.sharedConeGeo, this.backdropConeMat);
    this.backdropConeMesh.position.z = 0.14;
    this.backdropHead.add(this.backdropConeMesh);

    this.backdropTarget.position.set(0.2, 2.2, RED_STUDIO_WALL_Z + 0.05);
    this.backdropSpot = new THREE.SpotLight(
      0x3b82f6,
      10,
      12,
      THREE.MathUtils.degToRad(42),
      0.75,
      2.0
    );
    this.backdropSpot.position.set(0, 0, 0.12);
    this.backdropSpot.target = this.backdropTarget;
    this.backdropHead.add(this.backdropSpot);

    this.backdropStand.position.set(-2.65, 0, RED_STUDIO_WALL_Z + 1.6);
    this.backdropStand.add(this.backdropHead);
    this.backdropHead.lookAt(this.backdropTarget.position);

    this.backdropHaloMat = new THREE.SpriteMaterial({
      map: this.glowTexture,
      color: 0x3b82f6,
      transparent: true,
      opacity: 0.18,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    this.backdropHaloSprite = new THREE.Sprite(this.backdropHaloMat);
    this.backdropHaloSprite.position.set(0.2, 2.2, RED_STUDIO_WALL_Z + 0.03);
    this.backdropHaloSprite.scale.set(2.4, 2.1, 1);

    this.lightRig.add(this.backdropStand, this.backdropTarget, this.backdropHaloSprite);

    // 5. Floating Dust Motes across the Red Stage
    const dustCount = 140;
    this.dustPositions = new Float32Array(dustCount * 3);
    this.dustBaseX = new Float32Array(dustCount);
    this.dustBaseY = new Float32Array(dustCount);
    this.dustBaseZ = new Float32Array(dustCount);
    this.dustPhases = new Float32Array(dustCount);
    for (let i = 0; i < dustCount; i++) {
      const x = (Math.random() - 0.5) * 6.5;
      const y = Math.random() * 3.8 + 0.3;
      const z = (Math.random() - 0.5) * 3.6 - 0.4;
      this.dustBaseX[i] = x;
      this.dustBaseY[i] = y;
      this.dustBaseZ[i] = z;
      this.dustPhases[i] = Math.random() * Math.PI * 2;
      this.dustPositions[i * 3] = x;
      this.dustPositions[i * 3 + 1] = y;
      this.dustPositions[i * 3 + 2] = z;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(this.dustPositions, 3));
    this.dustMat = new THREE.PointsMaterial({
      color: 0xffe9cf,
      size: 0.036,
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.dustPoints = new THREE.Points(dustGeo, this.dustMat);
    this.lightRig.add(this.dustPoints);
  }

  private createFixture(config: {
    id: RedPhysicalFixture['id'];
    audioId: AudioLightId;
    cueKey?: RedCueKey;
    pos: [number, number, number];
    target: [number, number, number];
    color: number;
    intensity: number;
    angle: number;
    penumbra: number;
    isSoftbox: boolean;
    phase: number;
  }) {
    const group = new THREE.Group();
    group.position.set(...config.pos);

    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0x1e242b,
      roughness: 0.35,
      metalness: 0.78,
      envMapIntensity: 0.85,
    });
    const emissiveMat = new THREE.MeshBasicMaterial({ color: config.color });

    if (config.isSoftbox) {
      group.add(new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.46, 0.16), bodyMat));
      const face = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.38), emissiveMat);
      face.position.z = 0.085;
      group.add(face);
    } else {
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.1, 0.32, 16), bodyMat);
      barrel.rotation.x = Math.PI / 2;
      group.add(barrel);
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.132, 16), emissiveMat);
      lens.position.z = 0.165;
      group.add(lens);
    }

    const glowMat = new THREE.SpriteMaterial({
      map: this.glowTexture,
      color: config.color,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const glowSprite = new THREE.Sprite(glowMat);
    glowSprite.scale.set(1.25, 1.25, 1);
    glowSprite.position.z = 0.18;
    group.add(glowSprite);

    const coneMat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(config.color) },
        uOpacity: { value: 0.04 },
        uTime: { value: 0 },
        uPhase: { value: config.phase },
      },
      vertexShader: RED_VOLUMETRIC_VERTEX_SHADER,
      fragmentShader: RED_VOLUMETRIC_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    const coneMesh = new THREE.Mesh(this.sharedConeGeo, coneMat);
    coneMesh.position.z = 0.16;
    const coneLen = 4.2;
    const coneRad = Math.tan(config.angle) * coneLen * 0.72;
    coneMesh.scale.set(coneRad, coneRad, coneLen);
    group.add(coneMesh);

    const targetObj = new THREE.Object3D();
    targetObj.position.set(...config.target);

    const spot = new THREE.SpotLight(
      config.color,
      config.intensity,
      18,
      config.angle,
      config.penumbra,
      1.4
    );
    spot.position.set(0, 0, 0.14);
    spot.target = targetObj;
    group.add(spot);

    group.lookAt(targetObj.position);
    this.lightRig.add(group, targetObj);

    this.fixtures.push({
      id: config.id,
      audioId: config.audioId,
      cueKey: config.cueKey,
      group,
      spot,
      targetObj,
      emissiveMat,
      glowSprite,
      glowMat,
      coneMesh,
      coneMat,
      basePos: new THREE.Vector3(...config.pos),
      baseTarget: new THREE.Vector3(...config.target),
      baseAngle: config.angle,
      basePenumbra: config.penumbra,
      startIntensity: config.intensity,
      targetIntensity: config.intensity,
      startColor: new THREE.Color(config.color),
      targetColor: new THREE.Color(config.color),
      phase: config.phase,
    });
  }

  public setOnPeakDropComplete(cb: (() => void) | null) {
    this.onPeakDropComplete = cb;
  }

  public setPeakDropTriggerId(triggerId: number) {
    if (triggerId <= this.lastPeakDropTriggerId) return;
    this.lastPeakDropTriggerId = triggerId;
    if (this.hasInitialized && this.latestStateSnapshot) {
      this.beginPeakDropDown(this.latestStateSnapshot);
    }
  }

  private getVibeColors(vibe: LightingVibe) {
    if (vibe === 'cool') {
      return {
        ambient: 0xe0f2fe,
        key: 0xf0f9ff,
        warmSpot: 0x93c5fd,
        fill: 0xe0f2fe,
        top: 0xeef6ff,
        rim: 0xbae6fd,
        corner: 0xcfe8ff,
        woodAccent: 0xbfe0ff,
      };
    }
    if (vibe === 'sunset') {
      return {
        ambient: 0xfff1e6,
        key: 0xffd6a5,
        warmSpot: 0xff8c42,
        fill: 0xcbd5e1,
        top: 0xffe4c4,
        rim: 0xffd199,
        corner: 0xffc68f,
        woodAccent: 0xffb36b,
      };
    }
    if (vibe === 'neutral') {
      return {
        ambient: 0xffffff,
        key: 0xffffff,
        warmSpot: 0xffe2be,
        fill: 0xeaf2ff,
        top: 0xffffff,
        rim: 0xf4f6fb,
        corner: 0xfff4e6,
        woodAccent: 0xffe8cc,
      };
    }
    // warm (default authentic red studio mood)
    return {
      ambient: 0xfff5f0,
      key: 0xfffaf0,
      warmSpot: 0xffb86c,
      fill: 0xdbeafe,
      top: 0xffffff,
      rim: 0xfff3d6,
      corner: 0xffe4b5,
      woodAccent: 0xffcfa0,
    };
  }

  private mapBackdropDistance(stateDist: number): number {
    // Map shared 1.5..6.0m UI slider gracefully to Red Studio's 0.7..3.2m room depth
    return THREE.MathUtils.clamp(
      THREE.MathUtils.mapLinear(stateDist, 1.5, 6.0, 0.75, 3.2),
      0.7,
      3.2
    );
  }

  private applyLevelTargets(state: LuxuryStudioState, level: LightLevel) {
    const [amb, hemi] = RED_LEVEL_AMBIENT[level];
    const palette = this.getVibeColors(state.vibe);
    const bgHex = RED_BG_COLORS[state.vibe][level];

    this.targetBgColor.setHex(bgHex);
    this.targetAmbientColor.setHex(palette.ambient);
    this.targetKeyColor.setHex(palette.key);
    this.targetAmbient = state.ambientLightOn ? amb : 0;
    this.targetHemi = state.ambientLightOn ? hemi : 0;
    this.targetKey = state.keyLightOn ? RED_LEVEL_INTENSITIES.key[level] : 0;
    this.targetExposure = RED_LEVEL_EXPOSURE[level];
    this.targetEnvIntensity =
      !state.ambientLightOn || level === 'dark'
        ? 0.03
        : level === 'medium'
          ? 0.14
          : 0.28;
    this.targetFogDensity =
      level === 'dark' ? 0.045 : level === 'medium' ? 0.036 : 0.03;

    // Normalize 0..1200 lm shared slider to Red Studio's 0..12 Barn Door scale
    const normalizedPower = THREE.MathUtils.clamp(state.backdropPowerLumens / 100, 0, 12);
    this.targetBackdropPower = state.backdropLightOn ? Math.max(0.8, normalizedPower * 1.4) : 0;
    if (state.backdropPowerLumens <= 1) this.targetBackdropPower = 0;
    this.targetBackdropColor.set(state.backdropColor);
    this.targetBackdropAngle = THREE.MathUtils.clamp(
      state.backdropBeamAngle,
      THREE.MathUtils.degToRad(18),
      THREE.MathUtils.degToRad(72)
    );
    this.targetBackdropPenumbra = THREE.MathUtils.clamp(state.backdropPenumbra, 0.1, 1);
    this.targetBackdropDist = this.mapBackdropDistance(state.backdropDistance);

    for (const f of this.fixtures) {
      if (f.id === 'warmSpot') {
        f.targetIntensity = state.lanternLightOn ? RED_LEVEL_INTENSITIES.warmSpot[level] : 0;
        f.targetColor.setHex(palette.warmSpot);
      } else if (f.id === 'fill') {
        f.targetIntensity =
          state.fillLightOn && level !== 'dark' ? RED_LEVEL_INTENSITIES.fill[level] : 0;
        f.targetColor.setHex(palette.fill);
      } else if (f.id === 'top') {
        f.targetIntensity = state.topLightOn ? RED_LEVEL_INTENSITIES.top[level] : 0;
        f.targetColor.setHex(palette.top);
      } else if (f.id === 'rimL' || f.id === 'rimR') {
        f.targetIntensity = state.rimLightOn ? RED_LEVEL_INTENSITIES.rim[level] : 0;
        f.targetColor.setHex(palette.rim);
      } else if (f.id === 'corner') {
        f.targetIntensity = state.leftCornerLightOn ? RED_LEVEL_INTENSITIES.corner[level] : 0;
        f.targetColor.setHex(palette.corner);
      } else if (f.id === 'woodAccent') {
        f.targetIntensity = state.columnLightsOn ? RED_LEVEL_INTENSITIES.woodAccent[level] : 0;
        f.targetColor.setHex(palette.woodAccent);
      }
    }
  }

  private captureTransitionStart() {
    this.startBgColor.copy(
      this.scene.background instanceof THREE.Color ? this.scene.background : this.targetBgColor
    );
    this.startAmbientColor.copy(this.ambientLight.color);
    this.startKeyColor.copy(this.keyLight.color);
    this.startBackdropColor.copy(this.backdropSpot.color);
    this.startAmbient = this.ambientLight.intensity;
    this.startHemi = this.hemiLight.intensity;
    this.startKey = this.keyLight.intensity;
    this.startExposure = this.renderer.toneMappingExposure;
    this.startEnvIntensity = this.scene.environmentIntensity;
    this.startFogDensity = this.fog.density;
    this.startBackdropPower = this.targetBackdropPower;
    this.startBackdropAngle = this.backdropSpot.angle;
    this.startBackdropPenumbra = this.backdropSpot.penumbra;
    this.startBackdropDist = this.backdropStand.position.z - RED_STUDIO_WALL_Z;

    for (const f of this.fixtures) {
      f.startIntensity = f.spot.intensity;
      f.startColor.copy(f.spot.color);
    }
  }

  private beginPeakDropDown(state: LuxuryStudioState) {
    this.applyLevelTargets(state, 'bright');
    this.startBgColor.copy(this.targetBgColor);
    this.startAmbientColor.copy(this.targetAmbientColor);
    this.startKeyColor.copy(this.targetKeyColor);
    this.startBackdropColor.copy(this.targetBackdropColor);
    this.startAmbient = this.targetAmbient;
    this.startHemi = this.targetHemi;
    this.startKey = this.targetKey;
    this.startExposure = this.targetExposure;
    this.startEnvIntensity = this.targetEnvIntensity;
    this.startFogDensity = this.targetFogDensity;
    this.startBackdropPower = this.targetBackdropPower;
    this.startBackdropAngle = this.targetBackdropAngle;
    this.startBackdropPenumbra = this.targetBackdropPenumbra;
    this.startBackdropDist = this.targetBackdropDist;
    for (const f of this.fixtures) {
      f.startIntensity = f.targetIntensity;
      f.startColor.copy(f.targetColor);
    }

    this.applyLevelTargets(state, 'dark');
    this.peakDropActive = true;
    this.peakDropStartTime = performance.now();
    this.transitionStartTime = this.peakDropStartTime;
    // Preserve user fadeDurationMs for beat flashes/chase!
    this.transitionDurationMs = THREE.MathUtils.clamp(state.fadeDurationMs, 100, 5000);
    this.transitionActive = true;
    this.level = 'bright';
    this.lastObservedLevel = 'bright';
  }

  public applyState(state: LuxuryStudioState) {
    this.latestStateSnapshot = state;
    this.ambientEnabled = state.ambientLightOn;
    this.keyEnabled = state.keyLightOn;
    this.backdropEnabled = state.backdropLightOn;
    this.shadowsEnabled = state.shadowsEnabled;
    this.showBeams = state.lightBeamsOn;
    this.autoCycleOn = state.autoCycleOn;
    this.renderer.shadowMap.enabled = state.shadowsEnabled;
    this.keyLight.castShadow = state.shadowsEnabled;

    // Sync Red Studio toggleable props immediately
    this.components.petals.visible = state.redPetalsOn;
    this.components.rug.visible = state.redRugOn;
    this.components.dummy.visible = state.redDummyOn;

    const wasInitialized = this.hasInitialized;
    const enteringBrightPeak =
      wasInitialized && state.level === 'bright' && this.lastObservedLevel !== 'bright';

    if (this.peakDropActive && state.level === 'bright') {
      this.transitionDurationMs = THREE.MathUtils.clamp(state.fadeDurationMs, 100, 5000);
      this.applyLevelTargets(state, 'dark');
      this.lastObservedLevel = 'bright';
      return;
    }

    if (this.peakDropActive && state.level !== 'bright') {
      this.peakDropActive = false;
    }

    if (enteringBrightPeak) {
      this.beginPeakDropDown(state);
      return;
    }

    this.captureTransitionStart();
    this.transitionDurationMs = THREE.MathUtils.clamp(state.fadeDurationMs, 100, 5000);
    this.level = state.level;
    this.applyLevelTargets(state, state.level);
    this.transitionStartTime = performance.now();
    this.transitionActive = wasInitialized;
    this.hasInitialized = true;
    this.lastObservedLevel = state.level;

    if (!wasInitialized) {
      this.applyTransitionFrame(1, 0);
      this.backdropSmoothDist = this.targetBackdropDist;
      this.backdropSmoothPenumbra = this.targetBackdropPenumbra;
    }
  }

  public setAudioAnalysis(
    frame: AudioAnalysisFrame | null,
    enabled: boolean,
    sensitivity: number,
    smoothing: number,
    fadeDurationMs: number,
    nowMs: number,
    profile?: AudioSyncProfile
  ) {
    if (profile) {
      this.audioProfile = profile;
    }

    const shouldBeActive = enabled && frame !== null;
    if (shouldBeActive !== this.audioActive) {
      this.advanceAudioBlend(nowMs);
      this.audioBlendStart = this.audioBlend;
      this.audioBlendTarget = shouldBeActive ? 1 : 0;
      this.audioBlendStartTime = nowMs;
      this.audioBlendDurationMs = THREE.MathUtils.clamp(fadeDurationMs, 100, 5000);
      if (shouldBeActive) {
        this.lastAudioBeatCount = frame?.beatCount ?? 0;
        this.lastCueBeatCount = -1;
        this.lastCueSwitchMs = 0;
        this.cueSequenceIndex = 0;
        this.activeCuePresetName = '';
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
      this.audioFrameSnapshot.energy = frame.energy;
      this.audioFrameSnapshot.phase = frame.phase;
      this.audioFrame = this.audioFrameSnapshot;
    }
    this.audioSensitivity = THREE.MathUtils.clamp(sensitivity, 0.5, 2.5);
    this.audioSmoothing = THREE.MathUtils.clamp(smoothing, 0, 100);

    if (shouldBeActive && frame?.beat && frame.beatCount !== this.lastAudioBeatCount) {
      this.lastAudioBeatCount = frame.beatCount;
      this.audioBeatPeak = 0.55 + frame.beatStrength * 0.45;
      this.audioBeatStartTime = nowMs;
      this.audioBeatDurationMs = this.getAudioFadeDuration(frame.bpm, fadeDurationMs);
      this.recentBeatTimesMs[this.recentBeatCursor] = nowMs;
      this.recentBeatCursor = (this.recentBeatCursor + 1) % this.recentBeatTimesMs.length;

      // Rule 4: Corner Accent ±25% smooth Attack + Ease-Out Cubic envelope
      const dir = frame.beatCount % 2 === 0 ? 1 : -1;
      const strength = 0.6 + 0.4 * THREE.MathUtils.clamp(frame.beatStrength, 0, 1);
      this.cornerBeatPeakOffset = dir * 0.25 * strength;
      this.cornerBeatPulseStartMs = nowMs;
      this.cornerBeatPulseDurationMs = THREE.MathUtils.clamp(
        this.audioBeatDurationMs * 1.15,
        240,
        1800
      );
    }
  }

  public getAudioChannelLevels(): Record<AudioLightId, number> {
    return this.audioChannelLevels;
  }

  public getBloomPulse(): number {
    const beamFactor = this.showBeams && this.level !== 'bright' ? 0.45 : 0;
    if (this.audioBlend <= 0.002 || !this.audioFrame) return beamFactor * 0.22;
    const rimPeak = Math.max(
      this.cueSignalLevels.RIM_L * this.cueStates.RIM_L.currentInt,
      this.cueSignalLevels.RIM_R * this.cueStates.RIM_R.currentInt
    );
    const sig = (rimPeak + this.cueSignalLevels.KEY * this.cueStates.KEY.currentInt) * 0.5;
    return THREE.MathUtils.clamp(
      beamFactor * 0.2 + (sig * 0.35 + this.audioBeatPulse * 0.22) * this.audioBlend,
      0,
      1
    );
  }

  private getAudioFadeDuration(bpm: number | null, userFadeMs: number): number {
    const safeUserMs = THREE.MathUtils.clamp(userFadeMs, 100, 5000);
    const bpmFactor =
      bpm !== null && Number.isFinite(bpm) && bpm > 0
        ? THREE.MathUtils.clamp(120 / bpm, 0.72, 1.35)
        : 1;
    return THREE.MathUtils.clamp(safeUserMs * 0.32 * bpmFactor, 100, 2600);
  }

  private advanceAudioBlend(nowMs: number) {
    const raw = THREE.MathUtils.clamp(
      (nowMs - this.audioBlendStartTime) / this.audioBlendDurationMs,
      0,
      1
    );
    const eased = raw * raw * (3 - 2 * raw);
    this.audioBlend = THREE.MathUtils.lerp(this.audioBlendStart, this.audioBlendTarget, eased);
  }

  private updateFrequencyCoordinators(deltaSeconds: number, nowMs: number) {
    if (!this.audioActive || !this.audioFrame) {
      this.ambientBassMul = THREE.MathUtils.damp(this.ambientBassMul, 1, 2.2, deltaSeconds);
      this.midColumnFollow = THREE.MathUtils.damp(this.midColumnFollow, 0, 2.4, deltaSeconds);
      this.midKeyFollow = THREE.MathUtils.damp(this.midKeyFollow, 0, 1.8, deltaSeconds);
      this.backdropBassSlow = THREE.MathUtils.damp(this.backdropBassSlow, 0, 1.2, deltaSeconds);
      this.backdropSmoothPenumbra = THREE.MathUtils.damp(
        this.backdropSmoothPenumbra,
        this.targetBackdropPenumbra,
        1.4,
        deltaSeconds
      );
      this.backdropSmoothDist = THREE.MathUtils.damp(
        this.backdropSmoothDist,
        this.targetBackdropDist,
        1.4,
        deltaSeconds
      );
      this.cornerBeatMul = THREE.MathUtils.damp(this.cornerBeatMul, 1, 3.5, deltaSeconds);
      return;
    }

    const frame = this.audioFrame;
    const sens = this.audioSensitivity;
    let beatsInWindow = 0;
    for (let i = 0; i < this.recentBeatTimesMs.length; i++) {
      const t = this.recentBeatTimesMs[i];
      if (t > 0 && nowMs - t <= 3500) beatsInWindow++;
    }
    const beatsPerSec = beatsInWindow / 3.5;
    const bpmNorm =
      frame.bpm !== null && Number.isFinite(frame.bpm)
        ? THREE.MathUtils.clamp((frame.bpm - 65) / 90, 0, 1)
        : 0.45;
    const energyNorm = THREE.MathUtils.clamp(
      Math.max(frame.energy, frame.rms * sens * 1.9),
      0,
      1
    );
    this.smoothVol = THREE.MathUtils.damp(
      this.smoothVol,
      energyNorm,
      energyNorm > this.smoothVol ? 7.2 : 3.1,
      deltaSeconds
    );
    const densityNorm = THREE.MathUtils.clamp(beatsPerSec / 2.6, 0, 1);
    const targetIntensity = THREE.MathUtils.clamp(
      bpmNorm * 0.4 + energyNorm * 0.4 + densityNorm * 0.2,
      0,
      1
    );
    this.smoothedMusicIntensity = THREE.MathUtils.damp(
      this.smoothedMusicIntensity,
      targetIntensity,
      1.35,
      deltaSeconds
    );
    const speedScale = THREE.MathUtils.lerp(0.55, 1.85, this.smoothedMusicIntensity);

    // 1. Ambient Bass Dip (max -50%)
    const clampedBass = THREE.MathUtils.clamp(frame.bass * sens * 1.65, 0, 1);
    const ambientTarget = 1 - 0.5 * clampedBass;
    this.ambientBassMul = THREE.MathUtils.damp(
      this.ambientBassMul,
      ambientTarget,
      (ambientTarget < this.ambientBassMul ? 1.85 : 0.9) * speedScale,
      deltaSeconds
    );

    // 2. Key & Rear Wood Accent Mid % (staggered 130-280ms)
    const midPct = THREE.MathUtils.clamp(frame.mid * sens * 1.85, 0, 1);
    const colTimeMs = THREE.MathUtils.lerp(360, 130, this.smoothedMusicIntensity);
    const staggerMs = THREE.MathUtils.lerp(280, 130, this.smoothedMusicIntensity);
    const keyTimeMs = colTimeMs + staggerMs;
    this.midColumnFollow = THREE.MathUtils.damp(
      this.midColumnFollow,
      midPct,
      (midPct > this.midColumnFollow ? 1000 : 720) / colTimeMs,
      deltaSeconds
    );
    this.midKeyFollow = THREE.MathUtils.damp(
      this.midKeyFollow,
      midPct,
      (midPct > this.midKeyFollow ? 1000 : 720) / keyTimeMs,
      deltaSeconds
    );

    // 3. Backdrop Barn Doors slow low-pass Bass filter (Penumbra & 1/d² Distance)
    this.backdropBassSlow = THREE.MathUtils.damp(
      this.backdropBassSlow,
      clampedBass,
      (clampedBass > this.backdropBassSlow ? 0.85 : 0.45) *
        THREE.MathUtils.lerp(0.7, 1.25, this.smoothedMusicIntensity),
      deltaSeconds
    );
    const slowScale = THREE.MathUtils.lerp(0.72, 1.22, this.smoothedMusicIntensity);
    this.backdropSmoothPenumbra = THREE.MathUtils.damp(
      this.backdropSmoothPenumbra,
      THREE.MathUtils.clamp(
        this.targetBackdropPenumbra + (this.backdropBassSlow - 0.25) * 0.4,
        0.12,
        1.0
      ),
      0.85 * slowScale,
      deltaSeconds
    );
    this.backdropSmoothDist = THREE.MathUtils.damp(
      this.backdropSmoothDist,
      THREE.MathUtils.clamp(
        this.targetBackdropDist + (this.backdropBassSlow - 0.18) * 0.72,
        0.65,
        3.2
      ),
      0.9 * slowScale,
      deltaSeconds
    );

    // 4. Corner Accent Beat ±25% (strict [0.75, 1.25])
    let targetCorner = 1;
    if (Math.abs(this.cornerBeatPeakOffset) > 0.001) {
      const p = THREE.MathUtils.clamp(
        (nowMs - this.cornerBeatPulseStartMs) / Math.max(120, this.cornerBeatPulseDurationMs),
        0,
        1
      );
      const env =
        p < 0.16
          ? (() => {
              const a = p / 0.16;
              return a * a * (3 - 2 * a);
            })()
          : 1 - cubicEaseOut((p - 0.16) / 0.84);
      targetCorner = THREE.MathUtils.clamp(1 + this.cornerBeatPeakOffset * env, 0.75, 1.25);
      if (p >= 1) this.cornerBeatPeakOffset = 0;
    }
    this.cornerBeatMul = THREE.MathUtils.clamp(
      THREE.MathUtils.damp(this.cornerBeatMul, targetCorner, 11 * speedScale, deltaSeconds),
      0.75,
      1.25
    );

    const targetColorPhase =
      this.audioProfile.preset === 'luxuryBright'
        ? 0
        : this.audioProfile.preset === 'cinematicContrast'
          ? Math.floor(frame.beatCount / 6) % 2 === 0
            ? 0.15
            : 0.85
          : Math.floor(frame.beatCount / 4) % 2 === 0
            ? 0
            : 1;
    this.audioColorPhase = THREE.MathUtils.damp(
      this.audioColorPhase,
      targetColorPhase,
      this.audioProfile.preset === 'stageGroove' ? 3.0 : 1.3,
      deltaSeconds
    );
  }

  private applyCuePreset(preset: RedCuePreset, nowMs: number, fadeDurationMs: number) {
    this.activeCuePresetName = preset.name;
    this.lastCueSwitchMs = nowMs;
    for (const key of RED_CUE_KEYS) {
      const st = this.cueStates[key];
      const nextActive = preset.active.includes(key);
      const nextTarget = nextActive ? 1 : 0;
      if (Math.abs(st.targetInt - nextTarget) > 0.001 || st.isActive !== nextActive) {
        st.fadeFrom = st.currentInt;
        st.targetInt = nextTarget;
        st.isActive = nextActive;
        st.fadeStartTime = nowMs;
        st.fadeDurationMs = fadeDurationMs;
      }
    }
  }

  private updateCueEngine(nowMs: number, deltaSeconds: number) {
    if (!this.audioActive || !this.audioFrame) return;
    const frame = this.audioFrame;
    const presetId = this.audioProfile.preset;
    if (presetId !== this.lastCuePresetId) {
      this.lastCuePresetId = presetId;
      this.lastCueSwitchMs = 0;
      this.lastCueBeatCount = -1;
      this.cueSequenceIndex = 0;
      this.activeCuePresetName = '';
    }

    const isDefault = presetId === 'luxuryBright' || presetId === 'custom';
    const isSmooth = presetId === 'cinematicContrast';
    const isDynamic = presetId === 'stageGroove';

    const tempoScale = THREE.MathUtils.lerp(0.65, 1.42, this.smoothedMusicIntensity);
    const attack = (isSmooth ? 0.045 : isDynamic ? 0.22 : 0.12) * tempoScale;
    const release = (isSmooth ? 0.025 : isDynamic ? 0.08 : 0.05) * tempoScale;
    const userFadeMs = THREE.MathUtils.clamp(this.transitionDurationMs, 100, 5000);
    const adaptiveFadeMs = userFadeMs * THREE.MathUtils.lerp(1.38, 0.62, this.smoothedMusicIntensity);

    if (isDefault) {
      const extraOpen = THREE.MathUtils.clamp((this.smoothVol - 0.42) / 0.35, 0.2, 1);
      for (const key of RED_CUE_KEYS) {
        const st = this.cueStates[key];
        const isBase = key === 'KEY' || key === 'RIM_L' || key === 'RIM_R';
        st.targetInt = isBase ? 1 : extraOpen;
        st.isActive = st.targetInt > 0.02;
        st.fadeDurationMs = 0;
      }
      this.activeCuePresetName = 'red-default-base';
    } else if (isSmooth) {
      const isSlow = frame.bpm !== null && frame.bpm < 88;
      const beatInterval = isSlow ? 4 : 8;
      const beatReady =
        frame.beatCount > 0 &&
        frame.beatCount !== this.lastCueBeatCount &&
        frame.beatCount % beatInterval === 0;
      if (this.activeCuePresetName === '' || (nowMs - this.lastCueSwitchMs >= 1800 && beatReady)) {
        const seq = RED_CUE_PRESETS.smoothSequence;
        this.applyCuePreset(
          seq[this.cueSequenceIndex % seq.length],
          nowMs,
          THREE.MathUtils.clamp(adaptiveFadeMs * 1.15, 250, 5000)
        );
        this.cueSequenceIndex = (this.cueSequenceIndex + 1) % seq.length;
        this.lastCueBeatCount = frame.beatCount;
      }
    } else if (isDynamic) {
      const tier: 'low' | 'chase' | 'drop' =
        frame.phase === 'drop' || this.smoothVol >= 0.72
          ? 'drop'
          : this.smoothVol >= 0.4
            ? 'chase'
            : 'low';
      const tierChanged = tier !== this.lastDynamicTier;
      const firstInit = this.activeCuePresetName === '';
      const newBeat = frame.beatCount > 0 && frame.beatCount !== this.lastCueBeatCount;
      const elapsed = nowMs - this.lastCueSwitchMs;

      if (tier === 'drop') {
        const dropCooldownMs =
          frame.bpm !== null && frame.bpm > 0
            ? THREE.MathUtils.clamp((60000 / frame.bpm) * 4, 1500, 2500)
            : 2000;
        const beatTurn =
          frame.beatCount > 0 &&
          frame.beatCount !== this.lastDropDimBeatCount &&
          frame.beatCount % 4 === 0;
        if (
          firstInit ||
          tierChanged ||
          (nowMs - this.lastDropDimSwitchMs >= dropCooldownMs &&
            (beatTurn || frame.beatCount === this.lastDropDimBeatCount))
        ) {
          const dimmedPair = DROP_DIM_ROTATION[this.dropDimRotationIndex % DROP_DIM_ROTATION.length];
          const rotIdx = this.dropDimRotationIndex;
          this.dropDimRotationIndex = (this.dropDimRotationIndex + 1) % DROP_DIM_ROTATION.length;
          const dropFadeMs = Math.max(650, THREE.MathUtils.clamp(dropCooldownMs * 0.58, 750, 1450));
          this.activeCuePresetName = RED_CUE_PRESETS.fullStage.name;
          this.lastCueSwitchMs = nowMs;
          this.lastDropDimSwitchMs = nowMs;
          this.lastDropDimBeatCount = frame.beatCount;
          this.lastDynamicTier = 'drop';
          this.lastCueBeatCount = frame.beatCount;
          for (let i = 0; i < RED_CUE_KEYS.length; i++) {
            const key = RED_CUE_KEYS[i];
            const st = this.cueStates[key];
            const isDimmed = dimmedPair.includes(key);
            const dimLevel = isDimmed ? 0.15 + ((rotIdx + i) % 5) * 0.05 : 1;
            if (Math.abs(st.targetInt - dimLevel) > 0.005 || st.isActive !== !isDimmed) {
              st.fadeFrom = st.currentInt;
              st.targetInt = dimLevel;
              st.isActive = !isDimmed;
              st.fadeStartTime = nowMs;
              st.fadeDurationMs =
                tierChanged && !isDimmed
                  ? THREE.MathUtils.clamp(adaptiveFadeMs * 0.32, 100, 2800)
                  : dropFadeMs;
            }
          }
        }
      } else if (tier === 'chase') {
        if (firstInit || tierChanged || (newBeat && elapsed >= 360)) {
          const seq = RED_CUE_PRESETS.chase;
          this.applyCuePreset(
            seq[this.cueSequenceIndex % seq.length],
            nowMs,
            THREE.MathUtils.clamp(adaptiveFadeMs * 0.38, 100, 3200)
          );
          this.cueSequenceIndex = (this.cueSequenceIndex + 1) % seq.length;
          this.lastDynamicTier = 'chase';
          this.lastCueBeatCount = frame.beatCount;
        }
      } else if (firstInit || tierChanged || (newBeat && frame.beatCount % 4 === 0 && elapsed >= 900)) {
        const seq = RED_CUE_PRESETS.dynamicLow;
        this.applyCuePreset(
          seq[this.cueSequenceIndex % seq.length],
          nowMs,
          THREE.MathUtils.clamp(adaptiveFadeMs * 0.45, 120, 3600)
        );
        this.cueSequenceIndex = (this.cueSequenceIndex + 1) % seq.length;
        this.lastDynamicTier = 'low';
        this.lastCueBeatCount = frame.beatCount;
      }
    }

    const frameScale = Math.max(0.1, deltaSeconds * 60);
    const sens = this.audioSensitivity;
    for (const key of RED_CUE_KEYS) {
      const st = this.cueStates[key];
      st.attack = attack;
      st.release = release;
      const raw =
        key === 'KEY'
          ? frame.bass * sens * 1.65
          : key === 'FILL' || key === 'BACKDROP'
            ? frame.mid * sens * 1.85
            : key === 'TOP'
              ? (frame.mid * 0.65 + frame.bass * 0.35) * sens * 1.75
              : frame.treble * sens * 2.1;
      const clamped = THREE.MathUtils.clamp(raw, 0, 1);
      const shaped = isSmooth ? Math.sin(clamped * (Math.PI / 2)) : clamped;
      const sigStep = 1 - (1 - (shaped > this.cueSignalLevels[key] ? attack : release)) ** frameScale;
      this.cueSignalLevels[key] = THREE.MathUtils.clamp(
        this.cueSignalLevels[key] + (shaped - this.cueSignalLevels[key]) * sigStep,
        0,
        1
      );

      if (st.fadeDurationMs > 0) {
        const t = THREE.MathUtils.clamp((nowMs - st.fadeStartTime) / st.fadeDurationMs, 0, 1);
        st.currentInt = THREE.MathUtils.lerp(st.fadeFrom, st.targetInt, cubicEaseInOut(t));
        if (t >= 1) st.fadeDurationMs = 0;
      } else {
        const dimStep = 1 - (1 - (st.targetInt > st.currentInt ? attack : release)) ** frameScale;
        st.currentInt = THREE.MathUtils.clamp(
          st.currentInt + (st.targetInt - st.currentInt) * dimStep,
          0,
          1
        );
      }
    }

    // Mirror active levels into UI meters
    this.audioChannelLevels.ambient = THREE.MathUtils.clamp(1 - (this.ambientBassMul - 0.5) * 2, 0, 1);
    this.audioChannelLevels.key = THREE.MathUtils.clamp(
      this.midKeyFollow * this.cueStates.KEY.currentInt,
      0,
      1
    );
    this.audioChannelLevels.columns = THREE.MathUtils.clamp(this.midColumnFollow, 0, 1);
    this.audioChannelLevels.corner = THREE.MathUtils.clamp((this.cornerBeatMul - 0.75) / 0.5, 0, 1);
    this.audioChannelLevels.fill = THREE.MathUtils.clamp(
      this.cueSignalLevels.FILL * this.cueStates.FILL.currentInt,
      0,
      1
    );
    this.audioChannelLevels.top = THREE.MathUtils.clamp(
      this.cueSignalLevels.TOP * this.cueStates.TOP.currentInt,
      0,
      1
    );
    this.audioChannelLevels.rim = THREE.MathUtils.clamp(
      Math.max(
        this.cueSignalLevels.RIM_L * this.cueStates.RIM_L.currentInt,
        this.cueSignalLevels.RIM_R * this.cueStates.RIM_R.currentInt
      ),
      0,
      1
    );
    this.audioChannelLevels.backdrop = THREE.MathUtils.clamp(
      this.cueSignalLevels.BACKDROP * this.cueStates.BACKDROP.currentInt,
      0,
      1
    );
    this.audioChannelLevels.lantern = THREE.MathUtils.clamp(this.smoothVol, 0, 1);
  }

  private applyTransitionFrame(progress: number, elapsedSeconds: number) {
    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.copy(this.startBgColor).lerp(this.targetBgColor, progress);
      this.fog.color.copy(this.scene.background);
    }
    this.ambientLight.color.copy(this.startAmbientColor).lerp(this.targetAmbientColor, progress);
    this.keyLight.color.copy(this.startKeyColor).lerp(this.targetKeyColor, progress);

    this.ambientLight.intensity = THREE.MathUtils.lerp(
      this.startAmbient,
      this.targetAmbient,
      progress
    );
    this.hemiLight.intensity = THREE.MathUtils.lerp(this.startHemi, this.targetHemi, progress);
    this.keyLight.intensity = THREE.MathUtils.lerp(this.startKey, this.targetKey, progress);
    this.renderer.toneMappingExposure = THREE.MathUtils.lerp(
      this.startExposure,
      this.targetExposure,
      progress
    );
    this.scene.environmentIntensity = THREE.MathUtils.lerp(
      this.startEnvIntensity,
      this.targetEnvIntensity,
      progress
    );
    this.fog.density = THREE.MathUtils.lerp(
      this.startFogDensity,
      this.targetFogDensity,
      progress
    );
    this.ambientLight.visible = this.ambientLight.intensity > 0.002;
    this.hemiLight.visible = this.hemiLight.intensity > 0.002;
    this.keyLight.visible = this.keyLight.intensity > 0.002;

    const bdDist = THREE.MathUtils.lerp(this.startBackdropDist, this.targetBackdropDist, progress);
    const bdAngle = THREE.MathUtils.lerp(
      this.startBackdropAngle,
      this.targetBackdropAngle,
      progress
    );
    const bdPen = THREE.MathUtils.lerp(
      this.startBackdropPenumbra,
      this.targetBackdropPenumbra,
      progress
    );
    const bdPower = THREE.MathUtils.lerp(
      this.startBackdropPower,
      this.targetBackdropPower,
      progress
    );
    this.backdropSpot.color.copy(this.startBackdropColor).lerp(this.targetBackdropColor, progress);
    this.backdropSpot.angle = bdAngle;
    this.backdropSpot.penumbra = bdPen;
    this.backdropStand.position.z = RED_STUDIO_WALL_Z + bdDist;
    const dFactor = Math.min(2.8, 3.2 / Math.max(0.45, bdDist * bdDist));
    this.backdropSpot.intensity = this.backdropEnabled ? bdPower * dFactor * 2.5 : 0;
    this.backdropSpot.visible = this.backdropSpot.intensity > 0.002;

    for (const f of this.fixtures) {
      f.spot.intensity = THREE.MathUtils.lerp(f.startIntensity, f.targetIntensity, progress);
      f.spot.color.copy(f.startColor).lerp(f.targetColor, progress);
      f.spot.angle = f.baseAngle;
      f.spot.penumbra = f.basePenumbra;
      f.spot.visible = f.spot.intensity > 0.002;

      const sway = this.autoCycleOn ? 0.09 : 0.035;
      f.group.position.set(
        f.basePos.x,
        f.basePos.y + Math.sin(elapsedSeconds * 0.72 + f.phase) * 0.03,
        f.basePos.z
      );
      f.targetObj.position.set(
        f.baseTarget.x + Math.sin(elapsedSeconds * 0.5 + f.phase) * sway,
        f.baseTarget.y + Math.cos(elapsedSeconds * 0.42 + f.phase) * (sway * 0.5),
        f.baseTarget.z
      );
    }

    // Update drifting dust motes (zero allocation)
    const count = this.dustPhases.length;
    for (let i = 0; i < count; i++) {
      const p = this.dustPhases[i];
      this.dustPositions[i * 3] = this.dustBaseX[i] + Math.cos(elapsedSeconds * 0.3 + p) * 0.08;
      this.dustPositions[i * 3 + 1] = this.dustBaseY[i] + Math.sin(elapsedSeconds * 0.48 + p) * 0.1;
      this.dustPositions[i * 3 + 2] = this.dustBaseZ[i];
    }
    (this.dustPoints.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    this.dustMat.opacity = this.level === 'dark' ? 0.48 : this.level === 'medium' ? 0.28 : 0.18;
    this.dustPoints.visible = this.showBeams || this.level === 'dark' || this.audioBlend > 0.05;
  }

  private applyAudioOverlayAndVfx(elapsedSeconds: number) {
    const blend = this.audioBlend;
    const frame = this.audioFrame;
    const isDynamicMode = this.audioProfile.preset === 'stageGroove' && blend > 0.002;
    const beatPulse = this.audioBeatPulse;
    const ambDepthLift =
      blend > 0.002 ? THREE.MathUtils.clamp((1 - this.ambientBassMul) * 2, 0, 1) : 0;

    // 1. Ambient & Hemisphere Bass Dip (max -50%) + Fog/Halation Depth
    if (blend > 0.002 && frame && this.ambientEnabled) {
      const ambMul = THREE.MathUtils.lerp(1, this.ambientBassMul, blend);
      this.ambientLight.intensity *= ambMul;
      this.hemiLight.intensity *= ambMul;
      if (this.level === 'dark') {
        this.ambientLight.intensity = Math.min(this.ambientLight.intensity, 0.036);
        this.hemiLight.intensity = Math.min(this.hemiLight.intensity, 0.055);
      }
      this.fog.density += ambDepthLift * 0.006 * blend;
      this.renderer.toneMappingExposure = Math.min(
        this.level === 'dark' ? 0.78 : 1.12,
        this.renderer.toneMappingExposure + (frame.rms * 0.05 + beatPulse * 0.03) * blend
      );
    }

    // 2. Key Light Mid % (trailing Rear Wood Accent by ~130-280ms)
    if (blend > 0.002 && frame && this.keyEnabled) {
      const keyGate = THREE.MathUtils.lerp(1, this.cueStates.KEY.currentInt, blend);
      const keyMidMul = THREE.MathUtils.lerp(0.68, 1.32, this.midKeyFollow);
      const keyBeat = isDynamicMode ? beatPulse * 0.28 : 0;
      this.keyLight.intensity *= THREE.MathUtils.lerp(1, keyMidMul + keyBeat, blend) * keyGate;
      this.keyLight.visible = this.keyLight.intensity > 0.002;
    }

    // 3. Physical Fixtures + Rules 2 & 4 + Dynamic Drift/Blur Trails
    for (const f of this.fixtures) {
      const cueGate = f.cueKey
        ? THREE.MathUtils.lerp(1, this.cueStates[f.cueKey].currentInt, blend)
        : 1;
      const sig = f.cueKey ? this.cueSignalLevels[f.cueKey] : this.smoothVol;
      let trailBlur = 0;

      if (blend > 0.002 && frame) {
        if (f.id === 'corner') {
          // Rule 4: strictly ±25% around current intensity [0.75, 1.25]
          const mul = THREE.MathUtils.clamp(THREE.MathUtils.lerp(1, this.cornerBeatMul, blend), 0.75, 1.25);
          f.spot.intensity *= mul;
        } else if (f.id === 'woodAccent') {
          // Rule 2 (leading layer): synchronized to Mid %, ahead of Key by ~130-280ms
          const woodMul = THREE.MathUtils.lerp(0.62, 1.38, this.midColumnFollow);
          f.spot.intensity *= THREE.MathUtils.lerp(1, woodMul, blend);
        } else if (f.id === 'warmSpot') {
          f.spot.intensity *= THREE.MathUtils.lerp(1, 0.86 + this.smoothVol * 0.34, blend);
        } else {
          let beatGain = 0;
          if (isDynamicMode && beatPulse > 0.002) {
            if (f.cueKey === 'RIM_L' || f.cueKey === 'RIM_R') {
              const isDropPunch = frame.phase === 'drop' || this.smoothVol >= 0.72;
              const stereo = isDropPunch
                ? 1
                : (f.cueKey === 'RIM_L') === (frame.beatCount % 2 === 0)
                  ? 1
                  : 0.25;
              beatGain = 0.48 * stereo;
            } else {
              beatGain = 0.24;
            }
          }
          const mod = THREE.MathUtils.lerp(0.82, 1.24, sig) + beatPulse * beatGain;
          f.spot.intensity *= THREE.MathUtils.lerp(1, mod, blend) * cueGate;
        }

        // Subtle warm/cool wash strictly on Rim fixtures in Êm dịu & Linh hoạt
        if (
          this.audioProfile.preset !== 'luxuryBright' &&
          (f.id === 'rimL' || f.id === 'rimR')
        ) {
          const rimMix =
            f.id === 'rimL' ? 1 - this.audioColorPhase * 0.45 : this.audioColorPhase * 0.55 + 0.25;
          this.audioTempColor
            .copy(rimMix > 0.5 ? this.audioCoolColor : this.audioWarmColor);
          f.spot.color.lerp(this.audioTempColor, 0.35 * blend);
        }

        // Gentle secondary angle drift + soft light-trail blur in Linh hoạt
        if (isDynamicMode) {
          const speed = f.id === 'corner' ? 0.26 : f.id === 'woodAccent' ? 0.18 : 0.2;
          const amp = f.id === 'corner' ? 0.28 : 0.22;
          f.targetObj.position.x += Math.sin(elapsedSeconds * speed + f.phase) * amp * blend * cueGate;
          f.targetObj.position.y +=
            Math.cos(elapsedSeconds * speed * 0.75 + f.phase) * amp * 0.45 * blend * cueGate;
          trailBlur = Math.abs(Math.cos(elapsedSeconds * speed + f.phase)) * blend * cueGate;
          f.spot.penumbra = THREE.MathUtils.clamp(f.basePenumbra + trailBlur * 0.16, 0.12, 1);
        }
      }

      f.group.lookAt(f.targetObj.position);
      const isLit = f.spot.intensity > 0.004;
      f.spot.visible = isLit;
      f.emissiveMat.color.copy(f.spot.color);

      const normInt = THREE.MathUtils.clamp(f.spot.intensity / 3.2, 0, 1);
      f.glowMat.color.copy(f.spot.color);
      f.glowMat.opacity = isLit
        ? Math.min(0.68, (0.1 + normInt * 0.45) * cueGate * (1 + ambDepthLift * 0.18))
        : 0;
      const gScale = 0.85 + normInt * 0.65 + trailBlur * 0.24 + ambDepthLift * 0.14;
      f.glowSprite.scale.set(gScale, gScale, 1);

      const beamBase =
        this.showBeams || (isDynamicMode && isLit)
          ? this.level === 'dark'
            ? 0.065
            : this.level === 'medium'
              ? 0.042
              : 0.024
          : 0.0;
      const coneOpacity = isLit ? beamBase * (0.35 + normInt * 0.9) * cueGate : 0;
      f.coneMesh.visible = coneOpacity > 0.002;
      f.coneMat.uniforms.uColor.value.copy(f.spot.color);
      f.coneMat.uniforms.uOpacity.value = Math.min(0.11, coneOpacity);
      f.coneMat.uniforms.uTime.value = elapsedSeconds;
      const coneLen = Math.min(4.8, f.group.position.distanceTo(f.targetObj.position) * 1.1);
      const coneRad = Math.tan(f.spot.angle) * coneLen * (0.68 + trailBlur * 0.22);
      f.coneMesh.scale.set(coneRad, coneRad, coneLen);
    }

    // 4. Backdrop Barn Doors (Rule 3: slow low-pass Bass Penumbra & 1/d² Distance)
    const bdCueGate = THREE.MathUtils.lerp(1, this.cueStates.BACKDROP.currentInt, blend);
    if (blend > 0.002 && frame && this.backdropEnabled) {
      const dist = THREE.MathUtils.lerp(this.targetBackdropDist, this.backdropSmoothDist, blend);
      this.backdropStand.position.z = RED_STUDIO_WALL_Z + dist;
      this.backdropSpot.penumbra = THREE.MathUtils.clamp(
        THREE.MathUtils.lerp(this.targetBackdropPenumbra, this.backdropSmoothPenumbra, blend),
        0.12,
        1
      );
      const dFactor = Math.min(2.8, 3.2 / Math.max(0.45, dist * dist));
      const baseP = this.targetBackdropPower * dFactor * 2.5;
      const bdBeat = isDynamicMode ? beatPulse * 0.26 : 0;
      this.backdropSpot.intensity =
        baseP * THREE.MathUtils.lerp(1, 0.85 + this.smoothVol * 0.35 + bdBeat, blend) * bdCueGate;

      if (this.audioProfile.preset !== 'luxuryBright') {
        this.audioTempColor
          .copy(this.audioWarmColor)
          .lerp(this.audioCoolColor, this.audioColorPhase);
        this.backdropSpot.color.lerp(this.audioTempColor, 0.38 * blend);
      }
    }

    const bdAlive = this.backdropEnabled && this.backdropSpot.intensity > 0.004;
    this.backdropSpot.visible = bdAlive;
    this.backdropHead.lookAt(this.backdropTarget.position);

    const doorOpen = THREE.MathUtils.mapLinear(
      this.backdropSpot.angle,
      THREE.MathUtils.degToRad(18),
      THREE.MathUtils.degToRad(72),
      0.1,
      0.52
    );
    this.backdropDoors[0].rotation.x = -doorOpen;
    this.backdropDoors[1].rotation.x = doorOpen;
    this.backdropDoors[2].rotation.y = doorOpen;
    this.backdropDoors[3].rotation.y = -doorOpen;

    this.backdropLensMat.color.copy(this.backdropSpot.color);
    this.backdropGlowMat.color.copy(this.backdropSpot.color);
    this.backdropGlowMat.opacity = bdAlive ? 0.58 * bdCueGate : 0;

    const bdDistVec = this.scratchVec
      .copy(this.backdropTarget.position)
      .sub(this.backdropStand.position);
    const bdLen = Math.max(0.6, bdDistVec.length());
    const bdRad = Math.tan(this.backdropSpot.angle) * bdLen * 0.72;
    this.backdropConeMesh.visible = bdAlive && (this.showBeams || this.level === 'dark' || isDynamicMode);
    this.backdropConeMesh.scale.set(bdRad, bdRad, bdLen);
    this.backdropConeMat.uniforms.uColor.value.copy(this.backdropSpot.color);
    this.backdropConeMat.uniforms.uOpacity.value = bdAlive
      ? (this.showBeams ? 0.068 : 0.036) * bdCueGate
      : 0;
    this.backdropConeMat.uniforms.uTime.value = elapsedSeconds;

    const haloScale = Math.max(1.2, Math.tan(this.backdropSpot.angle) * bdLen * 1.45);
    this.backdropHaloSprite.scale.set(haloScale * (1 + ambDepthLift * 0.14), haloScale * 0.85, 1);
    this.backdropHaloMat.color.copy(this.backdropSpot.color);
    this.backdropHaloMat.opacity = bdAlive ? Math.min(0.28, 0.18 * bdCueGate * (1 + ambDepthLift * 0.2)) : 0;
    this.backdropHaloSprite.visible = this.backdropHaloMat.opacity > 0.002;

    if (this.audioActive && frame) {
      this.dustMat.opacity = Math.min(0.55, this.dustMat.opacity * (0.75 + this.smoothVol * 0.85));
    }
  }

  public update(deltaSeconds: number, elapsedSeconds: number): boolean {
    const nowMs = performance.now();
    this.advanceAudioBlend(nowMs);
    if (this.audioBeatPeak > 0.002) {
      const p = THREE.MathUtils.clamp((nowMs - this.audioBeatStartTime) / this.audioBeatDurationMs, 0, 1);
      this.audioBeatPulse = this.audioBeatPeak * (1 - p) * (1 - p);
      if (p >= 1) this.audioBeatPeak = 0;
    } else {
      this.audioBeatPulse = 0;
    }

    const rawProgress = this.peakDropActive
      ? THREE.MathUtils.clamp((nowMs - this.peakDropStartTime) / this.peakDropDurationMs, 0, 1)
      : this.transitionActive
        ? THREE.MathUtils.clamp((nowMs - this.transitionStartTime) / this.transitionDurationMs, 0, 1)
        : 1;
    const easedProgress = this.peakDropActive
      ? cubicEaseOut(rawProgress)
      : rawProgress * rawProgress * (3 - 2 * rawProgress);

    this.applyTransitionFrame(easedProgress, elapsedSeconds);
    this.updateFrequencyCoordinators(deltaSeconds, nowMs);
    this.updateCueEngine(nowMs, deltaSeconds);
    this.applyAudioOverlayAndVfx(elapsedSeconds);

    if (!this.audioActive && this.audioBlend <= 0.002) {
      this.audioFrame = null;
      this.smoothVol = 0;
      for (const id of AUDIO_LIGHT_IDS) this.audioChannelLevels[id] = 0;
      for (const key of RED_CUE_KEYS) {
        const st = this.cueStates[key];
        st.targetInt = 1;
        st.currentInt = 1;
        st.isActive = true;
        st.fadeDurationMs = 0;
      }
    }

    if (this.peakDropActive && rawProgress >= 1) {
      this.peakDropActive = false;
      this.transitionActive = false;
      this.level = 'dark';
      this.lastObservedLevel = 'dark';
      this.onPeakDropComplete?.();
    } else if (rawProgress >= 1) {
      this.transitionActive = false;
    }

    return (
      this.peakDropActive ||
      this.transitionActive ||
      this.autoCycleOn ||
      this.showBeams ||
      this.level === 'dark' ||
      this.audioBlend > 0.002 ||
      Math.abs(this.audioBlendTarget - this.audioBlend) > 0.002 ||
      this.audioBeatPulse > 0.002
    );
  }

  public dispose() {
    this.stage.remove(this.lightRig);
    this.sharedConeGeo.dispose();
    this.glowTexture.dispose();

    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    this.lightRig.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (mesh.geometry) geometries.add(mesh.geometry);
      if (mesh.material) {
        const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        list.forEach((m) => materials.add(m));
      }
    });
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
  }
}
