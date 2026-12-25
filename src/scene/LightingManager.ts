import * as THREE from 'three';
import {
  AudioAnalysisFrame,
  AudioBandSource,
  AudioLightId,
  AudioPhase,
  AudioSyncProfile,
  LuxuryStudioState,
  LightingVibe,
  LightLevel,
} from '../types';
import { AUDIO_LIGHT_IDS, createDefaultAudioProfile } from '../audio/audioPresets';
import {
  createAnamorphicFlareTexture,
  createDiffusedPanelTexture,
  createSoftBeamTexture,
  createSoftGlowTexture,
} from './proceduralTextures';

type FixtureGroup = 'key' | 'corner' | 'fill' | 'columns' | 'top' | 'rim' | 'backdrop';
type CueFixtureKey = 'KEY' | 'FILL' | 'TOP' | 'RIM_L' | 'RIM_R' | 'BACKDROP';
type VectorTuple = [number, number, number];

interface CuePreset {
  name: string;
  active: readonly CueFixtureKey[];
}

interface CueFixtureState {
  currentInt: number;
  targetInt: number;
  attack: number;
  release: number;
  isActive: boolean;
  fadeFrom: number;
  fadeStartTime: number;
  fadeDurationMs: number;
}

const CUE_FIXTURE_KEYS: readonly CueFixtureKey[] = [
  'KEY',
  'FILL',
  'TOP',
  'RIM_L',
  'RIM_R',
  'BACKDROP',
];

const FIXTURE_ID_TO_CUE_KEY: Partial<Record<string, CueFixtureKey>> = {
  'cross-key': 'KEY',
  'cross-fill': 'FILL',
  'top-soft': 'TOP',
  'back-rim-left': 'RIM_L',
  'back-rim-right': 'RIM_R',
  'backdrop-wash': 'BACKDROP',
};

const CUE_PRESETS = {
  solo: [
    { name: 'solo-key', active: ['KEY'] },
    { name: 'solo-top', active: ['TOP'] },
    { name: 'solo-rim-l', active: ['RIM_L'] },
  ] as readonly CuePreset[],
  pairTrio: [
    { name: 'cue-a-key-rim-r', active: ['KEY', 'RIM_R'] },
    { name: 'cue-b-dual-rim', active: ['RIM_L', 'RIM_R'] },
    { name: 'cue-c-key-backdrop', active: ['KEY', 'BACKDROP'] },
    { name: 'cue-d-top-rim-l-backdrop', active: ['TOP', 'RIM_L', 'BACKDROP'] },
  ] as readonly CuePreset[],
  smoothSequence: [
    { name: 'smooth-dual-rim', active: ['RIM_L', 'RIM_R'] },
    { name: 'smooth-key-backdrop', active: ['KEY', 'BACKDROP'] },
    { name: 'smooth-top-rim-l-backdrop', active: ['TOP', 'RIM_L', 'BACKDROP'] },
    { name: 'smooth-solo-key', active: ['KEY'] },
    { name: 'smooth-solo-rim-l', active: ['RIM_L'] },
    { name: 'smooth-key-rim-r', active: ['KEY', 'RIM_R'] },
  ] as readonly CuePreset[],
  dynamicLow: [
    { name: 'low-dual-rim', active: ['RIM_L', 'RIM_R'] },
    { name: 'low-key-rim-r', active: ['KEY', 'RIM_R'] },
    { name: 'low-rim-l-key', active: ['RIM_L', 'KEY'] },
    { name: 'low-solo-rim-l', active: ['RIM_L'] },
  ] as readonly CuePreset[],
  chase: [
    { name: 'chase-key-rim-r', active: ['KEY', 'RIM_R'] },
    { name: 'chase-top-backdrop', active: ['TOP', 'BACKDROP'] },
    { name: 'chase-fill-rim-l', active: ['FILL', 'RIM_L'] },
    { name: 'chase-rims-backdrop', active: ['RIM_L', 'RIM_R', 'BACKDROP'] },
  ] as readonly CuePreset[],
  fullStage: {
    name: 'full-stage',
    active: ['KEY', 'FILL', 'TOP', 'RIM_L', 'RIM_R', 'BACKDROP'],
  } as CuePreset,
};

const DROP_DIM_ROTATION: readonly (readonly CueFixtureKey[])[] = [
  ['FILL', 'TOP'],
  ['RIM_L', 'BACKDROP'],
  ['FILL'],
  ['KEY', 'RIM_R'],
  ['TOP', 'RIM_L'],
  ['BACKDROP'],
  ['RIM_R', 'FILL'],
  ['TOP'],
];

function cubicEaseInOut(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
}

function cubicEaseOut(t: number): number {
  return 1 - (1 - t) ** 3;
}

function createInitialCueState(): CueFixtureState {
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
  scatteringMesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  scatteringMaterial: THREE.ShaderMaterial;
  phase: number;
}

interface BackdropFixtureModel {
  root: THREE.Group;
  head: THREE.Group;
  doors: THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial>[];
  lensMaterial: THREE.MeshStandardMaterial;
  glowMaterial: THREE.SpriteMaterial;
}

const VOLUMETRIC_SCATTER_VERTEX_SHADER = /* glsl */ `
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

const VOLUMETRIC_SCATTER_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uTime;
  uniform float uScattering;
  uniform float uPhase;

  varying vec2 vUv;
  varying vec3 vViewNormal;
  varying vec3 vViewDir;

  void main() {
    float axial = 1.0 - vUv.y;
    float edgeSoftness = pow(abs(dot(normalize(vViewNormal), normalize(vViewDir))), 1.7);
    float nearFade = smoothstep(0.0, 0.08, axial);
    float farFade = pow(clamp(1.0 - axial, 0.0, 1.0), 1.45) * smoothstep(1.0, 0.72, axial);
    float dustWave = 0.88 + 0.12 * sin(axial * 14.0 - uTime * 1.4 + uPhase * 3.0) * cos(vUv.x * 18.84955 + uTime * 0.65);
    float scatterBoost = mix(1.0, dustWave * (0.94 + uScattering * 0.28), 0.75);
    float alpha = clamp(edgeSoftness * nearFade * farFade * scatterBoost * uOpacity, 0.0, 0.11);
    if (alpha <= 0.001) discard;
    gl_FragColor = vec4(uColor, alpha);
  }
`;

const FIXTURE_SPECS: FixtureSpec[] = [
  {
    id: 'cross-key',
    group: 'key',
    position: [-4.6, 5.45, 3.5],
    target: [-1.7, 2.5, -2.8],
    angle: 0.43,
    penumbra: 0.72,
    distance: 15,
    intensities: { dark: 230, medium: 145, bright: 155 },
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
    intensities: { dark: 115, medium: 96, bright: 64 },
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
    intensities: { dark: 0, medium: 24, bright: 46 },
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
    intensities: { dark: 100, medium: 98, bright: 118 },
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
    intensities: { dark: 18, medium: 22, bright: 28 },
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
    intensities: { dark: 160, medium: 86, bright: 38 },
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
    intensities: { dark: 160, medium: 86, bright: 38 },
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
  medium: 0.85,
  bright: 0.96,
};

const LEVEL_AMBIENT: Record<LightLevel, [number, number]> = {
  dark: [0.025, 0.025],
  medium: [0.09, 0.11],
  bright: [0.19, 0.22],
};

const LEVEL_BACKGROUND: Record<LightingVibe, Record<LightLevel, number>> = {
  neutral: { dark: 0x0b111a, medium: 0x464e58, bright: 0xf8f9fb },
  warm: { dark: 0x1b100d, medium: 0x52453d, bright: 0xfaf3ea },
  cool: { dark: 0x091624, medium: 0x3b4c5e, bright: 0xf0f6fb },
  sunset: { dark: 0x20110a, medium: 0x543f32, bright: 0xf8ede2 },
};

interface AmbientBreathTuning {
  /** Seconds for a ~63% rise toward a brighter target (90% ≈ 2.3 × tau). */
  attackTau: number;
  /** Seconds for a ~63% fall toward a darker target (90% ≈ 2.3 × tau). */
  releaseTau: number;
  /** Deepest relative dip from smoothed bass (0.30 = floor 70%). */
  maxBassDrop: number;
  /** Gentle brightening from smoothed melodic energy / chorus. */
  melodyLift: number;
  /** Slow sine breathing amplitude for Ambient/Hemisphere intensity. */
  breathWaveAmp: number;
  /** Slow sine breathing amplitude for FogExp2 density (0.03–0.05). */
  fogBreathAmp: number;
  /** Gentle relative breathing amplitude for toneMappingExposure. */
  exposureBreath: number;
  /** Maximum colour sway for scene.background / fog.color. */
  colorSway: number;
  minMultiplier: number;
  maxMultiplier: number;
  /** Base angular speed of the breathing wave when tempo is unavailable. */
  breathRate: number;
}

// Ambient environment breathing for the two beat modes. The spot fixtures
// (Key, Rim, Backdrop, …) are deliberately untouched by this tuning.
const AMBIENT_BREATH_TUNING: Record<'soft' | 'flex', AmbientBreathTuning> = {
  // Êm dịu: 800–1200ms attack, 1500–2400ms release, ±10–15%, bass floor ≈ 70%.
  soft: {
    attackTau: 0.45,
    releaseTau: 0.85,
    maxBassDrop: 0.3,
    melodyLift: 0.1,
    breathWaveAmp: 0.05,
    fogBreathAmp: 0.04,
    exposureBreath: 0.014,
    colorSway: 0.14,
    minMultiplier: 0.7,
    maxMultiplier: 1.14,
    breathRate: 0.62,
  },
  // Linh hoạt: 400–650ms attack, 900–1400ms release, bass dip up to ~34%.
  flex: {
    attackTau: 0.24,
    releaseTau: 0.52,
    maxBassDrop: 0.34,
    melodyLift: 0.1,
    breathWaveAmp: 0.05,
    fogBreathAmp: 0.05,
    exposureBreath: 0.02,
    colorSway: 0.18,
    minMultiplier: 0.66,
    maxMultiplier: 1.14,
    breathRate: 1.05,
  },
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
  private readonly audioGroupResponses = new Float32Array(9).fill(1);
  private readonly cueStates: Record<CueFixtureKey, CueFixtureState> = {
    KEY: createInitialCueState(),
    FILL: createInitialCueState(),
    TOP: createInitialCueState(),
    RIM_L: createInitialCueState(),
    RIM_R: createInitialCueState(),
    BACKDROP: createInitialCueState(),
  };
  private readonly cueSignalLevels: Record<CueFixtureKey, number> = {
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
  private readonly audioWarmColor = new THREE.Color(0xffd7a1);
  private readonly audioCoolColor = new THREE.Color(0x9ec6f2);
  private readonly audioAccentColor = new THREE.Color(0xfff4e0);
  private readonly audioTempColor = new THREE.Color();
  private readonly coneForward = new THREE.Vector3(0, 0, 1);
  private readonly coneDirection = new THREE.Vector3();
  private readonly sharedScatteringConeGeo: THREE.ConeGeometry;
  private audioColorPhase = 0;
  private audioProfile: AudioSyncProfile = createDefaultAudioProfile('luxuryBright');
  private audioLastElapsed = 0;
  private audioLastShadowFovUpdate = 0;
  private smoothVol = 0;
  private lastCueSwitchMs = 0;
  private lastCueBeatCount = -1;
  private cueSequenceIndex = 0;
  private activeCuePresetName = 'default-base';
  private lastCuePresetId = 'luxuryBright';
  private lastDynamicTier: 'low' | 'chase' | 'drop' = 'low';
  private lastDropDimSwitchMs = 0;
  private lastDropDimBeatCount = -1;
  private dropDimRotationIndex = 0;
  private peakDropActive = false;
  private peakDropStartTime = 0;
  private readonly peakDropDurationMs = 2000;
  private lastObservedLevel: LightLevel = 'bright';
  private lastPeakDropTriggerId = 0;
  private latestStateSnapshot: LuxuryStudioState | null = null;
  private onPeakDropComplete: (() => void) | null = null;
  private readonly recentBeatTimesMs = new Float64Array(10);
  private recentBeatCursor = 0;
  private smoothedMusicIntensity = 0.35;
  private ambientBassMul = 1;
  private midColumnFollow = 0;
  private midKeyFollow = 0;
  private backdropBassSlow = 0;
  private backdropSmoothPenumbra = 0.85;
  private backdropSmoothDistance = 3.2;
  private cornerBeatPeakOffset = 0;
  private cornerBeatPulseStartMs = 0;
  private cornerBeatPulseDurationMs = 420;
  private cornerBeatMul = 1;
  private dustPoints: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial> | null = null;
  private dustPositions: Float32Array | null = null;
  private dustMaterial: THREE.PointsMaterial | null = null;
  private backdropModel: BackdropFixtureModel | null = null;
  private startAmbient = 0;
  private startHemisphere = 0;
  private startExposure = LEVEL_EXPOSURE.bright;
  private startEnvIntensity = 0.02;
  private startLantern = 0;
  private startFogDensity = 0.008;
  private targetAmbient = 0;
  private targetHemisphere = 0;
  private targetExposure = LEVEL_EXPOSURE.bright;
  private targetEnvIntensity = 0.02;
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
    rmsEnvelope: 0,
    peak: 0,
    peakHold: 0,
    peakTransient: 0,
    bass: 0,
    mid: 0,
    treble: 0,
    spectralCentroid: 0,
    spectralCentroidHz: 0,
    spectralFlux: 0,
    spectralRolloff: 0,
    spectralRolloffHz: 0,
    zeroCrossingRate: 0,
    onset: false,
    onsetStrength: 0,
    beat: false,
    beatStrength: 0,
    beatConfidence: 0,
    beatCount: 0,
    beatPhase: 0,
    beatIntervalMs: null,
    bpm: null,
    bpmConfidence: 0,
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
  private audioPeakAccent = 0;
  private audioCentroidSmooth = 0.5;
  private audioRolloffSmooth = 0.5;
  private audioZcrSmooth = 0;
  /** Continuous 0..1 colour-cycle position for the gentle backdrop RGB blink. */
  private audioBackdropRgbPhase = 0;
  private readonly audioBackdropRgbColor = new THREE.Color(1, 1, 1);
  private audioBeatPulse = 0;
  private audioBeatPeak = 0;
  // Refined ambient breathing state (Êm dịu / Linh hoạt audio modes).
  // Pre-allocated scalars and colours only: no allocations inside the frame loop.
  private audioAmbientBass = 0;
  private audioAmbientEnergy = 0;
  private audioAmbientMul = 1;
  private audioAmbientBreathPhase = 0;
  private audioAmbientColorMix = 0;
  private readonly audioAmbientTintColor = new THREE.Color();
  private readonly audioAmbientTintScaled = new THREE.Color();
  private readonly audioAmbientBaseColor = new THREE.Color();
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

    this.sharedScatteringConeGeo = new THREE.ConeGeometry(1, 1, 24, 1, true);
    this.sharedScatteringConeGeo.translate(0, -0.5, 0);
    this.sharedScatteringConeGeo.rotateX(-Math.PI / 2);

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

    const scatteringMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(spec.baseColor) },
        uOpacity: { value: 0 },
        uTime: { value: 0 },
        uScattering: { value: 0.4 },
        uPhase: { value: spec.phase },
      },
      vertexShader: VOLUMETRIC_SCATTER_VERTEX_SHADER,
      fragmentShader: VOLUMETRIC_SCATTER_FRAGMENT_SHADER,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const scatteringMesh = new THREE.Mesh(this.sharedScatteringConeGeo, scatteringMaterial);
    scatteringMesh.name = `${spec.id} volumetric scattering cone`;
    scatteringMesh.visible = false;
    scatteringMesh.frustumCulled = false;

    this.lightRig.add(light, light.target, effectRoot, scatteringMesh);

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
      scatteringMesh,
      scatteringMaterial,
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
    const activeGlow = lightActive && fixture.light.power > 0.05;
    model.lensMaterial.emissive.copy(fixture.light.color);
    model.lensMaterial.emissiveIntensity = activeGlow ? 0.25 + powerRatio * 1.25 : 0;
    model.glowMaterial.color.copy(fixture.light.color);
    model.glowMaterial.opacity = activeGlow ? 0.08 + powerRatio * 0.2 : 0;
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

  private applyLevelTargets(state: LuxuryStudioState, level: LightLevel) {
    const [ambient, hemisphere] = LEVEL_AMBIENT[level];
    this.targetAmbient = state.ambientLightOn ? ambient : 0;
    this.targetHemisphere = state.ambientLightOn ? hemisphere : 0;
    this.targetExposure = LEVEL_EXPOSURE[level];
    this.targetEnvIntensity =
      !state.ambientLightOn || level === 'dark'
        ? 0.02
        : level === 'medium'
          ? 0.14
          : 0.3;
    this.targetLantern = state.lanternLightOn
      ? level === 'dark' ? 0.45 : level === 'medium' ? 0.62 : 0.72
      : 0;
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
      ? FIXTURE_SPECS.find((spec) => spec.group === 'top')?.intensities[level] ?? 0
      : 0;
    const fillLightIntensity = state.fillLightOn && level !== 'dark'
      ? FIXTURE_SPECS.find((spec) => spec.group === 'fill')?.intensities[level] ?? 0
      : 0;
    const mediumHazeBonus = level === 'medium' && state.lightBeamsOn ? 0.0009 : 0;
    this.targetFogDensity =
      0.008 + mediumHazeBonus + (topLightIntensity / 42) * 0.0005 + (fillLightIntensity / 60) * 0.0002;

    const background = LEVEL_BACKGROUND[state.vibe][level];
    this.backgroundColorTarget.setHex(background);
    this.targetFogColor.setHex(background);

    for (const fixture of this.fixtures) {
      const specification = fixture.specification;
      const isEnabled = Boolean(state[GROUP_ON[fixture.group]]);
      const fixtureCanRunAtLevel = fixture.group !== 'fill' || level !== 'dark';
      fixture.targetIntensity = fixture.group === 'backdrop'
        ? 0
        : isEnabled && fixtureCanRunAtLevel ? specification.intensities[level] : 0;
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
      const beamOpacity = level === 'dark' ? 0.18 : level === 'medium' ? 0.135 : 0.045;
      fixture.targetBeamOpacity =
        this.showBeams && targetOutput > 0.002
          ? fixture.group === 'backdrop' ? 0.04 : beamOpacity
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
  }

  private beginPeakDropDown(state: LuxuryStudioState) {
    // 1. Snapshot crisp 'bright' peak values as the starting state of the 2000ms Cubic Ease-Out glide
    this.applyLevelTargets(state, 'bright');
    this.startAmbient = this.targetAmbient;
    this.startHemisphere = this.targetHemisphere;
    this.startLantern = this.targetLantern;
    this.startExposure = this.targetExposure;
    this.startEnvIntensity = this.targetEnvIntensity;
    this.startBackgroundColor.copy(this.backgroundColorTarget);
    this.startFogColor.copy(this.targetFogColor);
    this.startFogDensity = this.targetFogDensity;
    this.startDustOpacity = this.targetDustOpacity;

    for (const fixture of this.fixtures) {
      fixture.startIntensity = fixture.targetIntensity;
      fixture.startPowerLumens = fixture.targetPowerLumens;
      fixture.startColor.copy(fixture.targetColor);
      fixture.startAngle = fixture.light.angle;
      fixture.startPenumbra = fixture.light.penumbra;
      fixture.startPosition.copy(fixture.light.position);
      fixture.startTarget.copy(fixture.target.position);
      fixture.startBeamOpacity = fixture.targetBeamOpacity;
      fixture.startSourceGlowOpacity = fixture.targetSourceGlowOpacity;
      fixture.startRimFlareOpacity = fixture.targetRimFlareOpacity;
      fixture.startBackdropHaloOpacity = fixture.targetBackdropHaloOpacity;
      if (fixture.group === 'backdrop') {
        this.startBackdropZ = fixture.light.position.z;
      }
    }

    // 2. Immediately target 'dark' over a fixed 2000ms Cubic Ease-Out curve
    this.applyLevelTargets(state, 'dark');
    this.peakDropActive = true;
    this.peakDropStartTime = performance.now();
    this.transitionStartTime = this.peakDropStartTime;
    this.transitionDurationMs = THREE.MathUtils.clamp(state.fadeDurationMs, 100, 5000);
    this.transitionActive = true;
    // Keep level = 'bright' internally while dropping so Fill & beam caps blend smoothly down
    this.level = 'bright';
    this.lastObservedLevel = 'bright';
  }

  public applyState(state: LuxuryStudioState) {
    this.latestStateSnapshot = state;
    this.ambientEnabled = state.ambientLightOn;
    this.leftCornerEnabled = state.leftCornerLightOn;
    this.autoCycleOn = state.autoCycleOn;
    this.showBeams = state.lightBeamsOn;

    if (state.shadowsEnabled !== this.shadowsEnabled) {
      this.renderer.shadowMap.needsUpdate = true;
    }
    this.shadowsEnabled = state.shadowsEnabled;
    this.renderer.shadowMap.enabled = state.shadowsEnabled;

    const wasInitialized = this.hasInitialized;
    const enteringBrightPeak =
      wasInitialized && state.level === 'bright' && this.lastObservedLevel !== 'bright';

    // Keep the continuous 2000ms peak drop-down uninterrupted if only vibe/audio toggles changed while dropping
    if (this.peakDropActive && state.level === 'bright') {
      this.transitionDurationMs = THREE.MathUtils.clamp(state.fadeDurationMs, 100, 5000);
      this.applyLevelTargets(state, 'dark');
      this.lastObservedLevel = 'bright';
      return;
    }

    // User switched to medium/dark explicitly: cancel active peak drop-down smoothly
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
    this.transitionActive = wasInitialized && this.hasTargetChanges();
    this.hasInitialized = true;
    this.lastObservedLevel = state.level;
  }

  private captureTransitionStart() {
    this.startAmbient = this.ambientLight.intensity;
    this.startHemisphere = this.hemisphereLight.intensity;
    this.startLantern = this.lanternPointLight.intensity;
    this.startExposure = this.renderer.toneMappingExposure;
    this.startEnvIntensity = this.scene.environmentIntensity;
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
      Math.abs(this.startEnvIntensity - this.targetEnvIntensity) > 0.002 ||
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
        this.audioAimHasTarget = false;
        this.audioAimReturning = false;
        this.lastAudioBeatCount = frame?.beatCount ?? 0;
        this.lastCueBeatCount = -1;
        this.lastCueSwitchMs = 0;
        this.cueSequenceIndex = 0;
        this.activeCuePresetName = '';
      } else {
        this.beginAudioAimReturn(nowMs, this.audioBlendDurationMs);
      }
    }

    this.audioActive = shouldBeActive;
    if (shouldBeActive && frame) {
      this.audioFrameSnapshot.rms = frame.rms;
      this.audioFrameSnapshot.rmsEnvelope = frame.rmsEnvelope;
      this.audioFrameSnapshot.peak = frame.peak;
      this.audioFrameSnapshot.peakHold = frame.peakHold;
      this.audioFrameSnapshot.peakTransient = frame.peakTransient;
      this.audioFrameSnapshot.bass = frame.bass;
      this.audioFrameSnapshot.mid = frame.mid;
      this.audioFrameSnapshot.treble = frame.treble;
      this.audioFrameSnapshot.spectralCentroid = frame.spectralCentroid;
      this.audioFrameSnapshot.spectralCentroidHz = frame.spectralCentroidHz;
      this.audioFrameSnapshot.spectralFlux = frame.spectralFlux;
      this.audioFrameSnapshot.spectralRolloff = frame.spectralRolloff;
      this.audioFrameSnapshot.spectralRolloffHz = frame.spectralRolloffHz;
      this.audioFrameSnapshot.zeroCrossingRate = frame.zeroCrossingRate;
      this.audioFrameSnapshot.onset = frame.onset;
      this.audioFrameSnapshot.onsetStrength = frame.onsetStrength;
      this.audioFrameSnapshot.beat = frame.beat;
      this.audioFrameSnapshot.beatStrength = frame.beatStrength;
      this.audioFrameSnapshot.beatConfidence = frame.beatConfidence;
      this.audioFrameSnapshot.beatCount = frame.beatCount;
      this.audioFrameSnapshot.beatPhase = frame.beatPhase;
      this.audioFrameSnapshot.beatIntervalMs = frame.beatIntervalMs;
      this.audioFrameSnapshot.bpm = frame.bpm;
      this.audioFrameSnapshot.bpmConfidence = frame.bpmConfidence;
      this.audioFrameSnapshot.energy = frame.energy;
      this.audioFrameSnapshot.phase = frame.phase;
      this.audioFrame = this.audioFrameSnapshot;
    }
    this.audioSensitivity = THREE.MathUtils.clamp(sensitivity, 0.5, 2.5);
    this.audioSmoothing = THREE.MathUtils.clamp(smoothing, 0, 100);

    const beatConfidence = frame ? THREE.MathUtils.clamp(frame.beatConfidence, 0, 1) : 0;
    if (
      shouldBeActive &&
      frame?.beat &&
      beatConfidence >= 0.2 &&
      frame.beatCount !== this.lastAudioBeatCount
    ) {
      this.lastAudioBeatCount = frame.beatCount;
      // Beat Strength: 0 = no beat accent, 1 = neutral, 2 = weighted stronger.
      const beatResponse = THREE.MathUtils.clamp(
        this.audioProfile.atmosphere.beatStrength,
        0,
        2
      );
      const weightedBeatStrength = THREE.MathUtils.clamp(
        frame.beatStrength * (0.6 + 0.4 * beatConfidence) * beatResponse,
        0,
        1
      );
      this.audioBeatPeak =
        (0.45 + weightedBeatStrength * 0.55) * Math.min(1, beatResponse);
      this.audioBeatStartTime = nowMs;
      this.audioBeatDurationMs = this.getAudioFadeDuration(frame.bpm, fadeDurationMs);
      this.recentBeatTimesMs[this.recentBeatCursor] = nowMs;
      this.recentBeatCursor = (this.recentBeatCursor + 1) % this.recentBeatTimesMs.length;

      // Corner Accent Beat Envelope: strictly bounded within ±25% (0.75x - 1.25x) in all 3 modes
      const cornerDir = frame.beatCount % 2 === 0 ? 1 : -1;
      const strength = 0.6 + 0.4 * weightedBeatStrength;
      this.cornerBeatPeakOffset = cornerDir * 0.25 * strength;
      this.cornerBeatPulseStartMs = nowMs;
      this.cornerBeatPulseDurationMs = THREE.MathUtils.clamp(
        this.audioBeatDurationMs * 1.15,
        240,
        1800
      );

      this.beginAudioBeatAim(frame.beatCount, frame.bpm, nowMs);
    }
  }

  public getAudioChannelLevels(): Record<AudioLightId, number> {
    return this.audioChannelLevels;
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

  private getAudioFadeDuration(bpm: number | null, userFadeMs: number) {
    // Always respect the user's ms delay setting (fadeDurationMs: 100-5000ms)
    const safeUserMs = THREE.MathUtils.clamp(userFadeMs, 100, 5000);
    const bpmFactor =
      bpm !== null && Number.isFinite(bpm) && bpm > 0
        ? THREE.MathUtils.clamp(120 / bpm, 0.72, 1.35)
        : 1;
    // Scale to musical pulse window so 100ms is snappy strobe, 1500ms is balanced 1-beat punch, 5000ms is slow swell
    return THREE.MathUtils.clamp(safeUserMs * 0.32 * bpmFactor, 100, 2600);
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
    if (beatCount % 4 !== 1) return;

    const phraseIndex = Math.floor(beatCount / 4) % 4;
    const offsetX = phraseIndex === 1 ? 0.16 : phraseIndex === 3 ? -0.16 : 0;
    const offsetY = phraseIndex === 0 ? 0.06 : phraseIndex === 2 ? -0.05 : 0;
    const offsetZ = phraseIndex === 1 ? -0.06 : phraseIndex === 3 ? 0.06 : 0;
    this.audioAimStart.copy(cornerFixture.target.position);
    this.audioAimTarget.set(
      cornerFixture.baseTarget.x + offsetX,
      cornerFixture.baseTarget.y + offsetY,
      cornerFixture.baseTarget.z + offsetZ
    );
    this.audioAimStartTime = nowMs;
    this.audioAimDurationMs =
      bpm !== null && bpm > 0
        ? THREE.MathUtils.clamp((60000 / bpm) * 3.4, 1800, 2800)
        : 2200;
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

    const rawProgress = this.peakDropActive
      ? THREE.MathUtils.clamp(
          (nowMs - this.peakDropStartTime) / this.peakDropDurationMs,
          0,
          1
        )
      : this.transitionActive
        ? THREE.MathUtils.clamp(
            (nowMs - this.transitionStartTime) / this.transitionDurationMs,
            0,
            1
          )
        : 1;
    const easedProgress = this.peakDropActive
      ? cubicEaseOut(rawProgress)
      : rawProgress * rawProgress * (3 - 2 * rawProgress);

    this.audioLastElapsed = elapsedSeconds;
    this.applyTransitionFrame(easedProgress, elapsedSeconds);
    this.updateAudioGroupResponses(deltaSeconds);
    this.updateFrequencyCoordinators(deltaSeconds, nowMs);
    this.updateCueEngine(nowMs, deltaSeconds);
    this.applyAudioOverlay(elapsedSeconds, nowMs);
    this.syncScatteringCones(elapsedSeconds);
    if (!this.audioActive && this.audioBlend <= 0.002) {
      this.audioFrame = null;
      this.smoothVol = 0;
      this.smoothedMusicIntensity = 0.35;
      this.ambientBassMul = 1;
      this.midColumnFollow = 0;
      this.midKeyFollow = 0;
      this.backdropBassSlow = 0;
      this.backdropSmoothPenumbra = this.targetBackdropPenumbra;
      this.backdropSmoothDistance = THREE.MathUtils.clamp(
        this.targetBackdropZ - BACKDROP_WALL_Z,
        1.5,
        6
      );
      this.cornerBeatPeakOffset = 0;
      this.cornerBeatMul = 1;
      this.audioPeakAccent = 0;
      this.audioCentroidSmooth = 0.5;
      this.audioRolloffSmooth = 0.5;
      this.audioZcrSmooth = 0;
      this.audioBackdropRgbPhase = 0;
      this.audioAmbientBass = 0;
      this.audioAmbientEnergy = 0;
      this.audioAmbientMul = 1;
      this.audioAmbientBreathPhase = 0;
      this.audioAmbientColorMix = 0;
      this.recentBeatTimesMs.fill(0);
      for (const id of AUDIO_LIGHT_IDS) this.audioChannelLevels[id] = 0;
      for (const key of CUE_FIXTURE_KEYS) {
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

    const keyFixture = this.fixtures.find((fixture) => fixture.group === 'key');
    const animateDust =
      this.currentDustOpacity > 0.002 && (keyFixture?.light.intensity ?? 0) > 0.002;
    return (
      this.peakDropActive ||
      this.transitionActive ||
      this.autoCycleOn ||
      animateDust ||
      this.showBeams ||
      this.audioBlend > 0.002 ||
      Math.abs(this.audioBlendTarget - this.audioBlend) > 0.002 ||
      this.audioBeatPulse > 0.002 ||
      this.audioAimReturning
    );
  }

  public getBloomPulse(): number {
    const beamFactor = this.showBeams && this.level !== 'bright' ? 0.5 : 0;
    if (this.audioBlend <= 0.002 || !this.audioFrame) {
      return beamFactor * 0.25;
    }
    const rimPeak = Math.max(
      this.cueSignalLevels.RIM_L * this.cueStates.RIM_L.currentInt,
      this.cueSignalLevels.RIM_R * this.cueStates.RIM_R.currentInt
    );
    const keyLevel = this.cueSignalLevels.KEY * this.cueStates.KEY.currentInt;
    const sig = (rimPeak + keyLevel) * 0.5;
    const atmosphere = this.audioProfile.atmosphere;
    const peakLift = this.audioPeakAccent * atmosphere.peakAccent * 0.22;
    const sparkleLift =
      this.audioZcrSmooth *
      atmosphere.zcrSparkle *
      0.09 *
      (0.5 + 0.5 * Math.sin(performance.now() * 0.019));
    return THREE.MathUtils.clamp(
      beamFactor * 0.2 +
        (sig * 0.4 + this.audioBeatPulse * 0.25 + peakLift + sparkleLift) *
          this.audioBlend,
      0,
      1
    );
  }

  private syncScatteringCones(elapsedSeconds: number) {
    const blend = this.audioBlend;
    const isDynamicAudioMode =
      this.audioActive &&
      blend > 0.002 &&
      this.audioProfile.preset !== 'luxuryBright';
    const atmosphereScatter = this.audioProfile.atmosphere.beamBoost;
    const levelWeight = this.level === 'dark' ? 0.68 : this.level === 'medium' ? 0.44 : 0.22;

    for (const fixture of this.fixtures) {
      const id = fixture.group as AudioLightId;
      const cueKey = FIXTURE_ID_TO_CUE_KEY[fixture.id];
      const cueGate = cueKey ? THREE.MathUtils.lerp(1, this.cueStates[cueKey].currentInt, blend) : 1;
      const sig = this.audioActive
        ? cueKey
          ? this.cueSignalLevels[cueKey]
          : this.getAudioSignalById(id)
        : 0;
      const cfg = this.audioProfile.channels[id];
      const beamOpacity = fixture.beam.visible ? fixture.beamMaterial.opacity : 0;

      let scatterOpacity = 0;
      if (this.showBeams && fixture.light.visible && beamOpacity > 0.002) {
        const groupWeight =
          fixture.group === 'top' || fixture.group === 'fill'
            ? 0.2
            : fixture.group === 'backdrop'
              ? 0.28
              : 0.52;
        scatterOpacity = beamOpacity * groupWeight * levelWeight * cueGate;
      } else if (
        isDynamicAudioMode &&
        fixture.light.visible &&
        cueGate > 0.01 &&
        (fixture.group === 'key' ||
          fixture.group === 'corner' ||
          fixture.group === 'rim' ||
          fixture.group === 'columns' ||
          fixture.group === 'fill' ||
          fixture.group === 'top')
      ) {
        const audioLevelScale = this.level === 'medium' ? 0.34 : levelWeight;
        const cornerPulse = fixture.group === 'corner' ? this.audioBeatPulse * 0.016 : 0;
        const secondaryWeight =
          fixture.group === 'fill' || fixture.group === 'top' ? 0.48 : 1;
        scatterOpacity =
          (0.014 + sig * 0.032 + cornerPulse) *
          audioLevelScale *
          secondaryWeight *
          cueGate *
          blend;
      }

      if (scatterOpacity <= 0.002 || !fixture.light.visible || cueGate <= 0.008) {
        fixture.scatteringMesh.visible = false;
        fixture.scatteringMaterial.uniforms.uOpacity.value = 0;
        continue;
      }

      const beamDistance = fixture.light.position.distanceTo(fixture.target.position);
      const coneRadius = Math.max(
        0.35,
        Math.tan(fixture.light.angle) * beamDistance * 0.92
      );
      this.coneDirection
        .copy(fixture.target.position)
        .sub(fixture.light.position)
        .normalize();

      fixture.scatteringMesh.position.copy(fixture.light.position);
      fixture.scatteringMesh.quaternion.setFromUnitVectors(
        this.coneForward,
        this.coneDirection
      );
      fixture.scatteringMesh.scale.set(coneRadius, coneRadius, beamDistance);
      fixture.scatteringMesh.visible = true;

      const uniforms = fixture.scatteringMaterial.uniforms;
      (uniforms.uColor.value as THREE.Color).copy(fixture.light.color);
      const opacityCap = this.level === 'dark' ? 0.09 : this.level === 'medium' ? 0.075 : 0.045;
      uniforms.uOpacity.value = Math.min(opacityCap, scatterOpacity);
      uniforms.uTime.value = elapsedSeconds;
      const rolloffScatter =
        (this.audioRolloffSmooth - 0.5) * this.audioProfile.atmosphere.rolloffTexture * 0.5;
      uniforms.uScattering.value =
        0.35 +
        (atmosphereScatter * 0.35 +
          sig * 0.5 +
          (cfg?.blurGlow ?? 0.5) * 0.2 +
          rolloffScatter) *
          blend;
    }
  }

  /**
   * Global band response multipliers exposed in Advanced Settings:
   * 0 = ignore band, 1 = neutral, 2 = double sensitivity for that band.
   */
  private getBandResponse(band: 'bass' | 'mid' | 'treble'): number {
    const atmosphere = this.audioProfile.atmosphere;
    const value =
      band === 'bass'
        ? atmosphere.bassResponse
        : band === 'mid'
          ? atmosphere.midResponse
          : atmosphere.trebleResponse;
    return THREE.MathUtils.clamp(value, 0, 2);
  }

  private getBandSignal(band: AudioBandSource, frame: AudioAnalysisFrame): number {
    const sens = this.audioSensitivity;
    let raw = 0;
    switch (band) {
      case 'bass':
        raw = frame.bass * sens * 1.65 * this.getBandResponse('bass');
        break;
      case 'mid':
        raw = frame.mid * sens * 1.85 * this.getBandResponse('mid');
        break;
      case 'treble':
        raw = frame.treble * sens * 2.1 * this.getBandResponse('treble');
        break;
      case 'rms':
        raw = frame.rms * sens * 2.25;
        break;
      case 'beat': {
        const beatTrust = 0.55 + 0.45 * THREE.MathUtils.clamp(frame.beatConfidence, 0, 1);
        raw = Math.max(
          this.audioBeatPulse * 1.15 * beatTrust,
          frame.bass * sens * 0.6 * this.getBandResponse('bass') +
            this.audioPeakAccent * 0.14
        );
        break;
      }
      case 'peak':
        raw = Math.max(frame.peakTransient, frame.peakHold * 0.28) * sens * 1.9;
        break;
      case 'flux':
        raw = (frame.spectralFlux * 0.62 + frame.onsetStrength * 0.38) * sens * 2.05;
        break;
      case 'centroid':
        raw = frame.spectralCentroid * sens * 1.55;
        break;
      case 'rolloff':
        raw = frame.spectralRolloff * sens * 1.6;
        break;
      case 'zcr':
        raw = frame.zeroCrossingRate * sens * 1.85;
        break;
    }
    return THREE.MathUtils.clamp(raw, 0, 1);
  }

  private getPhaseMultiplier(id: AudioLightId, phase: AudioPhase): number {
    if (!this.audioProfile.autoPhaseEnabled) return 1;
    const isBrightPreset = this.audioProfile.preset === 'luxuryBright';

    if (isBrightPreset) {
      switch (phase) {
        case 'intro':
          if (id === 'rim' || id === 'lantern' || id === 'backdrop') return 1.04;
          if (id === 'ambient' || id === 'fill') return 0.92;
          return 0.94;
        case 'build':
          if (id === 'corner' || id === 'backdrop') return 1.1;
          return 1.0;
        case 'groove':
          return 1.02;
        case 'drop':
          if (id === 'rim' || id === 'backdrop' || id === 'columns') return 1.14;
          return 1.06;
      }
    }

    switch (phase) {
      case 'intro':
        if (id === 'lantern') return 1.18;
        if (id === 'rim') return 1.04;
        if (id === 'corner') return 0.78;
        if (id === 'backdrop') return 0.72;
        if (id === 'ambient' || id === 'fill') return 0.62;
        return 0.8;
      case 'build':
        if (id === 'corner' || id === 'backdrop') return 1.06;
        if (id === 'ambient' || id === 'fill') return 0.84;
        return 0.94;
      case 'groove':
        return 1.0;
      case 'drop':
        if (id === 'key' || id === 'rim' || id === 'backdrop' || id === 'columns') return 1.14;
        return 1.04;
    }
  }

  private softLimit(value: number, limit: number): number {
    const safeLimit = Math.max(0.5, limit);
    const kneeStart = safeLimit * 0.82;
    if (value <= kneeStart) return value;
    const excess = value - kneeStart;
    const headroom = Math.max(0.18, safeLimit * 0.32);
    return kneeStart + (excess * headroom) / (excess + headroom);
  }

  private updateAudioGroupResponses(deltaSeconds: number) {
    if (!this.audioActive || !this.audioFrame) return;

    const frame = this.audioFrame;
    const atmosphere = this.audioProfile.atmosphere;
    const smoothFactor = THREE.MathUtils.mapLinear(this.audioSmoothing, 0, 100, 1.45, 0.55);
    const attackRate = atmosphere.attackSpeed * smoothFactor;
    const releaseRate = atmosphere.releaseSpeed * smoothFactor;

    for (let index = 0; index < AUDIO_LIGHT_IDS.length; index++) {
      const id = AUDIO_LIGHT_IDS[index];
      const channel = this.audioProfile.channels[id];
      const baseSignal = channel.enabled ? this.getBandSignal(channel.band, frame) : 0;
      const targetSignal =
        this.audioProfile.preset === 'cinematicContrast'
          ? Math.sin(baseSignal * (Math.PI / 2))
          : baseSignal;
      const current = this.audioGroupResponses[index];
      const rate = targetSignal > current ? attackRate : releaseRate;
      const next = THREE.MathUtils.damp(current, targetSignal, rate, deltaSeconds);
      this.audioGroupResponses[index] = next;
      this.audioChannelLevels[id] = THREE.MathUtils.clamp(next, 0, 1);
    }

    // Smooth phrase alternation between warm amber & cool ice-blue washes
    // In Mặc định (luxuryBright), keep wash locked so manual vibe is preserved.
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
    const colorLerpRate =
      this.audioProfile.preset === 'stageGroove'
        ? 3.2
        : this.audioProfile.preset === 'cinematicContrast'
          ? 1.25
          : 2.6;
    this.audioColorPhase = THREE.MathUtils.damp(
      this.audioColorPhase,
      targetColorPhase,
      colorLerpRate,
      deltaSeconds
    );
  }

  private updateFrequencyCoordinators(deltaSeconds: number, nowMs: number) {
    const baseBackdropDist = THREE.MathUtils.clamp(
      this.targetBackdropZ - BACKDROP_WALL_Z,
      1.5,
      6
    );
    if (!this.audioActive || !this.audioFrame) {
      // Smoothly relax all coordinators back to neutral when playback pauses/stops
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
      this.backdropSmoothDistance = THREE.MathUtils.damp(
        this.backdropSmoothDistance,
        baseBackdropDist,
        1.4,
        deltaSeconds
      );
      this.cornerBeatMul = THREE.MathUtils.damp(this.cornerBeatMul, 1, 3.5, deltaSeconds);
      this.audioPeakAccent = THREE.MathUtils.damp(this.audioPeakAccent, 0, 8, deltaSeconds);
      this.audioCentroidSmooth = THREE.MathUtils.damp(
        this.audioCentroidSmooth,
        0.5,
        3,
        deltaSeconds
      );
      this.audioRolloffSmooth = THREE.MathUtils.damp(
        this.audioRolloffSmooth,
        0.5,
        3,
        deltaSeconds
      );
      this.audioZcrSmooth = THREE.MathUtils.damp(this.audioZcrSmooth, 0, 6, deltaSeconds);
      this.audioBackdropRgbPhase = 0;
      // Let the ambient breathing relax back to neutral while audio fades out.
      this.audioAmbientBass = THREE.MathUtils.damp(this.audioAmbientBass, 0, 3, deltaSeconds);
      this.audioAmbientEnergy = THREE.MathUtils.damp(this.audioAmbientEnergy, 0, 2.4, deltaSeconds);
      this.audioAmbientMul = THREE.MathUtils.damp(this.audioAmbientMul, 1, 2.2, deltaSeconds);
      this.audioAmbientBreathPhase = 0;
      this.audioAmbientColorMix = THREE.MathUtils.damp(this.audioAmbientColorMix, 0, 2.4, deltaSeconds);
      return;
    }

    const frame = this.audioFrame;
    const sens = this.audioSensitivity;

    // Smooth the newer feature streams once per frame so high-frequency
    // analysis noise never produces visible stepping in the lighting rig.
    this.audioPeakAccent = THREE.MathUtils.damp(
      this.audioPeakAccent,
      frame.peakTransient,
      14,
      deltaSeconds
    );
    this.audioCentroidSmooth = THREE.MathUtils.damp(
      this.audioCentroidSmooth,
      frame.spectralCentroid,
      3.4,
      deltaSeconds
    );
    this.audioRolloffSmooth = THREE.MathUtils.damp(
      this.audioRolloffSmooth,
      frame.spectralRolloff,
      3.1,
      deltaSeconds
    );
    this.audioZcrSmooth = THREE.MathUtils.damp(
      this.audioZcrSmooth,
      frame.zeroCrossingRate,
      6.5,
      deltaSeconds
    );

    // Gentle backdrop RGB blink: one full red → green → blue cycle per 8 beats
    // (each colour breathes for ~2 beats), falling back to a slow drift while
    // the tempo is still unknown.
    const rgbBeatRate =
      frame.bpm !== null && frame.bpmConfidence >= 0.35 ? frame.bpm / 60000 : 1.25;
    this.audioBackdropRgbPhase =
      (this.audioBackdropRgbPhase + (deltaSeconds * rgbBeatRate) / 8) % 1;

    // Refined ambient breathing for Êm dịu (soft) / Linh hoạt (flex). Envelopes
    // are delta-time asymmetric EMAs (slow rise / slower release) so ambient
    // lights, exposure, fog and background never jump on discrete drum hits.
    const ambientBreathMode = this.getAmbientBreathMode();
    if (ambientBreathMode !== null) {
      const tune =
        ambientBreathMode === 'soft' ? AMBIENT_BREATH_TUNING.soft : AMBIENT_BREATH_TUNING.flex;

      // Pre-smooth bass & melodic energy to strip frame-level jitter; the main
      // attack/release shaping happens on the final ambient multiplier below.
      const bassRaw = THREE.MathUtils.clamp(
        frame.bass * sens * 1.65 * this.getBandResponse('bass'),
        0,
        1
      );
      const bassTau = bassRaw > this.audioAmbientBass ? 0.16 : 0.28;
      this.audioAmbientBass = THREE.MathUtils.damp(
        this.audioAmbientBass,
        bassRaw,
        1 / bassTau,
        deltaSeconds
      );
      const melodyRaw = THREE.MathUtils.clamp(
        Math.max(
          frame.energy,
          frame.rms * sens * 1.9,
          frame.mid * sens * 1.15 * this.getBandResponse('mid')
        ),
        0,
        1
      );
      const melodyTau = melodyRaw > this.audioAmbientEnergy ? 0.34 : 0.55;
      this.audioAmbientEnergy = THREE.MathUtils.damp(
        this.audioAmbientEnergy,
        melodyRaw,
        1 / melodyTau,
        deltaSeconds
      );

      // Êm dịu drifts on a quiet ~10s breath; Linh hoạt sways slowly with the
      // song pulse (one cycle per 4 beats when BPM is confident).
      let breathRate = tune.breathRate;
      if (
        ambientBreathMode === 'flex' &&
        frame.bpm !== null &&
        frame.bpmConfidence >= 0.35
      ) {
        breathRate = THREE.MathUtils.clamp(frame.bpm * (Math.PI / 120), 0.8, 3.8);
      }
      this.audioAmbientBreathPhase =
        (this.audioAmbientBreathPhase + deltaSeconds * breathRate) % (Math.PI * 2);

      const breathWave = Math.sin(this.audioAmbientBreathPhase);
      const bassShape = cubicEaseInOut(this.audioAmbientBass);
      const melodyShape = cubicEaseInOut(this.audioAmbientEnergy);
      const targetMul = THREE.MathUtils.clamp(
        1 -
          tune.maxBassDrop * bassShape +
          tune.melodyLift * melodyShape +
          tune.breathWaveAmp * breathWave,
        tune.minMultiplier,
        tune.maxMultiplier
      );
      const mulTau = targetMul > this.audioAmbientMul ? tune.attackTau : tune.releaseTau;
      this.audioAmbientMul = THREE.MathUtils.clamp(
        THREE.MathUtils.damp(this.audioAmbientMul, targetMul, 1 / mulTau, deltaSeconds),
        tune.minMultiplier,
        tune.maxMultiplier
      );

      // Background / fog colour sway follows the same smoothed envelope so the
      // whole ambience inhales and exhales together.
      const depthNorm = THREE.MathUtils.clamp(
        (1 - this.audioAmbientMul) / tune.maxBassDrop,
        0,
        1
      );
      const liftNorm = THREE.MathUtils.clamp(
        (this.audioAmbientMul - 1) / (tune.melodyLift + tune.breathWaveAmp),
        0,
        1
      );
      const targetColorMix = tune.colorSway * (0.2 + depthNorm * 0.7 + liftNorm * 0.5);
      const colorTau =
        targetColorMix > this.audioAmbientColorMix ? tune.attackTau : tune.releaseTau;
      this.audioAmbientColorMix = THREE.MathUtils.damp(
        this.audioAmbientColorMix,
        targetColorMix,
        1 / colorTau,
        deltaSeconds
      );
    }

    // Adaptive tempo/intensity score from BPM, energy/RMS & real-time beat density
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

    // Calm music -> slow silky fades; intense/high BPM -> tighter responsive transitions (never snapping)
    const speedScale = THREE.MathUtils.lerp(0.55, 1.85, this.smoothedMusicIntensity);

    // 1. Ambient Light & Hemisphere: Bass -> reduce brightness up to 50% (baseAmbient * (1 - 0.5 * clampedBass))
    const clampedBass = THREE.MathUtils.clamp(
      frame.bass * sens * 1.65 * this.getBandResponse('bass'),
      0,
      1
    );
    const ambientTargetMul = 1 - 0.5 * clampedBass;
    const ambientRate =
      (ambientTargetMul < this.ambientBassMul ? 1.85 : 0.9) * speedScale;
    this.ambientBassMul = THREE.MathUtils.damp(
      this.ambientBassMul,
      ambientTargetMul,
      ambientRate,
      deltaSeconds
    );

    // 2. Key Light + Column Lights: Mid -> synchronized by %, Key trails Columns by ~130ms-280ms
    const midPct = THREE.MathUtils.clamp(
      frame.mid * sens * 1.85 * this.getBandResponse('mid'),
      0,
      1
    );
    const columnTimeMs = THREE.MathUtils.lerp(360, 130, this.smoothedMusicIntensity);
    const staggerGapMs = THREE.MathUtils.lerp(280, 130, this.smoothedMusicIntensity);
    const keyTimeMs = columnTimeMs + staggerGapMs;
    const columnLambda = (midPct > this.midColumnFollow ? 1000 : 720) / columnTimeMs;
    const keyLambda = (midPct > this.midKeyFollow ? 1000 : 720) / keyTimeMs;
    this.midColumnFollow = THREE.MathUtils.damp(
      this.midColumnFollow,
      midPct,
      columnLambda,
      deltaSeconds
    );
    this.midKeyFollow = THREE.MathUtils.damp(
      this.midKeyFollow,
      midPct,
      keyLambda,
      deltaSeconds
    );

    // 3. Backdrop Barn Doors: Bass -> very slow low-pass sync for Penumbra & Distance-to-Wall (1/d²)
    const backdropBassRate =
      (clampedBass > this.backdropBassSlow ? 0.85 : 0.45) *
      THREE.MathUtils.lerp(0.7, 1.25, this.smoothedMusicIntensity);
    this.backdropBassSlow = THREE.MathUtils.damp(
      this.backdropBassSlow,
      clampedBass,
      backdropBassRate,
      deltaSeconds
    );
    const rolloffPenumbra =
      (this.audioRolloffSmooth - 0.5) * this.audioProfile.atmosphere.rolloffTexture * 0.18;
    const targetPenumbra = THREE.MathUtils.clamp(
      this.targetBackdropPenumbra + (this.backdropBassSlow - 0.25) * 0.42 + rolloffPenumbra,
      0.12,
      1.0
    );
    const targetDistance = THREE.MathUtils.clamp(
      baseBackdropDist + (this.backdropBassSlow - 0.18) * 1.05,
      1.5,
      6.0
    );
    const slowGlideScale = THREE.MathUtils.lerp(0.72, 1.22, this.smoothedMusicIntensity);
    this.backdropSmoothPenumbra = THREE.MathUtils.damp(
      this.backdropSmoothPenumbra,
      targetPenumbra,
      0.85 * slowGlideScale,
      deltaSeconds
    );
    this.backdropSmoothDistance = THREE.MathUtils.damp(
      this.backdropSmoothDistance,
      targetDistance,
      0.9 * slowGlideScale,
      deltaSeconds
    );

    // 4. Left Corner Light: Beat -> ±25% smooth Attack + Ease-Out Cubic Decay (strictly [0.75, 1.25])
    let targetCornerMul = 1;
    if (Math.abs(this.cornerBeatPeakOffset) > 0.001) {
      const p = THREE.MathUtils.clamp(
        (nowMs - this.cornerBeatPulseStartMs) / Math.max(120, this.cornerBeatPulseDurationMs),
        0,
        1
      );
      let envelope = 0;
      if (p < 0.16) {
        const a = p / 0.16;
        envelope = a * a * (3 - 2 * a);
      } else {
        const d = (p - 0.16) / 0.84;
        envelope = 1 - cubicEaseOut(d);
      }
      targetCornerMul = THREE.MathUtils.clamp(
        1 + this.cornerBeatPeakOffset * envelope,
        0.75,
        1.25
      );
      if (p >= 1) this.cornerBeatPeakOffset = 0;
    }
    this.cornerBeatMul = THREE.MathUtils.clamp(
      THREE.MathUtils.damp(this.cornerBeatMul, targetCornerMul, 11 * speedScale, deltaSeconds),
      0.75,
      1.25
    );
  }

  private getCuePrioritySignal(cueKey: CueFixtureKey, frame: AudioAnalysisFrame): number {
    const sens = this.audioSensitivity;
    switch (cueKey) {
      case 'KEY':
        return THREE.MathUtils.clamp(
          frame.bass * sens * 1.65 * this.getBandResponse('bass'),
          0,
          1
        );
      case 'FILL':
        return THREE.MathUtils.clamp(
          frame.mid * sens * 1.85 * this.getBandResponse('mid'),
          0,
          1
        );
      case 'TOP':
        return THREE.MathUtils.clamp(
          (frame.mid * 0.65 * this.getBandResponse('mid') +
            frame.bass * 0.35 * this.getBandResponse('bass')) *
            sens *
            1.75,
          0,
          1
        );
      case 'RIM_L':
      case 'RIM_R':
        return THREE.MathUtils.clamp(
          frame.treble * sens * 2.1 * this.getBandResponse('treble'),
          0,
          1
        );
      case 'BACKDROP':
        return THREE.MathUtils.clamp(
          frame.mid * sens * 1.85 * this.getBandResponse('mid'),
          0,
          1
        );
    }
  }

  private applyCuePreset(preset: CuePreset, nowMs: number, fadeDurationMs: number) {
    this.activeCuePresetName = preset.name;
    this.lastCueSwitchMs = nowMs;
    for (const key of CUE_FIXTURE_KEYS) {
      const state = this.cueStates[key];
      const nextActive = preset.active.includes(key);
      const nextTarget = nextActive ? 1 : 0;
      if (Math.abs(state.targetInt - nextTarget) > 0.001 || state.isActive !== nextActive) {
        state.fadeFrom = state.currentInt;
        state.targetInt = nextTarget;
        state.isActive = nextActive;
        state.fadeStartTime = nowMs;
        state.fadeDurationMs = fadeDurationMs;
      }
    }
  }

  private updateCueEngine(nowMs: number, deltaSeconds: number) {
    if (!this.audioActive || !this.audioFrame) return;

    const frame = this.audioFrame;
    const presetId = this.audioProfile.preset;
    const rawEnergy = THREE.MathUtils.clamp(
      Math.max(frame.energy, frame.rms * this.audioSensitivity * 1.9),
      0,
      1
    );
    const volRate = rawEnergy > this.smoothVol ? 7.5 : 3.2;
    this.smoothVol = THREE.MathUtils.damp(this.smoothVol, rawEnergy, volRate, deltaSeconds);

    const presetChanged = presetId !== this.lastCuePresetId;
    if (presetChanged) {
      this.lastCuePresetId = presetId;
      this.lastCueSwitchMs = 0;
      this.lastCueBeatCount = -1;
      this.cueSequenceIndex = 0;
      this.activeCuePresetName = '';
    }

    const isDefault = presetId === 'luxuryBright' || presetId === 'custom';
    const isSmooth = presetId === 'cinematicContrast';
    const isDynamic = presetId === 'stageGroove';

    // Set per-fixture attack & release envelopes independently, adapted to live song intensity
    const envTempoScale = THREE.MathUtils.lerp(0.65, 1.42, this.smoothedMusicIntensity);
    const attack = (isSmooth ? 0.045 : isDynamic ? 0.22 : 0.12) * envTempoScale;
    const release = (isSmooth ? 0.025 : isDynamic ? 0.08 : 0.05) * envTempoScale;
    for (const key of CUE_FIXTURE_KEYS) {
      const state = this.cueStates[key];
      state.attack = attack;
      state.release = release;
    }

    const userFadeMs = THREE.MathUtils.clamp(this.transitionDurationMs, 100, 5000);
    const tempoDurationScale = THREE.MathUtils.lerp(1.38, 0.62, this.smoothedMusicIntensity);
    const adaptiveFadeMs = userFadeMs * tempoDurationScale;

    if (isDefault) {
      // Mặc định: Fixed base trio KEY + RIM_L + RIM_R; open FILL, TOP, BACKDROP proportionally > 0.45
      const extraOpen = THREE.MathUtils.clamp((this.smoothVol - 0.45) / 0.35, 0, 1);
      for (const key of CUE_FIXTURE_KEYS) {
        const state = this.cueStates[key];
        const isBase = key === 'KEY' || key === 'RIM_L' || key === 'RIM_R';
        state.targetInt = isBase ? 1 : extraOpen;
        state.isActive = state.targetInt > 0.02;
        state.fadeDurationMs = 0;
      }
      this.activeCuePresetName = 'default-base';
    } else if (isSmooth) {
      // Êm dịu (Ballad reference): Solo <-> Pair/Trio every 4-8 beats, cooldown >= 1800ms, Cubic Ease-In-Out driven by user ms
      const isSlowTrack = frame.bpm !== null && frame.bpm < 88;
      const beatInterval = isSlowTrack ? 4 : 8;
      const beatReady =
        frame.beatCount > 0 &&
        frame.beatCount !== this.lastCueBeatCount &&
        frame.beatCount % beatInterval === 0;
      const firstInit = this.activeCuePresetName === '';
      const cooldownOk = nowMs - this.lastCueSwitchMs >= 1800;

      if (firstInit || (cooldownOk && beatReady)) {
        const seq = CUE_PRESETS.smoothSequence;
        const nextPreset = seq[this.cueSequenceIndex % seq.length];
        this.cueSequenceIndex = (this.cueSequenceIndex + 1) % seq.length;
        const fadeMs = THREE.MathUtils.clamp(adaptiveFadeMs * 1.15, 250, 5000);
        this.applyCuePreset(nextPreset, nowMs, fadeMs);
        this.lastCueBeatCount = frame.beatCount;
      }
    } else if (isDynamic) {
      // Linh hoạt (EDM/Remix reference): Low energy dark contrast, mid smooth Sequential Chase, high/Drop Full Stage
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
        // Rule 2: Even during continuous Drop/Full Stage, continuously dim 1-2 fixtures to 15%-35%
        // rotating every ~4 beats (1500ms - 2500ms) for rich breathing depth
        const dropCooldownMs =
          frame.bpm !== null && frame.bpm > 0
            ? THREE.MathUtils.clamp((60000 / frame.bpm) * 4, 1500, 2500)
            : 2000;
        const beatTurn =
          frame.beatCount > 0 &&
          frame.beatCount !== this.lastDropDimBeatCount &&
          frame.beatCount % 4 === 0;
        const timeTurn = nowMs - this.lastDropDimSwitchMs >= dropCooldownMs;

        if (firstInit || tierChanged || (timeTurn && (beatTurn || frame.beatCount === this.lastDropDimBeatCount))) {
          const dimmedPair = DROP_DIM_ROTATION[this.dropDimRotationIndex % DROP_DIM_ROTATION.length];
          const rotIdx = this.dropDimRotationIndex;
          this.dropDimRotationIndex = (this.dropDimRotationIndex + 1) % DROP_DIM_ROTATION.length;
          const dropFadeMs = Math.max(
            650,
            THREE.MathUtils.clamp(dropCooldownMs * 0.58, 750, 1450)
          );
          this.activeCuePresetName = CUE_PRESETS.fullStage.name;
          this.lastCueSwitchMs = nowMs;
          this.lastDropDimSwitchMs = nowMs;
          this.lastDropDimBeatCount = frame.beatCount;
          this.lastDynamicTier = 'drop';
          this.lastCueBeatCount = frame.beatCount;

          for (let i = 0; i < CUE_FIXTURE_KEYS.length; i++) {
            const key = CUE_FIXTURE_KEYS[i];
            const state = this.cueStates[key];
            const isDimmed = dimmedPair.includes(key);
            const dimLevel = isDimmed
              ? 0.15 + ((rotIdx + i) % 5) * 0.05 // strictly 0.15 - 0.35
              : 1;
            if (Math.abs(state.targetInt - dimLevel) > 0.005 || state.isActive !== !isDimmed) {
              state.fadeFrom = state.currentInt;
              state.targetInt = dimLevel;
              state.isActive = !isDimmed;
              state.fadeStartTime = nowMs;
              state.fadeDurationMs = tierChanged && !isDimmed
                ? THREE.MathUtils.clamp(adaptiveFadeMs * 0.32, 100, 2800)
                : dropFadeMs;
            }
          }
        }
      } else if (tier === 'chase') {
        if (firstInit || tierChanged || (newBeat && elapsed >= 360)) {
          const seq = CUE_PRESETS.chase;
          const nextPreset = seq[this.cueSequenceIndex % seq.length];
          this.cueSequenceIndex = (this.cueSequenceIndex + 1) % seq.length;
          // Chase fade directly respects user's ms delay slider & song tempo
          const chaseFadeMs = THREE.MathUtils.clamp(adaptiveFadeMs * 0.38, 100, 3200);
          this.applyCuePreset(nextPreset, nowMs, chaseFadeMs);
          this.lastDynamicTier = 'chase';
          this.lastCueBeatCount = frame.beatCount;
        }
      } else {
        if (firstInit || tierChanged || (newBeat && frame.beatCount % 4 === 0 && elapsed >= 900)) {
          const seq = CUE_PRESETS.dynamicLow;
          const nextPreset = seq[this.cueSequenceIndex % seq.length];
          this.cueSequenceIndex = (this.cueSequenceIndex + 1) % seq.length;
          const lowFadeMs = THREE.MathUtils.clamp(adaptiveFadeMs * 0.45, 120, 3600);
          this.applyCuePreset(nextPreset, nowMs, lowFadeMs);
          this.lastDynamicTier = 'low';
          this.lastCueBeatCount = frame.beatCount;
        }
      }
    }

    // Advance each of the 6 physical fixtures independently
    const frameScale = Math.max(0.1, deltaSeconds * 60);
    for (const key of CUE_FIXTURE_KEYS) {
      const state = this.cueStates[key];
      const priorityRaw = this.getCuePrioritySignal(key, frame);
      const shapedSignal = isSmooth ? Math.sin(priorityRaw * (Math.PI / 2)) : priorityRaw;
      const sigRate = shapedSignal > this.cueSignalLevels[key] ? state.attack : state.release;
      const sigStep = 1 - (1 - sigRate) ** frameScale;
      this.cueSignalLevels[key] = THREE.MathUtils.clamp(
        this.cueSignalLevels[key] + (shapedSignal - this.cueSignalLevels[key]) * sigStep,
        0,
        1
      );

      if (state.fadeDurationMs > 0) {
        const t = THREE.MathUtils.clamp((nowMs - state.fadeStartTime) / state.fadeDurationMs, 0, 1);
        const eased = cubicEaseInOut(t);
        state.currentInt = THREE.MathUtils.lerp(state.fadeFrom, state.targetInt, eased);
        if (t >= 1) {
          state.fadeDurationMs = 0;
        }
      } else {
        const dimRate = state.targetInt > state.currentInt ? state.attack : state.release;
        const dimStep = 1 - (1 - dimRate) ** frameScale;
        state.currentInt = THREE.MathUtils.clamp(
          state.currentInt + (state.targetInt - state.currentInt) * dimStep,
          0,
          1
        );
      }
    }

    // Mirror real per-fixture active levels into UI channel meters (without modifying 3 extra background fixtures)
    this.audioChannelLevels.key = THREE.MathUtils.clamp(
      this.cueSignalLevels.KEY * this.cueStates.KEY.currentInt,
      0,
      1
    );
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
  }

  private getAudioSignalById(id: AudioLightId): number {
    const idx = AUDIO_LIGHT_IDS.indexOf(id);
    return idx >= 0 ? this.audioGroupResponses[idx] : 0;
  }

  /** Which ambient breathing model the current audio profile uses (null = legacy). */
  private getAmbientBreathMode(): 'soft' | 'flex' | null {
    const preset = this.audioProfile.preset;
    if (preset === 'cinematicContrast') return 'soft';
    if (preset === 'stageGroove') return 'flex';
    return null;
  }

  /**
   * Shift a target colour (background or fog) toward the ambient tint while
   * preserving its luminance, then apply the shared brightness breath.
   * Uses only pre-allocated scratch colours — safe inside the animation loop.
   */
  private applyAmbientColorSway(
    target: THREE.Color,
    tint: THREE.Color,
    mix: number,
    brightness: number
  ) {
    if (mix <= 0.001) return;
    const base = this.audioAmbientBaseColor;
    base.copy(target);
    const baseLuma = base.r * 0.2126 + base.g * 0.7152 + base.b * 0.0722;
    const tintLuma = Math.max(
      tint.r * 0.2126 + tint.g * 0.7152 + tint.b * 0.0722,
      1e-4
    );
    this.audioAmbientTintScaled
      .copy(tint)
      .multiplyScalar(baseLuma / tintLuma);
    base.lerp(this.audioAmbientTintScaled, THREE.MathUtils.clamp(mix, 0, 0.35));
    target.copy(base).multiplyScalar(brightness);
  }

  /**
   * Soft RGB cycle for the backdrop wash: raised-cosine lobes glide through
   * red → green → blue (with pastel yellow/cyan/magenta midpoints). Channels
   * are authored in sRGB and kept lightly desaturated so the blink reads as a
   * gentle stage tint instead of a harsh primary strobe.
   */
  private sampleBackdropRgbColor(phase: number, out: THREE.Color): THREE.Color {
    const p = phase - Math.floor(phase);
    const tau = Math.PI * 2;
    const channel = (offset: number) => 0.5 + 0.5 * Math.cos(tau * (p - offset));
    const r = channel(0);
    const g = channel(1 / 3);
    const b = channel(2 / 3);
    const peak = Math.max(r, g, b, 1e-4);
    const saturation = 0.72;
    const soft = (value: number) => 1 - saturation + saturation * (value / peak);
    out.setRGB(soft(r), soft(g), soft(b), THREE.SRGBColorSpace);
    return out;
  }

  private applyAudioOverlay(elapsedSeconds: number, nowMs: number) {
    const frame = this.audioFrame;
    const blend = this.audioBlend;
    if (!frame || blend <= 0.002) return;

    const atmosphere = this.audioProfile.atmosphere;
    const limiter = atmosphere.softLimiter;
    const rms = THREE.MathUtils.clamp(frame.rms * this.audioSensitivity * 1.9, 0, 1);
    const mid = THREE.MathUtils.clamp(
      frame.mid * this.audioSensitivity * 1.8 * this.getBandResponse('mid'),
      0,
      1
    );
    const beatPulse = this.audioBeatPulse;
    const peakAccent = this.audioPeakAccent * atmosphere.peakAccent;
    const centroid = THREE.MathUtils.clamp(this.audioCentroidSmooth, 0, 1);
    const rolloffSoft =
      (this.audioRolloffSmooth - 0.5) * 2 * atmosphere.rolloffTexture;
    const zcrSparkle = this.audioZcrSmooth * atmosphere.zcrSparkle;
    const beatTrust = THREE.MathUtils.clamp(frame.beatConfidence, 0, 1);
    const beatPhaseWave = Math.sin(frame.beatPhase * Math.PI * 2) * beatTrust;

    // Gentle RGB blink for the backdrop wash: one shared, pre-computed colour per
    // frame plus a soft beat-locked breath envelope (1 on the beat, fading to 0).
    const rgbBlinkBlend =
      THREE.MathUtils.clamp(atmosphere.backdropRgbBlink, 0, 1) * blend;
    let rgbBlinkPulse = 0;
    if (rgbBlinkBlend > 0.002) {
      const hasBeatGrid = frame.bpm !== null || beatTrust >= 0.3;
      const gridBlink = hasBeatGrid
        ? Math.pow(0.5 + 0.5 * Math.cos(frame.beatPhase * Math.PI * 2), 1.5) *
          Math.max(0.4, beatTrust)
        : 0;
      rgbBlinkPulse = THREE.MathUtils.clamp(Math.max(gridBlink, beatPulse), 0, 1);
      this.sampleBackdropRgbColor(this.audioBackdropRgbPhase, this.audioBackdropRgbColor);
    }

    // 1. Ambient & Hemisphere channel
    const ambientCfg = this.audioProfile.channels.ambient;
    const ambientDepthLift = THREE.MathUtils.clamp((1 - this.ambientBassMul) * 2, 0, 1);
    const ambientBreathMode = this.getAmbientBreathMode();
    if (this.ambientEnabled && ambientCfg.enabled) {
      // Êm dịu / Linh hoạt use the slow smoothed breathing multiplier (never the
      // sharp beat pulse). Default & custom profiles keep the original response.
      const bassAmbientScale =
        ambientBreathMode !== null
          ? THREE.MathUtils.lerp(1, this.audioAmbientMul, blend)
          : THREE.MathUtils.lerp(1, this.ambientBassMul, blend);
      this.ambientLight.intensity *= bassAmbientScale;
      this.hemisphereLight.intensity *= bassAmbientScale;
      if (this.level === 'dark') {
        this.ambientLight.intensity = Math.min(this.ambientLight.intensity, 0.045);
        this.hemisphereLight.intensity = Math.min(this.hemisphereLight.intensity, 0.045);
      }
    }

    // 2. Lantern PointLight channel
    const lanternCfg = this.audioProfile.channels.lantern;
    if (lanternCfg.enabled && this.lanternPointLight.intensity > 0.001) {
      const sig = this.getAudioSignalById('lantern');
      const phaseMul = this.getPhaseMultiplier('lantern', frame.phase);
      const zcrFlicker =
        (0.5 + 0.5 * Math.sin(elapsedSeconds * 23.7 + 1.7)) * zcrSparkle * 0.16;
      const organicFlicker = 1 + Math.sin(elapsedSeconds * 7.5) * 0.05 + zcrFlicker;
      const rawScale =
        THREE.MathUtils.lerp(lanternCfg.minLevel, lanternCfg.maxLevel, sig) *
          phaseMul *
          organicFlicker +
        beatPulse * lanternCfg.beatFlash * 0.5 +
        peakAccent * 0.16;
      const limitedScale = THREE.MathUtils.lerp(1, this.softLimit(rawScale, limiter * 1.18), blend);
      this.lanternPointLight.intensity *= limitedScale;
      const centroidMix = Math.abs(centroid - 0.5) * 2 * atmosphere.centroidColor;
      if (lanternCfg.colorShift > 0.005 || centroidMix > 0.005) {
        this.audioTempColor.copy(this.audioWarmColor).lerp(this.audioCoolColor, centroid);
        this.lanternPointLight.color.lerp(
          this.audioTempColor,
          Math.min(0.45, (lanternCfg.colorShift * sig * 0.85 + centroidMix * 0.38) * blend)
        );
      }
    }

    // 3. Global Exposure, Fog & ambient colour sway
    if (ambientBreathMode !== null) {
      const tune =
        ambientBreathMode === 'soft' ? AMBIENT_BREATH_TUNING.soft : AMBIENT_BREATH_TUNING.flex;
      const breathWave = Math.sin(this.audioAmbientBreathPhase);
      const depthNorm = THREE.MathUtils.clamp(
        (1 - this.audioAmbientMul) / tune.maxBassDrop,
        0,
        1
      );
      const liftNorm = THREE.MathUtils.clamp(
        (this.audioAmbientMul - 1) / (tune.melodyLift + tune.breathWaveAmp),
        0,
        1
      );

      // Exposure rides the same slow breath (no per-beat gain jumps).
      const exposureMul =
        1 + (this.audioAmbientMul - 1) * 0.34 * blend + tune.exposureBreath * breathWave * blend;
      this.renderer.toneMappingExposure = THREE.MathUtils.clamp(
        this.renderer.toneMappingExposure * exposureMul,
        0.35,
        1.35
      );

      // Fog breathes with a slight lag so the depth haze feels soft and haloed.
      const fogWave = Math.sin(this.audioAmbientBreathPhase - 0.65);
      const fogMul = THREE.MathUtils.clamp(
        1 +
          tune.fogBreathAmp * fogWave * blend +
          (depthNorm * 0.1 + liftNorm * 0.035) * blend,
        0.85,
        1.22
      );
      this.fog.density *= fogMul;

      // scene.background & fog.color sway hue + brightness at the exact same
      // attack/release pace as AmbientLight / HemisphereLight.
      this.audioAmbientTintColor
        .copy(this.audioCoolColor)
        .lerp(
          this.audioWarmColor,
          THREE.MathUtils.clamp(
            0.5 + (centroid - 0.5) * 0.55 + liftNorm * 0.35 - depthNorm * 0.28,
            0,
            1
          )
        );
      const ambientBrightness = THREE.MathUtils.clamp(
        1 + (this.audioAmbientMul - 1) * 0.55 * blend,
        0.8,
        1.1
      );
      const colorMix = this.audioAmbientColorMix * blend;
      const background = this.scene.background;
      if (background instanceof THREE.Color) {
        this.applyAmbientColorSway(
          background,
          this.audioAmbientTintColor,
          colorMix,
          ambientBrightness
        );
      }
      this.applyAmbientColorSway(
        this.fog.color,
        this.audioAmbientTintColor,
        colorMix,
        ambientBrightness
      );
    } else {
      const exposureFactor =
        this.level === 'dark' ? 0.45 : this.level === 'bright' ? 0.36 : 0.58;
      const exposureCeiling =
        this.level === 'dark' ? 0.78 : this.level === 'bright' ? 1.05 : 1.02;
      const exposureBoost =
        (rms * atmosphere.exposurePulse +
          beatPulse * atmosphere.exposurePulse * 0.4 +
          peakAccent * atmosphere.exposurePulse * 0.2) *
        blend *
        exposureFactor;
      this.renderer.toneMappingExposure = this.softLimit(
        this.renderer.toneMappingExposure + exposureBoost,
        exposureCeiling
      );
      this.fog.density +=
        (mid * 0.0009 * atmosphere.fogBoost +
          rms * 0.0005 * atmosphere.fogBoost +
          ambientDepthLift * 0.0022 * (0.65 + atmosphere.fogBoost * 0.55)) *
        blend;
    }

    const isDefaultMode = this.audioProfile.preset === 'luxuryBright';

    // 4. All SpotLight fixtures:
    //    - 6 Cue fixtures (KEY, FILL, TOP, RIM_L, RIM_R, BACKDROP) are independently gated by cueStates
    //    - 3 Extra background fixtures (corner, columns, lantern) remain stable (only corner has gentle beat flash in Dynamic)
    for (const fixture of this.fixtures) {
      const id = fixture.group as AudioLightId;
      const cfg = this.audioProfile.channels[id];
      const cueKey = FIXTURE_ID_TO_CUE_KEY[fixture.id];
      const cueState = cueKey ? this.cueStates[cueKey] : null;
      const cueGate = cueState ? THREE.MathUtils.lerp(1, cueState.currentInt, blend) : 1;

      if (!cfg || !cfg.enabled) {
        if (cueState) {
          if (fixture.group === 'backdrop') {
            fixture.light.power *= cueGate;
            if (this.backdropModel) {
              this.updateBackdropFixtureModel(
                fixture,
                this.backdropModel,
                fixture.light.visible && cueGate > 0.008
              );
            }
          } else {
            fixture.light.intensity *= cueGate;
          }
          const alive = fixture.light.visible && cueGate > 0.008;
          fixture.light.visible = alive;
          if (!alive) {
            fixture.beamMaterial.opacity = 0;
            fixture.beam.visible = false;
            if (fixture.sourceGlowMaterial && fixture.sourceGlow) {
              fixture.sourceGlowMaterial.opacity = 0;
              fixture.sourceGlow.visible = false;
            }
            if (fixture.rimFlareMaterial && fixture.rimFlare) {
              fixture.rimFlareMaterial.opacity = 0;
              fixture.rimFlare.visible = false;
            }
            if (fixture.backdropHaloMaterial && fixture.backdropHalo) {
              fixture.backdropHaloMaterial.opacity = 0;
              fixture.backdropHalo.visible = false;
            }
          }
        }
        continue;
      }

      const sig = cueKey ? this.cueSignalLevels[cueKey] : this.getAudioSignalById(id);
      const isCornerFixture = fixture.group === 'corner';
      const isStableExtraFixture = fixture.group === 'columns';
      const isDynamicMode = this.audioProfile.preset === 'stageGroove';
      const phaseMul = isStableExtraFixture ? 1 : this.getPhaseMultiplier(id, frame.phase);

      // Curated video-matched beat-flash choreography in Linh hoạt (stageGroove):
      // KEY, corner, stereo-alternated RIM_L/RIM_R (dual on Drop), and subtle BACKDROP bloom
      let flashGain = 0;
      if (!isStableExtraFixture && beatPulse > 0.002 && cfg.beatFlash > 0.001) {
        if (isDynamicMode) {
          if (isCornerFixture) {
            flashGain = Math.max(0.32, cfg.beatFlash) * 0.82;
          } else if (cueKey === 'KEY') {
            flashGain = cfg.beatFlash * 0.85;
          } else if (cueKey === 'RIM_L' || cueKey === 'RIM_R') {
            const isDropPunch = frame.phase === 'drop' || this.smoothVol >= 0.72;
            const stereoWeight = isDropPunch
              ? 1
              : (cueKey === 'RIM_L') === (frame.beatCount % 2 === 0)
                ? 1
                : 0.28;
            flashGain = cfg.beatFlash * 0.9 * stereoWeight;
          } else if (cueKey === 'BACKDROP') {
            flashGain = cfg.beatFlash * 0.72;
          } else {
            flashGain = cfg.beatFlash * 0.5;
          }
        } else {
          flashGain = cfg.beatFlash * 0.5;
        }
      }
      const fixtureBeatPulse = beatPulse * flashGain;
      const isAccentFixture =
        fixture.group === 'rim' ||
        fixture.group === 'top' ||
        fixture.group === 'corner' ||
        fixture.group === 'fill';
      // Peak -> short, controlled accent only (never a full-scene white flash).
      const accentBoost = isAccentFixture
        ? peakAccent *
          (fixture.group === 'rim'
            ? 0.34
            : fixture.group === 'corner'
              ? 0.3
              : fixture.group === 'top'
                ? 0.24
                : 0.18) *
          (0.35 + sig * 0.65)
        : 0;
      // ZCR -> subtle supplementary sparkle on glows/fixtures.
      const fixtureSparkle =
        (0.5 + 0.5 * Math.sin(elapsedSeconds * 22.4 + fixture.phase * 4.3)) * zcrSparkle;
      const rawScale =
        THREE.MathUtils.lerp(cfg.minLevel, cfg.maxLevel, sig) * phaseMul +
        fixtureBeatPulse +
        accentBoost;
      const limitedScale = this.softLimit(rawScale, limiter);
      const audioModScale = THREE.MathUtils.lerp(1, limitedScale, blend);

      // Apply the 4 universal cross-mode frequency/beat rules cleanly
      let finalScale = audioModScale * cueGate;
      if (isStableExtraFixture) {
        // Rule 2 (Columns): synchronized to Mid %, leading Key Light by ~130ms-280ms
        const colMidMul = THREE.MathUtils.lerp(0.62, 1.38, this.midColumnFollow);
        finalScale = THREE.MathUtils.lerp(1, this.softLimit(colMidMul, limiter * 1.15), blend);
      } else if (fixture.group === 'key') {
        // Rule 2 (Key): synchronized to Mid %, trailing Columns by ~130ms-280ms
        const keyMidMul = THREE.MathUtils.lerp(0.72, 1.28, this.midKeyFollow);
        const keyStaggered = THREE.MathUtils.lerp(limitedScale, limitedScale * 0.52 + keyMidMul * 0.48, 0.75);
        finalScale = THREE.MathUtils.lerp(1, this.softLimit(keyStaggered, limiter * 1.12), blend) * cueGate;
      } else if (isCornerFixture) {
        // Rule 4 (Left Corner): Beat -> ±25% smooth Ease-Out Cubic envelope, never > 125% or 0%
        finalScale = THREE.MathUtils.clamp(
          THREE.MathUtils.lerp(1, this.cornerBeatMul, blend),
          0.75,
          1.25
        );
      }

      // Rule 3 (Backdrop): Bass -> very slow Penumbra & Distance-to-Wall sync (1/d² physical falloff)
      if (fixture.group === 'backdrop') {
        const baseDist = THREE.MathUtils.clamp(this.targetBackdropZ - BACKDROP_WALL_Z, 1.5, 6);
        const smoothedDist = THREE.MathUtils.lerp(baseDist, this.backdropSmoothDistance, blend);
        const distRatio = baseDist / Math.max(1.5, smoothedDist);
        const inverseSquare = THREE.MathUtils.clamp(distRatio * distRatio, 0.48, 1.55);
        fixture.light.position.z = BACKDROP_WALL_Z + smoothedDist;
        finalScale *= THREE.MathUtils.lerp(1, inverseSquare, blend * 0.85);
        if (fixture.light.power > 0.002) {
          fixture.light.power *= finalScale;
        }
      } else if (fixture.light.intensity > 0.002) {
        fixture.light.intensity *= finalScale;
      }

      const isLit = fixture.light.visible && finalScale > 0.008;
      fixture.light.visible = isLit;

      // Dynamic Beam Angle (only meaningful when lit)
      if (isLit && Math.abs(cfg.angleSpread) > 0.002) {
        const baseAngle =
          fixture.group === 'backdrop' ? this.targetBackdropAngle : fixture.specification.angle;
        const angleSignal = fixture.group === 'backdrop' ? this.backdropBassSlow : sig;
        const targetAngle = THREE.MathUtils.clamp(
          baseAngle + cfg.angleSpread * (angleSignal * 0.85 + fixtureBeatPulse * 0.45),
          0.16,
          Math.PI / 2.2
        );
        fixture.light.angle = THREE.MathUtils.lerp(fixture.light.angle, targetAngle, blend);
      }

      // Dynamic Edge Softness (Penumbra) — Backdrop strictly uses slow low-pass Bass filter
      // Rolloff subtly adjusts edge softness/texture across the entire rig.
      if (fixture.group === 'backdrop' && isLit) {
        fixture.light.penumbra = THREE.MathUtils.clamp(
          THREE.MathUtils.lerp(this.targetBackdropPenumbra, this.backdropSmoothPenumbra, blend) +
            rolloffSoft * 0.05,
          0.12,
          1
        );
      } else if (
        isLit &&
        (Math.abs(cfg.penumbraShift) > 0.002 || Math.abs(rolloffSoft) > 0.002)
      ) {
        const basePenumbra = fixture.specification.penumbra;
        const targetPenumbra = THREE.MathUtils.clamp(
          basePenumbra + cfg.penumbraShift * sig + rolloffSoft * 0.07,
          0.08,
          1
        );
        fixture.light.penumbra = THREE.MathUtils.lerp(fixture.light.penumbra, targetPenumbra, blend);
      }

      // Dynamic Shadow Blur Radius (VSM shader blur — zero shadow rebuild cost!)
      if (fixture.light.castShadow) {
        const baseRadius = 4.0;
        const blurTarget = THREE.MathUtils.clamp(
          baseRadius * (0.55 + cfg.blurGlow * (0.45 + sig * 0.65)),
          1.2,
          10.0
        );
        fixture.light.shadow.radius = THREE.MathUtils.lerp(
          fixture.light.shadow.radius,
          blurTarget,
          blend
        );

        if (isLit && nowMs - this.audioLastShadowFovUpdate > 140) {
          const desiredFov = THREE.MathUtils.radToDeg(fixture.light.angle * 2);
          if (Math.abs(fixture.light.shadow.camera.fov - desiredFov) > 2.0) {
            fixture.light.shadow.camera.fov = desiredFov;
            fixture.light.shadow.camera.updateProjectionMatrix();
            this.renderer.shadowMap.needsUpdate = true;
            this.audioLastShadowFovUpdate = nowMs;
          }
        }
      }

      // Dynamic Color Shift (isolated strictly to Rim & Backdrop to preserve studio contrast)
      if (
        !isDefaultMode &&
        cfg.colorShift > 0.005 &&
        (fixture.group === 'rim' || fixture.group === 'backdrop')
      ) {
        if (fixture.group === 'rim') {
          const rimMix =
            cueKey === 'RIM_L'
              ? 1 - this.audioColorPhase * 0.45
              : this.audioColorPhase * 0.55 + 0.25;
          this.audioTempColor
            .copy(this.audioAccentColor)
            .lerp(
              rimMix > 0.5 ? this.audioCoolColor : this.audioWarmColor,
              0.42
            );
        } else {
          this.audioTempColor
            .copy(this.audioWarmColor)
            .lerp(this.audioCoolColor, this.audioColorPhase);
        }
        fixture.light.color.lerp(
          this.audioTempColor,
          Math.min(0.68, cfg.colorShift * (0.45 + sig * 0.55) * blend)
        );
      }

      // Spectral centroid -> subtle cool/warm colour-temperature drift across the rig.
      const centroidTempStrength =
        Math.abs(centroid - 0.5) * 2 * atmosphere.centroidColor * blend;
      if (centroidTempStrength > 0.002) {
        this.audioTempColor.copy(this.audioWarmColor).lerp(this.audioCoolColor, centroid);
        const tempBlend =
          centroidTempStrength *
          (0.38 + sig * 0.42) *
          (fixture.group === 'rim' || fixture.group === 'backdrop' ? 0.34 : 0.2) *
          (isStableExtraFixture ? 0.5 : 1);
        fixture.light.color.lerp(this.audioTempColor, Math.min(0.32, tempBlend));
      }

      // Gentle RGB blink on the backdrop wash (đèn hắt phông): soft colour cycle
      // plus a small beat-synced brightness breath. Scaled by the atmosphere slider
      // (0 = off), and applied after the warm/cool shifts so it stays clearly visible.
      let backdropRgbGlowLift = 0;
      if (fixture.group === 'backdrop' && rgbBlinkBlend > 0.002) {
        fixture.light.color.lerp(this.audioBackdropRgbColor, Math.min(0.9, rgbBlinkBlend * 0.92));
        backdropRgbGlowLift = rgbBlinkBlend * 0.22 * rgbBlinkPulse;
        if (isLit) {
          fixture.light.power *= 1 + backdropRgbGlowLift;
        }
      }

      // Gentle off-phase angle variation + soft light-trail blur on secondary lights
      const isSecondaryLight = fixture.group !== 'key';
      let trailBlur = 0;
      if (
        this.audioProfile.preset === 'stageGroove' &&
        isSecondaryLight
      ) {
        const secSpeed =
          fixture.group === 'corner'
            ? 0.24
            : fixture.group === 'backdrop'
              ? 0.18
              : fixture.group === 'columns'
                ? 0.16
                : fixture.group === 'top'
                  ? 0.14
                  : 0.2;
        const driftX = Math.sin(elapsedSeconds * secSpeed + fixture.phase);
        const driftY = Math.cos(elapsedSeconds * secSpeed * 0.72 + fixture.phase);
        const driftAmp =
          fixture.group === 'backdrop'
            ? 0.42
            : fixture.group === 'corner'
              ? 0.34
              : fixture.group === 'rim'
                ? 0.28
                : fixture.group === 'fill'
                  ? 0.26
                  : fixture.group === 'columns'
                    ? 0.22
                    : 0.14;
        const appliedAmp = driftAmp * blend * cueGate;
        fixture.target.position.x += driftX * appliedAmp;
        fixture.target.position.y += driftY * appliedAmp * 0.32;
        // Soft light-trail blur peaks smoothly while the fixture is gliding through center
        trailBlur = Math.abs(Math.cos(elapsedSeconds * secSpeed + fixture.phase)) * blend * cueGate;
        if (isLit) {
          fixture.light.penumbra = THREE.MathUtils.clamp(
            fixture.light.penumbra + trailBlur * 0.12,
            0.08,
            1
          );
        }
      } else if (cfg.aimSweep > 0.005 && fixture.group !== 'columns' && fixture.group !== 'top') {
        const speed = this.audioProfile.preset === 'cinematicContrast' ? 0.09 : 0.08;
        const swayScale = this.audioProfile.preset === 'cinematicContrast' ? 0.18 : 0.12;
        const amp =
          cfg.aimSweep *
          blend *
          cueGate *
          (fixture.group === 'backdrop' ? 0.48 : 0.3) *
          (0.65 + swayScale);
        const beatSweep =
          beatPhaseWave *
          blend *
          cueGate *
          cfg.aimSweep *
          (fixture.group === 'backdrop' ? 0.36 : 0.24);
        fixture.target.position.x +=
          Math.sin(elapsedSeconds * speed + fixture.phase) * amp + beatSweep;
        fixture.target.position.y +=
          Math.cos(elapsedSeconds * speed * 0.7 + fixture.phase) * amp * 0.3;
      }

      // Keep Backdrop barn-door stand, beam cone, halo, lens emissive & glow strictly synced to Z distance and cueGate
      if (fixture.group === 'backdrop') {
        const updatedDist = fixture.light.position.distanceTo(fixture.target.position);
        const updatedWidth = Math.max(0.85, updatedDist * 2 * Math.tan(fixture.light.angle));
        fixture.root.position.copy(fixture.light.position).lerp(fixture.target.position, 0.5);
        fixture.beam.scale.set(updatedWidth, updatedDist * 1.12, 1);
        if (fixture.backdropHalo) {
          const haloDiameter = Math.max(0.7, updatedWidth * 0.72);
          fixture.backdropHalo.scale.set(haloDiameter, haloDiameter * 0.72, 1);
        }
        if (this.backdropModel) {
          this.updateBackdropFixtureModel(fixture, this.backdropModel, isLit);
        }
      }

      // Strict VFX Coupling: beam, glow, rim flare & halo ALL scale proportionally to currentInt (cueGate),
      // fixtureBeatPulse, Bass ambient halation lift & soft light-trail blur
      const beamScaleBoost =
        (1 +
          atmosphere.beamBoost *
            (0.38 + sig * 0.8 + fixtureBeatPulse * 0.55) *
            blend) *
        (1 +
          rolloffSoft * 0.09 * blend +
          fixtureSparkle * 0.12 +
          backdropRgbGlowLift * 0.55);
      const beamCap = this.level === 'bright' ? 0.1 : this.level === 'medium' ? 0.22 : 0.26;
      if (fixture.beam.visible) {
        if (!isLit) {
          fixture.beamMaterial.opacity = 0;
          fixture.beam.visible = false;
        } else {
          fixture.beamMaterial.color.copy(fixture.light.color);
          fixture.beamMaterial.opacity = Math.min(
            beamCap,
            fixture.beamMaterial.opacity *
              finalScale *
              beamScaleBoost *
              (1 - trailBlur * 0.12) *
              (1 + fixtureSparkle * 0.3 + rolloffSoft * 0.06)
          );
          fixture.beam.visible = fixture.beamMaterial.opacity > 0.002;
          fixture.beam.scale.x *=
            1 +
            (cfg.blurGlow - 0.5) * 0.14 * blend +
            trailBlur * 0.26 +
            ambientDepthLift * 0.1 * blend +
            rolloffSoft * 0.08 * blend +
            fixtureSparkle * 0.06;
        }
      }

      const glowBoost =
        0.58 +
        cfg.blurGlow * (0.4 + sig * 0.5 + fixtureBeatPulse * 0.45 + trailBlur * 0.18) +
        ambientDepthLift * 0.14 * blend +
        fixtureSparkle * 0.42 +
        accentBoost * 0.24 +
        backdropRgbGlowLift;
      if (fixture.sourceGlowMaterial && fixture.sourceGlow) {
        if (!isLit) {
          fixture.sourceGlowMaterial.opacity = 0;
          fixture.sourceGlow.visible = false;
        } else if (fixture.sourceGlow.visible) {
          fixture.sourceGlowMaterial.color.copy(fixture.light.color);
          fixture.sourceGlowMaterial.opacity = Math.min(
            0.26,
            fixture.sourceGlowMaterial.opacity * finalScale * glowBoost
          );
          fixture.sourceGlow.visible = fixture.sourceGlowMaterial.opacity > 0.002;
          const s =
            1 +
            Math.max(0, cfg.blurGlow - 0.5) * 0.4 * blend +
            trailBlur * 0.22 +
            ambientDepthLift * 0.12 * blend;
          fixture.sourceGlow.scale.multiplyScalar(s);
        }
      }
      if (fixture.rimFlareMaterial && fixture.rimFlare) {
        if (!isLit) {
          fixture.rimFlareMaterial.opacity = 0;
          fixture.rimFlare.visible = false;
        } else if (fixture.rimFlare.visible) {
          fixture.rimFlareMaterial.color.copy(fixture.light.color);
          fixture.rimFlareMaterial.opacity = Math.min(
            0.3,
            fixture.rimFlareMaterial.opacity * finalScale * glowBoost
          );
          fixture.rimFlare.visible = fixture.rimFlareMaterial.opacity > 0.002;
          const s =
            1 +
            Math.max(0, cfg.blurGlow - 0.5) * 0.5 * blend +
            trailBlur * 0.24 +
            ambientDepthLift * 0.1 * blend +
            fixtureSparkle * 0.16;
          fixture.rimFlare.scale.x *= s;
          fixture.rimFlare.scale.y *=
            1 + Math.max(0, cfg.blurGlow - 0.5) * 0.3 * blend + trailBlur * 0.18;
        }
      }
      if (fixture.backdropHaloMaterial && fixture.backdropHalo) {
        if (!isLit) {
          fixture.backdropHaloMaterial.opacity = 0;
          fixture.backdropHalo.visible = false;
        } else if (fixture.backdropHalo.visible) {
          fixture.backdropHaloMaterial.color.copy(fixture.light.color);
          fixture.backdropHaloMaterial.opacity = Math.min(
            0.28,
            fixture.backdropHaloMaterial.opacity * finalScale * glowBoost
          );
          fixture.backdropHalo.visible = fixture.backdropHaloMaterial.opacity > 0.002;
          const s =
            1 +
            Math.max(0, cfg.blurGlow - 0.5) * 0.35 * blend +
            trailBlur * 0.2 +
            ambientDepthLift * 0.14 * blend;
          fixture.backdropHalo.scale.multiplyScalar(s);
        }
      }
    }

    if (this.dustMaterial && this.dustPoints?.visible) {
      const keyGate = THREE.MathUtils.lerp(1, this.cueStates.KEY.currentInt, blend);
      const dustScale = THREE.MathUtils.lerp(
        1,
        (0.5 + this.cueSignalLevels.KEY * 0.9 + atmosphere.beamBoost * 0.35) * keyGate,
        blend
      );
      this.dustMaterial.opacity = Math.min(0.55, this.dustMaterial.opacity * dustScale);
      this.dustPoints.visible = this.dustMaterial.opacity > 0.002;
    }
  }

  private applyTransitionFrame(progress: number, elapsedSeconds: number) {
    this.ambientLight.intensity = THREE.MathUtils.lerp(
      this.startAmbient,
      this.targetAmbient,
      progress
    );
    this.ambientLight.color.setHex(0xffffff);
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
    this.lanternPointLight.color.setHex(0xff9933);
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
        fixture.light.angle = fixture.specification.angle;
        fixture.light.penumbra = fixture.specification.penumbra;
        if (fixture.light.castShadow) {
          fixture.light.shadow.radius = 4;
        }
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
      ? THREE.MathUtils.clamp(
          this.audioFrame.treble *
            this.audioSensitivity *
            this.getBandResponse('treble'),
          0,
          1
        ) * this.audioBlend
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
    this.sharedScatteringConeGeo.dispose();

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
