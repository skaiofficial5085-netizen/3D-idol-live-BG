import * as THREE from 'three';
import {
  AudioAnalysisFrame,
  AudioBandSource,
  AudioLightId,
  AudioSyncProfile,
  LightLevel,
  LightingVibe,
  LuxuryStudioState,
  RedLookId,
} from '../types';
import { AUDIO_LIGHT_IDS, createDefaultAudioProfile } from '../audio/audioPresets';
import { createSoftGlowTexture } from './proceduralTextures';
import {
  RED_STUDIO_LIGHT_RIG_POSITION,
  RED_STUDIO_WALL_Z,
  RedStudioSceneComponents,
} from './RedStudioScene';
import {
  computeRedAutoContrastConeDrive,
  getRedLookPreset,
  mapRedBackdropDistance,
  RED_AUTO_CONTRAST_MAX_DIM,
  RED_LEFT_BACKDROP_BEAM,
  RED_TRIM_LIMITS,
  RedLookFixtureId,
  RedLookPresetId,
} from './redLightingLooks';

type RedCueKey = 'KEY' | 'FILL' | 'TOP' | 'RIM_L' | 'RIM_R' | 'BACKDROP';

const RED_CUE_KEYS: readonly RedCueKey[] = ['KEY', 'FILL', 'TOP', 'RIM_L', 'RIM_R', 'BACKDROP'];
/** Keep Red shadowing focused: a stable key plus the centre follow-spot. */
const RED_SHADOW_CASTER_FIXTURES: ReadonlySet<RedLookFixtureId> = new Set(['centerSpot']);
const LEFT_BACKDROP_FADE_DURATION_MS = 520;

const RED_FIXTURE_AUDIO_CHANNEL: Record<RedLookFixtureId, AudioLightId> = {
  warmSpot: 'lantern',
  fill: 'fill',
  top: 'top',
  centerSpot: 'top',
  rimL: 'rim',
  rimR: 'rim',
  corner: 'corner',
  woodAccent: 'columns',
  woodRim: 'columns',
  leftBeam: 'backdrop',
};

const RED_CUE_AUDIO_CHANNEL: Record<RedCueKey, AudioLightId> = {
  KEY: 'key',
  FILL: 'fill',
  TOP: 'top',
  RIM_L: 'rim',
  RIM_R: 'rim',
  BACKDROP: 'backdrop',
};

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

// S-WORLD 001 Cue Sequences: strongly favor dramatic rim + tight overhead cone cuts
const RED_CUE_PRESETS = {
  smoothSequence: [
    { name: 'sw-dual-amber-rim', active: ['RIM_L', 'RIM_R'] },
    { name: 'sw-solo-backdrop', active: ['BACKDROP'] },
    { name: 'sw-key-cone', active: ['KEY', 'BACKDROP'] },
    { name: 'sw-solo-rim-l', active: ['RIM_L'] },
    { name: 'sw-key-rim-r', active: ['KEY', 'RIM_R'] },
    { name: 'sw-solo-key', active: ['KEY'] },
    { name: 'sw-top-rims-cone', active: ['TOP', 'RIM_L', 'RIM_R', 'BACKDROP'] },
    { name: 'sw-solo-rim-r', active: ['RIM_R'] },
  ] as readonly RedCuePreset[],
  dynamicLow: [
    { name: 'sw-low-dual-rim', active: ['RIM_L', 'RIM_R'] },
    { name: 'sw-low-solo-cone', active: ['BACKDROP'] },
    { name: 'sw-low-cone-rim-l', active: ['RIM_L', 'BACKDROP'] },
    { name: 'sw-low-key-rim-r', active: ['KEY', 'RIM_R'] },
    { name: 'sw-low-solo-key', active: ['KEY'] },
    { name: 'sw-low-silhouette-no-cone', active: ['RIM_L', 'RIM_R'] },
  ] as readonly RedCuePreset[],
  chase: [
    { name: 'sw-chase-key-rim-r', active: ['KEY', 'RIM_R'] },
    { name: 'sw-chase-solo-backdrop', active: ['BACKDROP'] },
    { name: 'sw-chase-top-cone', active: ['TOP', 'BACKDROP'] },
    { name: 'sw-chase-rim-l-alone', active: ['RIM_L'] },
    { name: 'sw-chase-fill-rim-r', active: ['FILL', 'RIM_R'] },
  ] as readonly RedCuePreset[],
  fullStage: {
    name: 'sw-full-stage',
    active: ['KEY', 'FILL', 'TOP', 'RIM_L', 'RIM_R', 'BACKDROP'],
  } as RedCuePreset,
};

const DROP_DIM_ROTATION: readonly (readonly RedCueKey[])[] = [
  ['BACKDROP'],
  ['FILL', 'TOP'],
  ['RIM_L'],
  ['FILL', 'KEY'],
  ['BACKDROP', 'TOP'],
  ['TOP', 'RIM_R'],
  ['FILL'],
  ['BACKDROP', 'RIM_R'],
  ['TOP', 'FILL'],
  ['KEY'],
];

// S-WORLD 001 Master dimmer on top of the selected look.
// Looks define the actual stage style; the shared dark/medium/bright buttons
// remain a meaningful manual master dimmer without breaking any look.
const RED_LOOK_LEVEL_SCALE: Record<LightLevel, { light: number; backdrop: number }> = {
  dark: { light: 0.58, backdrop: 0.78 },
  medium: { light: 0.82, backdrop: 0.9 },
  bright: { light: 1, backdrop: 1 },
};

// S-WORLD 001 Signature Hard Amber Rim Color
const HARD_AMBER_RIM_HEX = 0xffbe6b;
const HARD_AMBER_HIGHLIGHT_HEX = 0xffd180;

// S-WORLD 001 Emotional Mood Color Table (Section 3)
const MOOD_PALETTES = {
  idleCrimson: { backdrop: 0x7a2b1c, wash: 0xffe4c4 },
  ancientBlue: { backdrop: 0x2563eb, wash: 0x5b6ee1 },
  ancientViolet: { backdrop: 0x7c3aed, wash: 0x6d5ce7 },
  retroAmber: { backdrop: 0xf97316, wash: 0xf59e0b },
  retroGold: { backdrop: 0xfbbf24, wash: 0xd97706 },
  hiphopPink: { backdrop: 0xdb2777, wash: 0xd946ef },
  hiphopPurple: { backdrop: 0xa855f7, wash: 0xc026d3 },
  climaxCrimson: { backdrop: 0xa94431, wash: 0xffd09a },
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
    float axial = clamp(1.0 - vUv.y, 0.0, 1.0);
    float facing = clamp(abs(dot(normalize(vViewNormal), normalize(vViewDir))), 0.0, 1.0);
    float edgeSoftness = pow(facing, 3.1);
    float nearFade = smoothstep(0.0, 0.22, axial);
    float farFade = pow(clamp(1.0 - axial, 0.0, 1.0), 1.9)
      * (1.0 - smoothstep(0.66, 1.0, axial));
    float shimmer = 0.988 + 0.012 * sin(axial * 4.5 - uTime * 0.5 + uPhase * 3.0);
    float alpha = clamp(edgeSoftness * nearFade * farFade * shimmer * uOpacity, 0.0, 0.12);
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
  id: RedLookFixtureId;
  audioId: AudioLightId;
  cueKey?: RedCueKey;
  group: THREE.Group;
  /** Physical fixture model (housing/softbox/barrel/lens). Hidden when "đèn tàn hình" is on. */
  bodyGroup: THREE.Group;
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
  smoothIntensity: number;
  startColor: THREE.Color;
  targetColor: THREE.Color;
  smoothColor: THREE.Color;
  phase: number;
}

export class RedLightingManager {
  private readonly scene: THREE.Scene;
  private readonly stage: THREE.Group;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly fog: THREE.FogExp2;
  private readonly components: RedStudioSceneComponents;
  private readonly htmlSpot: RedStudioSceneComponents['htmlSpot'] | null;
  private htmlSpotBeamOpacity = 0;
  private htmlSpotGlowOpacity = 0;
  private readonly lightRig = new THREE.Group();
  private readonly glowTexture: THREE.CanvasTexture;
  private readonly sharedConeGeo: THREE.ConeGeometry;

  // Group 5: Ambient / Hemisphere & Group 1: Neutral Key Softbox
  private readonly ambientLight: THREE.AmbientLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly keyLight: THREE.DirectionalLight;

  private readonly fixtures: RedPhysicalFixture[] = [];
  private readonly floorWashSpot: THREE.SpotLight;
  private readonly floorWashTarget = new THREE.Object3D();
  private readonly floorWashAmber = new THREE.Color('#ffb66b');
  private readonly floorWashColor = new THREE.Color();
  private floorWashEnabled = true;
  private readonly referenceWoodSpot: THREE.SpotLight;
  private startReferenceWoodIntensity = 0;
  private targetReferenceWoodIntensity = 0;

  // Group 3: Overhead Tight Backdrop Cone Spot (Barn Doors aimed straight down at S-WORLD 001)
  private readonly backdropRig = new THREE.Group();
  private readonly backdropHead = new THREE.Group();
  /** Physical housing/doors/lens of the overhead cone fixture, hidden in "tàn hình" mode. */
  private readonly backdropBody = new THREE.Group();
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

  // Reusable scratch objects (Zero-GC in animation loop)
  private readonly startBgColor = new THREE.Color(0x62030a);
  private readonly targetBgColor = new THREE.Color(0x62030a);
  private readonly startAmbientColor = new THREE.Color(0xfff5f0);
  private readonly targetAmbientColor = new THREE.Color(0xfff5f0);
  private readonly startKeyColor = new THREE.Color(0xf6f8fc);
  private readonly targetKeyColor = new THREE.Color(0xf6f8fc);
  private readonly startBackdropColor = new THREE.Color(MOOD_PALETTES.idleCrimson.backdrop);
  private readonly targetBackdropColor = new THREE.Color(MOOD_PALETTES.idleCrimson.backdrop);
  private readonly moodBackdropColorA = new THREE.Color();
  private readonly moodBackdropColorB = new THREE.Color();
  private readonly moodWashColor = new THREE.Color();
  private readonly moodTempColor = new THREE.Color();
  private readonly amberRimColor = new THREE.Color(HARD_AMBER_RIM_HEX);
  private readonly amberRimHighlight = new THREE.Color(HARD_AMBER_HIGHLIGHT_HEX);
  private readonly scratchVec = new THREE.Vector3();
  private readonly whiteScratch = new THREE.Color(0xffffff);

  private startAmbient = 0.65;
  private targetAmbient = 0.65;
  private startHemi = 1.25;
  private targetHemi = 1.25;
  private startKey = 1.55;
  private targetKey = 1.55;
  private startExposure = 1.05;
  private targetExposure = 1.05;
  private startEnvIntensity = 0.28;
  private targetEnvIntensity = 0.28;
  private startFogDensity = 0.026;
  private targetFogDensity = 0.026;
  private startBackdropPower = 4.2;
  private targetBackdropPower = 4.2;
  private startBackdropAngle = THREE.MathUtils.degToRad(32);
  private targetBackdropAngle = THREE.MathUtils.degToRad(32);
  private startBackdropPenumbra = 0.52;
  private targetBackdropPenumbra = 0.52;
  private startBackdropDist = 0.95;
  private targetBackdropDist = 0.95;

  private level: LightLevel = 'bright';
  private lastObservedLevel: LightLevel = 'bright';
  private currentVibe: LightingVibe = 'neutral';
  private redLook: RedLookId = 'auto';
  private activeLookId: RedLookPresetId = 'highKeyCrimson';
  private fixturesHidden = true;
  private autoContrastEnabled = true;
  private autoContrastDim = 0;
  private autoContrastAnimating = false;
  private lastAutoLookSwitchMs = 0;
  private lastAutoLookPhase: AudioAnalysisFrame['phase'] = 'intro';
  private readonly tintColor = new THREE.Color();
  private lastPeakDropTriggerId = 0;
  private latestStateSnapshot: LuxuryStudioState | null = null;
  private onPeakDropComplete: (() => void) | null = null;

  // Fast Drop Cut (S-WORLD 001: 220-450ms Cubic Ease-Out blackout drop!)
  private peakDropActive = false;
  private peakDropStartTime = 0;
  private readonly peakDropDurationMs = 340;

  // Silhouette Break Cut (ducks Key Light briefly while keeping Hard Amber Rim + dimmed Cone)
  private silhouetteActive = false;
  private silhouetteStartMs = 0;
  private silhouetteDurationMs = 560;
  private silhouetteMul = 1;
  private lastSilhouetteBeat = -1;

  // Progressive Color Lift (widens cone + lifts Floor/Wood Wash over a phrase)
  private progressiveLift = 0.65;
  private lastPhase: AudioAnalysisFrame['phase'] = 'intro';

  private transitionStartTime = 0;
  private transitionDurationMs = 1500;
  private transitionActive = false;
  private hasInitialized = false;
  private ambientEnabled = true;
  private keyEnabled = true;
  private backdropEnabled = true;
  private leftBeamEnabled = true;
  private shadowsEnabled = true;
  private readonly isSoftwareGl: boolean;
  private showBeams = false;
  private autoCycleOn = false;

  // Audio-reactive & Cue engine state
  private audioProfile: AudioSyncProfile = createDefaultAudioProfile('luxuryBright');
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
    spectralCentroid: 0.5,
    spectralCentroidHz: 1800,
    spectralFlux: 0,
    spectralRolloff: 0.5,
    spectralRolloffHz: 4000,
    zeroCrossingRate: 0.1,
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
  private leftBeamAudioMix = 0;
  private leftBeamAudioMixStart = 0;
  private leftBeamAudioMixTarget = 0;
  private leftBeamAudioMixStartTime = 0;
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
  private backdropSmoothPenumbra = 0.52;
  private backdropSmoothDist = 0.95;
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
  private activeCuePresetName = 'sw-default-base';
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
    this.isSoftwareGl = isSoftwareGl;
    this.htmlSpot = components.htmlSpot ?? null;
    if (this.htmlSpot) {
      // The overhead lamp body is always invisible ("tàng hình model đèn đỉnh"),
      // only its soft beam / glow / lens light remain on stage.
      this.htmlSpot.model.visible = false;
      this.htmlSpot.beam.visible = false;
      this.htmlSpot.glow.visible = false;
    }
    const initialLook = getRedLookPreset('highKeyCrimson');

    this.glowTexture = createSoftGlowTexture();
    // Open cone oriented along +Z (origin at apex)
    this.sharedConeGeo = new THREE.ConeGeometry(1, 1, 28, 1, true);
    this.sharedConeGeo.translate(0, -0.5, 0);
    this.sharedConeGeo.rotateX(-Math.PI / 2);

    // Align the lighting rig with the HTML studio stage (platform sits around
    // z = -5.6..-6.75, back wall around z = -10 after the room projection).
    this.lightRig.position.set(
      RED_STUDIO_LIGHT_RIG_POSITION.x,
      RED_STUDIO_LIGHT_RIG_POSITION.y,
      RED_STUDIO_LIGHT_RIG_POSITION.z
    );
    this.stage.add(this.lightRig);

    this.floorWashSpot = new THREE.SpotLight(
      this.floorWashAmber,
      0,
      10,
      Math.PI / 7,
      0.9,
      1.4
    );
    this.floorWashSpot.position.set(0.08, 4.35, 0.25);
    this.floorWashTarget.position.set(0.08, 0.025, 1.05);
    this.floorWashSpot.target = this.floorWashTarget;
    this.floorWashSpot.visible = false;
    this.lightRig.add(this.floorWashSpot, this.floorWashTarget);

    this.referenceWoodSpot = new THREE.SpotLight(
      '#ffd1a3',
      0,
      12,
      THREE.MathUtils.degToRad(38),
      0.94,
      1.4
    );
    this.referenceWoodSpot.position.set(-2.55, 4.35, 2.4);
    this.referenceWoodSpot.target.position.set(-0.05, 1.15, -0.65);
    this.referenceWoodSpot.target.updateMatrixWorld();
    this.lightRig.add(this.referenceWoodSpot, this.referenceWoodSpot.target);

    // Group 5: Ambient / Hemisphere (controls Open High-Key vs Deep Void Solo contrast)
    this.ambientLight = new THREE.AmbientLight(
      initialLook.ambient.color,
      initialLook.ambient.intensity
    );
    this.hemiLight = new THREE.HemisphereLight(
      initialLook.hemi.sky,
      initialLook.hemi.ground,
      initialLook.hemi.intensity
    );

    // Group 1: Neutral Front Softbox Key Light (5200K-5600K so skin stays clean, never muddy red)
    this.keyLight = new THREE.DirectionalLight(initialLook.key.color, initialLook.key.intensity);
    this.keyLight.position.set(-1.35, 4.45, 2.55);
    this.keyLight.target.position.set(0.08, 1.05, -0.45);
    this.keyLight.castShadow = true;
    const keyShadowSize = isSoftwareGl ? 1024 : 1536;
    this.keyLight.shadow.mapSize.set(keyShadowSize, keyShadowSize);
    Object.assign(this.keyLight.shadow.camera, {
      left: -4.2,
      right: 4.2,
      top: 4.4,
      bottom: -4.2,
      near: 0.5,
      far: 14,
    });
    this.keyLight.shadow.camera.updateProjectionMatrix();
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.028;
    this.keyLight.shadow.radius = 3.5;
    this.lightRig.add(this.ambientLight, this.hemiLight, this.keyLight, this.keyLight.target);

    // Group 1/5 Soft Fill & Overhead Support Fixtures
    this.createFixture({
      id: 'warmSpot',
      audioId: 'lantern',
      pos: [-2.55, 3.65, 1.25],
      target: [0.25, 1.55, -1.75],
      color: initialLook.fixtures.warmSpot.color,
      intensity: initialLook.fixtures.warmSpot.intensity,
      angle: Math.PI / 5.5,
      penumbra: 0.94,
      isSoftbox: false,
      phase: 0.2,
    });
    this.createFixture({
      id: 'fill',
      audioId: 'fill',
      cueKey: 'FILL',
      pos: [2.75, 2.95, 1.65],
      target: [0.05, 1.15, -0.5],
      color: initialLook.fixtures.fill.color,
      intensity: initialLook.fixtures.fill.intensity,
      angle: Math.PI / 4.2,
      penumbra: 0.97,
      isSoftbox: true,
      phase: 1.4,
    });
    this.createFixture({
      id: 'top',
      audioId: 'top',
      cueKey: 'TOP',
      pos: [0.08, 4.35, 0.25],
      target: [0.08, 0.95, -0.55],
      color: initialLook.fixtures.top.color,
      intensity: initialLook.fixtures.top.intensity,
      angle: Math.PI / 4.8,
      penumbra: 0.96,
      isSoftbox: true,
      phase: 2.3,
    });
    // Center-dancer top spot: tight overhead pool on the centre mark in front of
    // the platform (clear of the table geometry), like a follow-spot from the rig.
    // Always adjustable, at every overall intensity level.
    this.createFixture({
      id: 'centerSpot',
      audioId: 'top',
      pos: [0.0, 4.55, 0.72],
      target: [0.0, 1.22, 0.78],
      color: initialLook.fixtures.centerSpot.color,
      intensity: initialLook.fixtures.centerSpot.intensity,
      angle: Math.PI / 11.5,
      penumbra: 0.62,
      isSoftbox: false,
      phase: 5.4,
    });

    // Group 2: Hard Warm/Amber Top-Back Rim Lights (Soul of S-WORLD 001!)
    // Sharper angle & lower penumbra carve unmistakable golden hair/shoulder/wood edges.
    this.createFixture({
      id: 'rimL',
      audioId: 'rim',
      cueKey: 'RIM_L',
      pos: [-2.05, 3.45, -1.62],
      target: [-0.15, 1.15, 0.15],
      color: initialLook.fixtures.rimL.color,
      intensity: initialLook.fixtures.rimL.intensity,
      angle: Math.PI / 6.2,
      penumbra: 0.52,
      isSoftbox: false,
      phase: 3.1,
    });
    this.createFixture({
      id: 'rimR',
      audioId: 'rim',
      cueKey: 'RIM_R',
      pos: [2.25, 3.45, -1.62],
      target: [0.28, 1.15, 0.15],
      color: initialLook.fixtures.rimR.color,
      intensity: initialLook.fixtures.rimR.intensity,
      angle: Math.PI / 6.2,
      penumbra: 0.52,
      isSoftbox: false,
      phase: 4.5,
    });

    // Group 4: Floor and wood accents, kept separate from the main key light.
    //   - corner: foreground wash for the table and petals
    //   - woodAccent: soft wash across the rear scaffolding
    //   - woodRim: warm grazing light for the frame edges
    this.createFixture({
      id: 'corner',
      audioId: 'corner',
      pos: [-2.75, 1.05, 1.15],
      target: [-0.75, components.tableTopY + 0.12, -0.35],
      color: initialLook.fixtures.corner.color,
      intensity: initialLook.fixtures.corner.intensity,
      angle: Math.PI / 4.8,
      penumbra: 0.9,
      isSoftbox: false,
      phase: 0.9,
    });
    this.createFixture({
      id: 'woodAccent',
      audioId: 'columns',
      pos: [1.95, 0.92, 0.95],
      target: [0.18, components.platformTopY + 0.85, -1.35],
      color: initialLook.fixtures.woodAccent.color,
      intensity: initialLook.fixtures.woodAccent.intensity,
      angle: Math.PI / 4.2,
      penumbra: 0.92,
      isSoftbox: false,
      phase: 2.8,
    });
    this.createFixture({
      id: 'woodRim',
      audioId: 'columns',
      pos: [-2.35, 3.15, 0.35],
      target: [-1.05, 2.15, -2.55],
      color: initialLook.fixtures.woodRim.color,
      intensity: initialLook.fixtures.woodRim.intensity,
      angle: Math.PI / 7.5,
      penumbra: 0.7,
      isSoftbox: false,
      phase: 3.4,
    });

    // Group 4b: Greek-style left-corner diagonal spot behind the red wall,
    // following the same cone controls (color, power, angle, penumbra, distance).
    this.createFixture({
      id: 'leftBeam',
      audioId: 'corner',
      pos: [-2.15, 4.55, RED_STUDIO_WALL_Z - RED_LEFT_BACKDROP_BEAM.distance],
      target: [-2.15, 2.15, RED_STUDIO_WALL_Z + 0.04],
      color: RED_LEFT_BACKDROP_BEAM.color,
      intensity: initialLook.fixtures.leftBeam.intensity,
      angle: THREE.MathUtils.degToRad(RED_LEFT_BACKDROP_BEAM.angleDeg),
      penumbra: RED_LEFT_BACKDROP_BEAM.penumbra,
      isSoftbox: false,
      phase: 1.15,
    });

    // Group 3: Overhead Tight Backdrop Cone Spot (Barn Doors aimed directly down at S-WORLD 001)
    const housingMat = new THREE.MeshStandardMaterial({
      color: 0x14171b,
      roughness: 0.36,
      metalness: 0.8,
      envMapIntensity: 0.9,
    });
    // All physical fixture meshes live inside backdropBody so "đèn tàn hình" can hide
    // the whole housing while keeping the SpotLight, volumetric cone, glow and halo.
    this.backdropHead.add(this.backdropBody);
    const mountPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.45, 12), housingMat);
    mountPipe.position.set(0, 0.32, 0);
    this.backdropBody.add(mountPipe);
    this.backdropBody.add(new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.24), housingMat));

    const doorGeoH = new THREE.BoxGeometry(0.28, 0.015, 0.18);
    const doorGeoV = new THREE.BoxGeometry(0.015, 0.24, 0.18);
    const topDoor = new THREE.Mesh(doorGeoH, housingMat);
    topDoor.position.set(0, 0.16, 0.16);
    const botDoor = new THREE.Mesh(doorGeoH, housingMat);
    botDoor.position.set(0, -0.16, 0.16);
    const leftDoor = new THREE.Mesh(doorGeoV, housingMat);
    leftDoor.position.set(-0.17, 0, 0.16);
    const rightDoor = new THREE.Mesh(doorGeoV, housingMat);
    rightDoor.position.set(0.17, 0, 0.16);
    this.backdropDoors.push(topDoor, botDoor, leftDoor, rightDoor);
    this.backdropBody.add(topDoor, botDoor, leftDoor, rightDoor);

    this.backdropLensMat = new THREE.MeshBasicMaterial({
      color: initialLook.backdrop.color,
    });
    const lens = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.22), this.backdropLensMat);
    lens.position.z = 0.125;
    this.backdropBody.add(lens);

    this.backdropGlowMat = new THREE.SpriteMaterial({
      map: this.glowTexture,
      color: initialLook.backdrop.color,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    this.backdropGlowSprite = new THREE.Sprite(this.backdropGlowMat);
    this.backdropGlowSprite.scale.set(1.05, 1.05, 1);
    this.backdropGlowSprite.position.z = 0.18;
    this.backdropHead.add(this.backdropGlowSprite);

    this.backdropConeMat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(initialLook.backdrop.color) },
        uOpacity: { value: 0.065 },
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

    this.backdropTarget.position.set(0.08, 2.22, RED_STUDIO_WALL_Z + 0.04);
    this.backdropSpot = new THREE.SpotLight(
      initialLook.backdrop.color,
      10,
      12,
      THREE.MathUtils.degToRad(initialLook.backdrop.angleDeg),
      initialLook.backdrop.penumbra,
      2.0
    );
    this.backdropSpot.position.set(0, 0, 0.12);
    this.backdropSpot.target = this.backdropTarget;
    this.backdropHead.add(this.backdropSpot);

    this.backdropRig.position.set(0.08, 4.18, RED_STUDIO_WALL_Z + 0.95);
    this.backdropRig.add(this.backdropHead);
    this.backdropHead.lookAt(this.backdropTarget.position);

    // Tight triangular/dome wall halo centered right over S-WORLD 001 lettering
    this.backdropHaloMat = new THREE.SpriteMaterial({
      map: this.glowTexture,
      color: initialLook.backdrop.color,
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    this.backdropHaloSprite = new THREE.Sprite(this.backdropHaloMat);
    this.backdropHaloSprite.position.set(0.08, 2.32, RED_STUDIO_WALL_Z + 0.03);
    this.backdropHaloSprite.scale.set(2.3, 2.0, 1);

    this.lightRig.add(this.backdropRig, this.backdropTarget, this.backdropHaloSprite);
    this.applyFixtureVisibility();
  }

  private createFixture(config: {
    id: RedPhysicalFixture['id'];
    audioId: AudioLightId;
    cueKey?: RedCueKey;
    pos: [number, number, number];
    target: [number, number, number];
    color: string | number;
    intensity: number;
    angle: number;
    penumbra: number;
    isSoftbox: boolean;
    phase: number;
  }) {
    const group = new THREE.Group();
    group.position.set(...config.pos);
    const bodyGroup = new THREE.Group();

    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0x1b2026,
      roughness: 0.35,
      metalness: 0.78,
      envMapIntensity: 0.85,
    });
    const emissiveMat = new THREE.MeshBasicMaterial({ color: config.color });

    if (config.isSoftbox) {
      bodyGroup.add(new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.46, 0.16), bodyMat));
      const face = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.38), emissiveMat);
      face.position.z = 0.085;
      bodyGroup.add(face);
    } else {
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.1, 0.32, 16), bodyMat);
      barrel.rotation.x = Math.PI / 2;
      bodyGroup.add(barrel);
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.132, 16), emissiveMat);
      lens.position.z = 0.165;
      bodyGroup.add(lens);
    }
    group.add(bodyGroup);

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
    glowSprite.scale.set(1.2, 1.2, 1);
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

    if (RED_SHADOW_CASTER_FIXTURES.has(config.id)) {
      const shadowSize = this.isSoftwareGl ? 512 : 1024;
      spot.castShadow = false; // enabled in applyState() when shadowsEnabled is on
      spot.shadow.mapSize.set(shadowSize, shadowSize);
      spot.shadow.camera.near = 0.35;
      spot.shadow.bias = -0.0005;
      spot.shadow.normalBias = 0.03;
      spot.shadow.radius = 3.2;
    }

    group.lookAt(targetObj.position);
    this.lightRig.add(group, targetObj);

    this.fixtures.push({
      id: config.id,
      audioId: config.audioId,
      cueKey: config.cueKey,
      group,
      bodyGroup,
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
      smoothIntensity: config.intensity,
      startColor: new THREE.Color(config.color),
      targetColor: new THREE.Color(config.color),
      smoothColor: new THREE.Color(config.color),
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
      // Ancient / Mystical: Blue-Violet wash + Hard Warm Amber Rim!
      return {
        ambient: 0xdce7ff,
        key: 0xf4f7ff,
        warmSpot: 0x8b5cf6,
        fill: 0xc7d2fe,
        top: 0xeef2ff,
        rim: HARD_AMBER_RIM_HEX,
        corner: 0x818cf8,
        woodAccent: MOOD_PALETTES.ancientBlue.wash,
      };
    }
    if (vibe === 'sunset') {
      // Hip-Hop / Neon Energy: Magenta-Purple wash + crisp neutral key + amber rim
      return {
        ambient: 0xffe4f3,
        key: 0xfaf5ff,
        warmSpot: MOOD_PALETTES.hiphopPink.backdrop,
        fill: 0xe9d5ff,
        top: 0xfdf2f8,
        rim: HARD_AMBER_HIGHLIGHT_HEX,
        corner: MOOD_PALETTES.hiphopPink.wash,
        woodAccent: MOOD_PALETTES.hiphopPurple.wash,
      };
    }
    if (vibe === 'warm') {
      // Retro / Lyrical Ballad: Amber-Orange wood warmth + clean 5400K key
      return {
        ambient: 0xfff0df,
        key: 0xfffaf2,
        warmSpot: MOOD_PALETTES.retroAmber.backdrop,
        fill: 0xfde6c4,
        top: 0xfff7ed,
        rim: HARD_AMBER_HIGHLIGHT_HEX,
        corner: 0xfbbf24,
        woodAccent: MOOD_PALETTES.retroAmber.wash,
      };
    }
    // neutral — Authentic S-WORLD 001 opening Crimson + 5400K clean key + amber rim
    return {
      ambient: 0xfff4f0,
      key: 0xf6f8fc,
      warmSpot: 0xffb86c,
      fill: 0xebeef5,
      top: 0xffffff,
      rim: HARD_AMBER_RIM_HEX,
      corner: 0xffd7ad,
      woodAccent: 0xffcca0,
    };
  }

  private applyFixtureVisibility() {
    const modelsVisible = !this.fixturesHidden;
    for (const f of this.fixtures) {
      f.bodyGroup.visible = modelsVisible;
    }
    this.backdropBody.visible = modelsVisible;
  }

  private isFocusedLook(): boolean {
    return getRedLookPreset(this.activeLookId).focused;
  }

  private getBandResponse(band: 'bass' | 'mid' | 'treble'): number {
    const response = this.audioProfile.atmosphere[`${band}Response`];
    return THREE.MathUtils.clamp(response ?? 1, 0, 2);
  }

  private softLimit(value: number, limit: number): number {
    const safeLimit = Math.max(0.5, limit);
    const kneeStart = safeLimit * 0.82;
    if (value <= kneeStart) return value;
    const excess = value - kneeStart;
    const headroom = Math.max(0.18, safeLimit * 0.32);
    return kneeStart + (excess * headroom) / (excess + headroom);
  }

  private getAudioChannelSignal(id: AudioLightId, frame: AudioAnalysisFrame): number {
    const config = this.audioProfile.channels[id];
    if (!config?.enabled) return 0;

    const sensitivity = this.audioSensitivity;
    let signal = 0;
    switch (config.band as AudioBandSource) {
      case 'bass':
        signal = frame.bass * sensitivity * 1.65 * this.getBandResponse('bass');
        break;
      case 'mid':
        signal = frame.mid * sensitivity * 1.85 * this.getBandResponse('mid');
        break;
      case 'treble':
        signal = frame.treble * sensitivity * 2.1 * this.getBandResponse('treble');
        break;
      case 'rms':
        signal = frame.rmsEnvelope * sensitivity * 2.25;
        break;
      case 'beat': {
        const trust = 0.55 + 0.45 * THREE.MathUtils.clamp(frame.beatConfidence, 0, 1);
        signal = Math.max(this.audioBeatPulse * 1.15 * trust, frame.beatStrength * 0.72);
        break;
      }
      case 'peak':
        signal = Math.max(frame.peakTransient, frame.peakHold * 0.28) * sensitivity * 1.9;
        break;
      case 'flux':
        signal = (frame.spectralFlux * 0.62 + frame.onsetStrength * 0.38) * sensitivity * 2.05;
        break;
      case 'centroid':
        signal = frame.spectralCentroid * sensitivity * 1.55;
        break;
      case 'rolloff':
        signal = frame.spectralRolloff * sensitivity * 1.6;
        break;
      case 'zcr':
        signal = frame.zeroCrossingRate * sensitivity * 1.85;
        break;
    }
    return THREE.MathUtils.clamp(signal, 0, 1);
  }

  private applyLevelTargets(state: LuxuryStudioState, level: LightLevel) {
    const look = getRedLookPreset(this.activeLookId);
    const vibe = this.getVibeColors(state.vibe);
    const levelScale = RED_LOOK_LEVEL_SCALE[level];
    const lightScale = levelScale.light;
    const keyTrim = THREE.MathUtils.clamp(state.redKeyTrim ?? 1, 0.2, 1.8);
    const ambientTrim = THREE.MathUtils.clamp(state.redAmbientTrim ?? 1, 0.2, 1.8);
    const fogTrim = THREE.MathUtils.clamp(state.redFogTrim ?? 1, 0.4, 2.2);
    const exposureTrim = THREE.MathUtils.clamp(
      state.redExposureTrim ?? 1,
      RED_TRIM_LIMITS.exposure.min,
      RED_TRIM_LIMITS.exposure.max
    );

    this.currentVibe = state.vibe;
    this.targetBgColor.set(look.background);
    this.targetAmbientColor.set(look.ambient.color);
    this.targetKeyColor.set(look.key.color);

    this.hemiLight.color.set(look.hemi.sky);
    this.hemiLight.groundColor.set(look.hemi.ground);

    this.targetAmbient = state.ambientLightOn
      ? look.ambient.intensity * lightScale * ambientTrim
      : 0;
    this.targetHemi = state.ambientLightOn ? look.hemi.intensity * lightScale * ambientTrim : 0;
    this.targetKey = state.keyLightOn ? look.key.intensity * lightScale * keyTrim : 0;
    this.targetReferenceWoodIntensity =
      this.activeLookId === 'highKeyCrimson' ? 0.8 * lightScale * keyTrim : 0;
    const exposureLevelScale = level === 'dark' ? 0.92 : level === 'medium' ? 0.96 : 1;
    this.targetExposure = look.exposure * exposureLevelScale * exposureTrim;
    this.targetEnvIntensity = state.ambientLightOn ? look.envIntensity * ambientTrim : 0.02;
    this.targetFogDensity = look.fogDensity * fogTrim;

    // Backdrop cone: Auto uses the active look's cone preset; a manual look uses the
    // user's live backdrop controls (the UI pre-fills them from the look on selection).
    const useLookBackdrop = this.redLook === 'auto' && !state.redConeManual;
    const bdPowerLumens = useLookBackdrop
      ? look.backdrop.powerLumens
      : state.backdropPowerLumens;
    const bdAngleDeg = useLookBackdrop
      ? look.backdrop.angleDeg
      : THREE.MathUtils.radToDeg(state.backdropBeamAngle);
    const bdPenumbra = useLookBackdrop ? look.backdrop.penumbra : state.backdropPenumbra;
    const bdDistance = useLookBackdrop ? look.backdrop.distance : state.backdropDistance;
    const bdColor = useLookBackdrop ? look.backdrop.color : state.backdropColor;

    const normalizedPower = THREE.MathUtils.clamp(bdPowerLumens / 100, 0, 12);
    this.targetBackdropPower =
      state.backdropLightOn && bdPowerLumens > 1
        ? Math.max(0.8, normalizedPower * 1.45) * levelScale.backdrop
        : 0;
    this.targetBackdropColor.set(bdColor);
    this.targetBackdropAngle = THREE.MathUtils.degToRad(
      THREE.MathUtils.clamp(bdAngleDeg, 20, 62)
    );
    this.targetBackdropPenumbra = THREE.MathUtils.clamp(bdPenumbra, 0.15, 0.95);
    this.targetBackdropDist = mapRedBackdropDistance(bdDistance);

    const enabled: Record<RedLookFixtureId, boolean> = {
      warmSpot: state.lanternLightOn,
      fill: state.fillLightOn,
      top: state.topLightOn,
      centerSpot: state.redCenterSpotOn !== false,
      rimL: state.rimLightOn,
      rimR: state.rimLightOn,
      corner: state.leftCornerLightOn,
      woodAccent: state.columnLightsOn,
      woodRim: state.woodRimOn,
      leftBeam: state.redLeftBeamOn !== false,
    };
    const washTintByFixture: Partial<Record<RedLookFixtureId, number>> = {
      warmSpot: vibe.warmSpot,
      fill: vibe.fill,
      top: vibe.top,
      corner: vibe.corner,
      woodAccent: vibe.woodAccent,
    };
    const gains = state.redFixtureGains;
    const tints = state.redFixtureTints;

    for (const f of this.fixtures) {
      const preset = look.fixtures[f.id];
      const gain = THREE.MathUtils.clamp(gains?.[f.id] ?? 1, 0, 2);
      f.targetIntensity = enabled[f.id] ? preset.intensity * lightScale * gain : 0;
      const customTint = tints?.[f.id];
      if (customTint && /^#[0-9a-f]{6}$/i.test(customTint)) {
        f.targetColor.set(customTint);
        continue;
      }
      f.targetColor.set(preset.color);
      const tintHex = washTintByFixture[f.id];
      // Vibe stays a subtle wash tint; rim/key keep the exact look palette.
      if (tintHex !== undefined && state.vibe !== 'neutral') {
        this.tintColor.setHex(tintHex);
        f.targetColor.lerp(this.tintColor, 0.22);
      }
    }

    // The diagonal backdrop beam is independent from the overhead cone and
    // keeps its own warm preset, color and switch in every look.
    const leftBeam = this.fixtures.find((f) => f.id === 'leftBeam');
    if (leftBeam) {
      const beamGain = THREE.MathUtils.clamp(gains?.leftBeam ?? 1, 0, 2);
      const normalizedPower = THREE.MathUtils.clamp(
        RED_LEFT_BACKDROP_BEAM.powerLumens / 100,
        0,
        12
      );
      leftBeam.targetIntensity = enabled.leftBeam
        ? Math.max(0.8, normalizedPower * 1.45) * levelScale.backdrop * beamGain
        : 0;
      leftBeam.baseAngle = THREE.MathUtils.degToRad(RED_LEFT_BACKDROP_BEAM.angleDeg);
      leftBeam.basePenumbra = RED_LEFT_BACKDROP_BEAM.penumbra;
      const beamTint = tints?.leftBeam;
      if (beamTint && /^#[0-9a-f]{6}$/i.test(beamTint)) {
        leftBeam.targetColor.set(beamTint);
      } else {
        leftBeam.targetColor.set(RED_LEFT_BACKDROP_BEAM.color);
      }
    }
  }

  private updateLeftBeamAudioMix(nowMs: number) {
    // The diagonal wall beam has its own independent switch and remains usable
    // without music; audio only animates it, never acts as its power switch.
    const target = this.leftBeamEnabled ? 1 : 0;
    const progress = THREE.MathUtils.clamp(
      (nowMs - this.leftBeamAudioMixStartTime) / LEFT_BACKDROP_FADE_DURATION_MS,
      0,
      1
    );
    const easedProgress = progress * progress * (3 - 2 * progress);
    this.leftBeamAudioMix = THREE.MathUtils.lerp(
      this.leftBeamAudioMixStart,
      this.leftBeamAudioMixTarget,
      easedProgress
    );

    if (target !== this.leftBeamAudioMixTarget) {
      this.leftBeamAudioMixStart = this.leftBeamAudioMix;
      this.leftBeamAudioMixTarget = target;
      this.leftBeamAudioMixStartTime = nowMs;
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
    this.startReferenceWoodIntensity = this.referenceWoodSpot.intensity;
    this.startExposure = this.renderer.toneMappingExposure;
    this.startEnvIntensity = this.scene.environmentIntensity;
    this.startFogDensity = this.fog.density;
    this.startBackdropPower = this.targetBackdropPower;
    this.startBackdropAngle = this.backdropSpot.angle;
    this.startBackdropPenumbra = this.backdropSpot.penumbra;
    this.startBackdropDist = this.backdropRig.position.z - RED_STUDIO_WALL_Z;

    for (const f of this.fixtures) {
      f.startIntensity = f.spot.intensity;
      f.startColor.copy(f.spot.color);
    }
  }

  private beginPeakDropDown(state: LuxuryStudioState) {
    // S-WORLD 001 Fast Drop Cut: snap from High-Key Bright → deep Solo Dark in ~340ms Cubic Ease-Out!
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
    // Preserve user fadeDurationMs for beat flashes / chase
    this.transitionDurationMs = THREE.MathUtils.clamp(state.fadeDurationMs, 100, 5000);
    this.transitionActive = true;
    // Reset Progressive Color Lift tight over S-WORLD 001 on Drop Cut
    this.progressiveLift = 0.15;
    this.level = 'bright';
    this.lastObservedLevel = 'bright';
  }

  public applyState(state: LuxuryStudioState) {
    this.latestStateSnapshot = state;
    this.ambientEnabled = state.ambientLightOn;
    this.keyEnabled = state.keyLightOn;
    this.backdropEnabled = state.backdropLightOn;
    this.leftBeamEnabled = state.redLeftBeamOn !== false;
    this.updateLeftBeamAudioMix(performance.now());
    this.shadowsEnabled = state.shadowsEnabled;
    this.showBeams = state.lightBeamsOn;
    this.autoCycleOn = state.autoCycleOn;
    this.fixturesHidden = state.redHideFixtures !== false;
    this.floorWashEnabled = state.redCenterFloorWashOn !== false;
    this.autoContrastEnabled = state.redAutoContrast !== false;
    this.renderer.shadowMap.autoUpdate = true;
    this.renderer.shadowMap.type = THREE.VSMShadowMap;
    this.renderer.shadowMap.enabled = state.shadowsEnabled;
    this.renderer.shadowMap.needsUpdate = true;
    this.keyLight.castShadow = state.shadowsEnabled;
    for (const f of this.fixtures) {
      if (RED_SHADOW_CASTER_FIXTURES.has(f.id)) {
        f.spot.castShadow = state.shadowsEnabled;
      }
    }
    this.applyFixtureVisibility();

    const wasInitialized = this.hasInitialized;
    const lookControlChanged = state.redLook !== this.redLook;
    this.redLook = state.redLook;

    let desiredLook = this.activeLookId;
    if (state.redLook !== 'auto') {
      desiredLook = state.redLook;
    } else if (!this.audioActive || this.audioBlend <= 0.002) {
      // Auto without music rests on the signature High-key Crimson look.
      desiredLook = 'highKeyCrimson';
    }
    const lookChanged = desiredLook !== this.activeLookId;
    if (lookChanged) {
      this.activeLookId = desiredLook;
    }

    if (this.peakDropActive) {
      if (state.level === 'bright') {
        this.transitionDurationMs = THREE.MathUtils.clamp(state.fadeDurationMs, 100, 5000);
        this.applyLevelTargets(state, 'dark');
        this.lastObservedLevel = 'bright';
        return;
      }
      this.peakDropActive = false;
    }

    this.captureTransitionStart();
    const fastDarkCut =
      wasInitialized && state.level === 'dark' && this.lastObservedLevel !== 'dark';
    if (lookControlChanged || lookChanged) {
      this.transitionDurationMs = THREE.MathUtils.clamp(state.fadeDurationMs * 0.72, 650, 1300);
    } else if (fastDarkCut) {
      this.transitionDurationMs = Math.min(900, Math.max(520, state.fadeDurationMs * 0.45));
    } else {
      this.transitionDurationMs = THREE.MathUtils.clamp(state.fadeDurationMs, 100, 5000);
    }

    this.level = state.level;
    this.applyLevelTargets(state, state.level);
    this.transitionStartTime = performance.now();
    this.transitionActive = wasInitialized;
    this.hasInitialized = true;
    this.lastObservedLevel = state.level;
    if (lookChanged) {
      this.lastAutoLookSwitchMs = this.transitionStartTime;
    }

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
        this.progressiveLift = 0.25;
        this.lastSilhouetteBeat = -1;
        this.lastAutoLookSwitchMs = 0;
        this.lastAutoLookPhase = 'intro';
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
    } else {
      this.audioFrameSnapshot.energy = 0;
    }
    this.updateLeftBeamAudioMix(nowMs);
    this.audioSensitivity = THREE.MathUtils.clamp(sensitivity, 0.5, 2.5);
    this.audioSmoothing = THREE.MathUtils.clamp(smoothing, 0, 100);

    if (shouldBeActive && frame?.beat && frame.beatCount !== this.lastAudioBeatCount) {
      this.lastAudioBeatCount = frame.beatCount;
      this.audioBeatPeak =
        (0.55 + frame.beatStrength * 0.45) *
        THREE.MathUtils.clamp(this.audioProfile.atmosphere.beatStrength, 0, 2);
      this.audioBeatStartTime = nowMs;
      this.audioBeatDurationMs = this.getAudioFadeDuration(frame.bpm, fadeDurationMs);
      this.recentBeatTimesMs[this.recentBeatCursor] = nowMs;
      this.recentBeatCursor = (this.recentBeatCursor + 1) % this.recentBeatTimesMs.length;

      // Corner Accent ±25% smooth Attack + Ease-Out Cubic envelope
      const dir = frame.beatCount % 2 === 0 ? 1 : -1;
      const strength = 0.6 + 0.4 * THREE.MathUtils.clamp(frame.beatStrength, 0, 1);
      this.cornerBeatPeakOffset = dir * 0.25 * strength;
      this.cornerBeatPulseStartMs = nowMs;
      this.cornerBeatPulseDurationMs = THREE.MathUtils.clamp(
        this.audioBeatDurationMs * 1.15,
        240,
        1800
      );

      // S-WORLD 001 Silhouette Break Cut: brief reverse-lit break every 16 beats in Linh hoạt
      if (
        this.audioProfile.preset === 'stageGroove' &&
        frame.beatCount > 0 &&
        frame.beatCount !== this.lastSilhouetteBeat &&
        frame.beatCount % 16 === 0 &&
        frame.phase !== 'intro'
      ) {
        this.lastSilhouetteBeat = frame.beatCount;
        this.silhouetteActive = true;
        this.silhouetteStartMs = nowMs;
        this.silhouetteDurationMs = THREE.MathUtils.clamp(
          frame.bpm && frame.bpm > 0 ? (60000 / frame.bpm) * 1.35 : 620,
          420,
          850
        );
      }
    }
  }

  public getAudioChannelLevels(): Record<AudioLightId, number> {
    return this.audioChannelLevels;
  }

  public getBloomPulse(): number {
    const beamFactor =
      this.showBeams || this.isFocusedLook() || this.level === 'dark' ? 0.5 : 0;
    if (this.audioBlend <= 0.002 || !this.audioFrame) return beamFactor * 0.26;
    const rimPeak = Math.max(
      this.cueSignalLevels.RIM_L * this.cueStates.RIM_L.currentInt,
      this.cueSignalLevels.RIM_R * this.cueStates.RIM_R.currentInt
    );
    const sig = (rimPeak + this.cueSignalLevels.BACKDROP * this.cueStates.BACKDROP.currentInt) * 0.5;
    return THREE.MathUtils.clamp(
      beamFactor * 0.24 +
        (sig * 0.36 + this.audioBeatPulse * 0.2 + this.audioFrame.peakTransient * 0.14) *
          this.audioBlend,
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

  private resolveMoodColors(frame: AudioAnalysisFrame) {
    // Keep music-driven color changes within the warm stage palette.
    if (frame.phase === 'drop' || this.smoothVol >= 0.74) {
      this.moodBackdropColorA.setHex(MOOD_PALETTES.climaxCrimson.backdrop);
      this.moodBackdropColorB.setHex(MOOD_PALETTES.climaxCrimson.wash);
      this.moodWashColor.setHex(MOOD_PALETTES.climaxCrimson.wash);
    } else if (this.currentVibe === 'warm' || frame.phase === 'build') {
      this.moodBackdropColorA.setHex(MOOD_PALETTES.retroAmber.backdrop);
      this.moodBackdropColorB.setHex(MOOD_PALETTES.retroGold.backdrop);
      this.moodWashColor.setHex(MOOD_PALETTES.retroAmber.wash);
    } else {
      this.moodBackdropColorA.setHex(MOOD_PALETTES.idleCrimson.backdrop);
      this.moodBackdropColorB.setHex(MOOD_PALETTES.retroAmber.backdrop);
      this.moodWashColor.setHex(MOOD_PALETTES.idleCrimson.wash);
    }
  }

  private transitionToLook(nextLookId: RedLookPresetId, durationMs: number) {
    if (nextLookId === this.activeLookId) return;
    const state = this.latestStateSnapshot;
    if (!state) {
      this.activeLookId = nextLookId;
      return;
    }
    this.captureTransitionStart();
    this.activeLookId = nextLookId;
    this.applyLevelTargets(state, state.level);
    this.transitionStartTime = performance.now();
    this.transitionDurationMs = THREE.MathUtils.clamp(durationMs, 200, 5000);
    this.transitionActive = true;
    this.lastAutoLookSwitchMs = this.transitionStartTime;
    this.lastAutoLookPhase = this.audioFrame?.phase ?? 'intro';
  }

  private updateAutoLook(nowMs: number) {
    if (this.redLook !== 'auto') return;
    if (!this.audioActive || !this.audioFrame || this.audioBlend <= 0.002) {
      this.transitionToLook('highKeyCrimson', 900);
      return;
    }

    const frame = this.audioFrame;
    const phase = frame.phase;
    const energy = THREE.MathUtils.clamp(frame.energy * 0.55 + this.smoothVol * 0.45, 0, 1);
    const revealThreshold = this.activeLookId === 'fullStageReveal' ? 0.58 : 0.78;
    const target: RedLookPresetId =
      phase === 'drop' || energy >= revealThreshold ? 'fullStageReveal' : 'highKeyCrimson';
    const durationMs = 1050;
    const cooldownMs = 1200;

    const phaseChanged = phase !== this.lastAutoLookPhase;
    const cooldownElapsed = nowMs - this.lastAutoLookSwitchMs >= cooldownMs;
    if (target !== this.activeLookId && (cooldownElapsed || phaseChanged)) {
      this.transitionToLook(target, durationMs);
    }
    this.lastAutoLookPhase = phase;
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
      this.progressiveLift = THREE.MathUtils.damp(this.progressiveLift, 0.72, 1.4, deltaSeconds);
      this.silhouetteMul = THREE.MathUtils.damp(this.silhouetteMul, 1, 6, deltaSeconds);
      return;
    }

    const frame = this.audioFrame;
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
      Math.max(frame.energy, frame.rmsEnvelope * this.audioSensitivity * 1.85),
      0,
      1
    );
    this.smoothVol = THREE.MathUtils.damp(
      this.smoothVol,
      energyNorm,
      energyNorm > this.smoothVol ? 7.2 : 3.0,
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

    // Progressive Color Lift: reset tighter when entering a new intro/build phrase, open wide as energy climbs
    if (frame.phase !== this.lastPhase) {
      if (frame.phase === 'intro' || frame.phase === 'build') {
        this.progressiveLift = Math.min(this.progressiveLift, 0.22);
      }
      this.lastPhase = frame.phase;
    }
    const liftTarget = THREE.MathUtils.clamp(
      frame.phase === 'drop' ? 1 : frame.phase === 'groove' ? 0.78 : this.smoothVol * 0.9,
      0.15,
      1
    );
    this.progressiveLift = THREE.MathUtils.damp(
      this.progressiveLift,
      liftTarget,
      liftTarget > this.progressiveLift ? 0.35 : 0.75,
      deltaSeconds
    );

    // Silhouette Break Cut envelope (1 → 0.14 → 1)
    if (this.silhouetteActive) {
      const p = THREE.MathUtils.clamp(
        (nowMs - this.silhouetteStartMs) / Math.max(260, this.silhouetteDurationMs),
        0,
        1
      );
      const duck = p < 0.22 ? cubicEaseOut(p / 0.22) : 1 - cubicEaseInOut((p - 0.22) / 0.78);
      this.silhouetteMul = THREE.MathUtils.lerp(1, 0.14, duck);
      if (p >= 1) {
        this.silhouetteActive = false;
        this.silhouetteMul = 1;
      }
    } else {
      this.silhouetteMul = THREE.MathUtils.damp(this.silhouetteMul, 1, 7.5, deltaSeconds);
    }

    // 1. Ambient follows its selected profile band; bass is the default.
    const ambientSignal = this.getAudioChannelSignal('ambient', frame);
    const ambientTarget = 1 - 0.5 * ambientSignal;
    this.ambientBassMul = THREE.MathUtils.damp(
      this.ambientBassMul,
      ambientTarget,
      (ambientTarget < this.ambientBassMul ? 1.85 : 0.9) * speedScale,
      deltaSeconds
    );

    // 2. Key and wood wash each follow their own configured audio band.
    const columnSignal = this.getAudioChannelSignal('columns', frame);
    const keySignal = this.getAudioChannelSignal('key', frame);
    const colTimeMs = THREE.MathUtils.lerp(360, 130, this.smoothedMusicIntensity);
    const staggerMs = THREE.MathUtils.lerp(280, 130, this.smoothedMusicIntensity);
    const keyTimeMs = colTimeMs + staggerMs;
    this.midColumnFollow = THREE.MathUtils.damp(
      this.midColumnFollow,
      columnSignal,
      (columnSignal > this.midColumnFollow ? 1000 : 720) / colTimeMs,
      deltaSeconds
    );
    this.midKeyFollow = THREE.MathUtils.damp(
      this.midKeyFollow,
      keySignal,
      (keySignal > this.midKeyFollow ? 1000 : 720) / keyTimeMs,
      deltaSeconds
    );

    // 3. Backdrop follows its selected profile band with a slow low-pass.
    const backdropSignal = this.getAudioChannelSignal('backdrop', frame);
    this.backdropBassSlow = THREE.MathUtils.damp(
      this.backdropBassSlow,
      backdropSignal,
      (backdropSignal > this.backdropBassSlow ? 0.85 : 0.45) *
        THREE.MathUtils.lerp(0.7, 1.25, this.smoothedMusicIntensity),
      deltaSeconds
    );
    const slowScale = THREE.MathUtils.lerp(0.72, 1.22, this.smoothedMusicIntensity);
    const rolloffEdge = (frame.spectralRolloff - 0.5) * 0.14;
    this.backdropSmoothPenumbra = THREE.MathUtils.damp(
      this.backdropSmoothPenumbra,
      THREE.MathUtils.clamp(
        this.targetBackdropPenumbra + (this.backdropBassSlow - 0.22) * 0.28 + rolloffEdge,
        0.32,
        0.92
      ),
      0.85 * slowScale,
      deltaSeconds
    );
    this.backdropSmoothDist = THREE.MathUtils.damp(
      this.backdropSmoothDist,
      THREE.MathUtils.clamp(
        this.targetBackdropDist + (this.backdropBassSlow - 0.18) * 0.52,
        0.55,
        2.15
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

    const centroidWeight = THREE.MathUtils.clamp(this.audioProfile.atmosphere.centroidColor, 0, 1);
    const colorBeatPulse = frame.beat
      ? THREE.MathUtils.clamp(this.audioProfile.atmosphere.backdropRgbBlink, 0, 1) * 0.12
      : 0;
    const targetColorPhase = THREE.MathUtils.clamp(
      (this.audioProfile.preset === 'luxuryBright'
        ? frame.spectralCentroid * centroidWeight
        : this.audioProfile.preset === 'cinematicContrast'
          ? Math.floor(frame.beatCount / 8) % 2 === 0
            ? 0.12
            : 0.88
          : Math.floor(frame.beatCount / 4) % 2 === 0
            ? 0
            : 1) + colorBeatPulse,
      0,
      1
    );
    this.audioColorPhase = THREE.MathUtils.damp(
      this.audioColorPhase,
      targetColorPhase,
      this.audioProfile.preset === 'stageGroove' ? 2.8 : 1.15,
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
    const smoothingRate = THREE.MathUtils.mapLinear(this.audioSmoothing, 0, 100, 1.45, 0.55);
    const attack = THREE.MathUtils.clamp(
      this.audioProfile.atmosphere.attackSpeed * 0.02 * smoothingRate * tempoScale * (isSmooth ? 0.7 : isDynamic ? 1.3 : 1),
      0.02,
      0.4
    );
    const release = THREE.MathUtils.clamp(
      this.audioProfile.atmosphere.releaseSpeed * 0.02 * smoothingRate * tempoScale,
      0.01,
      0.3
    );
    const userFadeMs = THREE.MathUtils.clamp(this.transitionDurationMs, 100, 5000);
    const adaptiveFadeMs = userFadeMs * THREE.MathUtils.lerp(1.38, 0.6, this.smoothedMusicIntensity);

    if (isDefault) {
      const extraOpen = THREE.MathUtils.clamp((this.smoothVol - 0.36) / 0.38, 0.22, 1);
      const backdropConfig = this.audioProfile.channels.backdrop;
      const backdropSignal = this.getAudioChannelSignal('backdrop', frame);
      // S-WORLD 001 phrase lighting: the overhead cone retreats deep into the
      // dark on quiet intro/build passages and opens up on groove/drop. The
      // change is gradual (no beat-rate strobing) and Key/Rim stay stable.
      const backdropTarget = !backdropConfig.enabled
        ? 1
        : frame.phase === 'intro'
          ? THREE.MathUtils.lerp(0.035, 0.44, backdropSignal)
          : frame.phase === 'build'
            ? THREE.MathUtils.lerp(0.14, 0.72, backdropSignal)
            : frame.phase === 'drop'
              ? THREE.MathUtils.lerp(0.58, 1, backdropSignal)
              : THREE.MathUtils.lerp(0.24, 0.88, backdropSignal);
      for (const key of RED_CUE_KEYS) {
        const st = this.cueStates[key];
        const isCore = key === 'KEY' || key === 'RIM_L' || key === 'RIM_R';
        st.targetInt = key === 'BACKDROP' ? backdropTarget : isCore ? 1 : extraOpen;
        st.isActive = st.targetInt > 0.02;
        st.fadeDurationMs = 0;
      }
      this.activeCuePresetName = 'sw-default-independent';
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
          : this.smoothVol >= 0.38
            ? 'chase'
            : 'low';
      const tierChanged = tier !== this.lastDynamicTier;
      const firstInit = this.activeCuePresetName === '';
      const newBeat = frame.beatCount > 0 && frame.beatCount !== this.lastCueBeatCount;
      const elapsed = nowMs - this.lastCueSwitchMs;

      if (tier === 'drop') {
        const dropCooldownMs =
          frame.bpm !== null && frame.bpm > 0
            ? THREE.MathUtils.clamp((60000 / frame.bpm) * 4, 1400, 2400)
            : 1900;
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
          const dropFadeMs = Math.max(580, THREE.MathUtils.clamp(dropCooldownMs * 0.56, 680, 1400));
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
            // Let the backdrop cone disappear for selected drop accents while
            // independent key/rim channels continue to carry the stage.
            const dimLevel = isDimmed
              ? key === 'BACKDROP'
                ? 0.018
                : 0.12 + ((rotIdx + i) % 4) * 0.035
              : 1;
            if (Math.abs(st.targetInt - dimLevel) > 0.005 || st.isActive !== !isDimmed) {
              st.fadeFrom = st.currentInt;
              st.targetInt = dimLevel;
              st.isActive = !isDimmed;
              st.fadeStartTime = nowMs;
              st.fadeDurationMs =
                tierChanged && !isDimmed
                  ? THREE.MathUtils.clamp(adaptiveFadeMs * 0.28, 100, 2200)
                  : dropFadeMs;
            }
          }
        }
      } else if (tier === 'chase') {
        if (firstInit || tierChanged || (newBeat && elapsed >= 340)) {
          const seq = RED_CUE_PRESETS.chase;
          this.applyCuePreset(
            seq[this.cueSequenceIndex % seq.length],
            nowMs,
            THREE.MathUtils.clamp(adaptiveFadeMs * 0.36, 100, 3000)
          );
          this.cueSequenceIndex = (this.cueSequenceIndex + 1) % seq.length;
          this.lastDynamicTier = 'chase';
          this.lastCueBeatCount = frame.beatCount;
        }
      } else if (firstInit || tierChanged || (newBeat && frame.beatCount % 4 === 0 && elapsed >= 850)) {
        const seq = RED_CUE_PRESETS.dynamicLow;
        this.applyCuePreset(
          seq[this.cueSequenceIndex % seq.length],
          nowMs,
          THREE.MathUtils.clamp(adaptiveFadeMs * 0.42, 120, 3400)
        );
        this.cueSequenceIndex = (this.cueSequenceIndex + 1) % seq.length;
        this.lastDynamicTier = 'low';
        this.lastCueBeatCount = frame.beatCount;
      }
    }

    const frameScale = Math.max(0.1, deltaSeconds * 60);
    for (const key of RED_CUE_KEYS) {
      const st = this.cueStates[key];
      st.attack = attack;
      st.release = release;
      const channel = RED_CUE_AUDIO_CHANNEL[key];
      const raw = this.getAudioChannelSignal(channel, frame);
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

    // Mirror the live response of every audio channel into the UI meters.
    for (const id of AUDIO_LIGHT_IDS) {
      const config = this.audioProfile.channels[id];
      this.audioChannelLevels[id] =
        config.enabled && frame ? this.getAudioChannelSignal(id, frame) : 0;
    }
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
    this.referenceWoodSpot.intensity = THREE.MathUtils.lerp(
      this.startReferenceWoodIntensity,
      this.targetReferenceWoodIntensity,
      progress
    );
    this.referenceWoodSpot.visible = this.referenceWoodSpot.intensity > 0.002;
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
    this.backdropTarget.position.set(0.08, 2.22, RED_STUDIO_WALL_Z + 0.04);
    this.backdropRig.position.z = RED_STUDIO_WALL_Z + bdDist;
    const dFactor = Math.min(3.2, 2.4 / Math.max(0.32, bdDist * bdDist));
    this.backdropSpot.intensity = this.backdropEnabled ? bdPower * dFactor * 2.8 : 0;
    this.backdropSpot.visible = this.backdropSpot.intensity > 0.002;

    for (const f of this.fixtures) {
      f.spot.intensity = THREE.MathUtils.lerp(f.startIntensity, f.targetIntensity, progress);
      f.spot.color.copy(f.startColor).lerp(f.targetColor, progress);
      f.spot.angle = f.baseAngle;
      f.spot.penumbra = f.basePenumbra;
      f.spot.visible = f.spot.intensity > 0.002;

      const sway = this.autoCycleOn ? 0.08 : 0.028;
      f.group.position.set(
        f.basePos.x,
        f.basePos.y + Math.sin(elapsedSeconds * 0.68 + f.phase) * 0.024,
        f.basePos.z
      );
      f.targetObj.position.set(
        f.baseTarget.x + Math.sin(elapsedSeconds * 0.48 + f.phase) * sway,
        f.baseTarget.y + Math.cos(elapsedSeconds * 0.38 + f.phase) * (sway * 0.45),
        f.baseTarget.z
      );
    }
  }

  private applyAudioOverlayAndVfx(deltaSeconds: number, elapsedSeconds: number) {
    const blend = this.audioBlend;
    const frame = this.audioFrame;
    const isDynamicMode = this.audioProfile.preset === 'stageGroove' && blend > 0.002;
    const beatPulse = this.audioBeatPulse;
    const look = getRedLookPreset(this.activeLookId);
    const focusedLook = look.focused;
    const ambDepthLift =
      blend > 0.002 ? THREE.MathUtils.clamp((1 - this.ambientBassMul) * 2, 0, 1) : 0;

    if (blend > 0.002 && frame) {
      this.resolveMoodColors(frame);
    }

    const atmosphere = this.audioProfile.atmosphere;
    const limiter = THREE.MathUtils.clamp(atmosphere.softLimiter, 0.5, 1.5);

    // 1. Ambient/Hemi channel follows its selected band independently.
    const ambientConfig = this.audioProfile.channels.ambient;
    const ambientBlend = ambientConfig.enabled ? blend : 0;
    if (ambientBlend > 0.002 && frame && this.ambientEnabled) {
      const ambientSignal = this.getAudioChannelSignal('ambient', frame);
      const profileGain = THREE.MathUtils.lerp(
        ambientConfig.minLevel,
        ambientConfig.maxLevel,
        ambientSignal
      );
      const ambMul =
        THREE.MathUtils.lerp(1, this.ambientBassMul, ambientBlend) *
        THREE.MathUtils.lerp(1, profileGain, ambientBlend);
      this.ambientLight.intensity *= ambMul;
      this.hemiLight.intensity *= ambMul;
      this.fog.density += ambDepthLift * 0.005 * ambientBlend * atmosphere.fogBoost;
      this.renderer.toneMappingExposure = Math.min(
        this.targetExposure + 0.035,
        this.renderer.toneMappingExposure +
          (frame.rmsEnvelope * 0.012 + beatPulse * 0.012) *
            atmosphere.exposurePulse *
            24 *
            ambientBlend
      );
    }

    // 2. Key channel is independently enabled and follows its own profile band.
    const keyConfig = this.audioProfile.channels.key;
    const keyBlend = keyConfig.enabled ? blend : 0;
    if (keyBlend > 0.002 && frame && this.keyEnabled) {
      const keySignal = this.getAudioChannelSignal('key', frame);
      const profileGain = THREE.MathUtils.lerp(keyConfig.minLevel, keyConfig.maxLevel, keySignal);
      const staggerGain = THREE.MathUtils.lerp(0.93, 1.07, this.midKeyFollow);
      const keyBeat = beatPulse * keyConfig.beatFlash * atmosphere.beatStrength * 0.32;
      const keyPeak = frame.peakTransient * atmosphere.peakAccent * 0.16;
      const keyLevel = this.softLimit(
        profileGain * staggerGain + keyBeat + keyPeak,
        limiter * 1.05
      );
      const keyGate = THREE.MathUtils.lerp(1, this.cueStates.KEY.currentInt, keyBlend);
      const silMul = THREE.MathUtils.lerp(1, this.silhouetteMul, keyBlend);
      this.keyLight.intensity *= THREE.MathUtils.lerp(1, keyLevel, keyBlend) * keyGate * silMul;
      if (Math.abs(keyConfig.colorShift) > 0.001 && this.audioProfile.preset !== 'luxuryBright' && !focusedLook) {
        this.keyLight.color.lerp(
          this.moodWashColor,
          THREE.MathUtils.clamp(
            keyConfig.colorShift * (0.25 + keySignal * 0.35) * 0.6 * keyBlend,
            0,
            0.35
          )
        );
      }
      // Key softness (penumbra shift / glow) maps onto VSM shadow softness.
      const keySoft = this.softLimit(
        8 * (0.62 + keyConfig.blurGlow * (0.38 + keySignal * 0.5) + Math.abs(keyConfig.penumbraShift) * keySignal),
        10
      );
      this.keyLight.shadow.radius = THREE.MathUtils.lerp(
        this.keyLight.shadow.radius,
        THREE.MathUtils.clamp(keySoft, 2, 10),
        keyBlend
      );
      this.keyLight.visible = this.keyLight.intensity > 0.002;
    }

    // 3. Every fixture is driven only by its own channel configuration:
    //    band, min/max level, beat flash, peak accent, beam angle, penumbra,
    //    colour shift, aim sweep and glow. Cue gating also follows that channel,
    //    so an independent fixture is never forced into the same choreography.
    const progressiveWashMul = THREE.MathUtils.lerp(0.72, 1.12, this.progressiveLift);

    for (const f of this.fixtures) {
      const audioChannel = RED_FIXTURE_AUDIO_CHANNEL[f.id];
      const audioConfig = this.audioProfile.channels[audioChannel];
      const channelBlend = audioConfig.enabled ? blend : 0;
      const sig =
        frame && audioConfig.enabled ? this.getAudioChannelSignal(audioChannel, frame) : 0;
      const cueGate =
        f.cueKey && audioConfig.enabled
          ? THREE.MathUtils.lerp(1, this.cueStates[f.cueKey].currentInt, channelBlend)
          : 1;
      let trailBlur = 0;
      let audioScale = cueGate;

      if (channelBlend > 0.002 && frame) {
        const isRim = f.id === 'rimL' || f.id === 'rimR';
        const isDropPunch = frame.phase === 'drop' || this.smoothVol >= 0.72;
        const rimWeight = isRim
          ? isDropPunch
            ? 1
            : (f.id === 'rimL') === (frame.beatCount % 2 === 0)
              ? 1
              : 0.32
          : 1;

        // Base response comes from the channel's min/max level and selected band.
        let level = THREE.MathUtils.lerp(audioConfig.minLevel, audioConfig.maxLevel, sig);

        // S-WORLD art direction layered on top of the channel response.
        if (f.id === 'woodAccent' || f.id === 'woodRim') {
          level *= progressiveWashMul;
        } else if (f.id === 'corner' && Math.abs(this.cornerBeatMul - 1) > 0.002) {
          level *= THREE.MathUtils.lerp(1, this.cornerBeatMul, 0.55);
        } else if (f.id === 'warmSpot') {
          level *= THREE.MathUtils.lerp(0.95, 1.06, this.smoothVol);
        } else if (f.id === 'leftBeam') {
          // The diagonal wall beam breathes gently and never inherits cone blackouts.
          level = THREE.MathUtils.lerp(1, level, 0.55);
        } else if (f.id === 'centerSpot') {
          // Keep the centre follow-spot controlled, with only a light breath.
          level = THREE.MathUtils.lerp(1, level, 0.55);
        }

        const beatWeight =
          isRim ? 0.9 * rimWeight : f.id === 'centerSpot' || f.id === 'leftBeam' ? 0.35 : 1;
        const beatGain = beatPulse * audioConfig.beatFlash * atmosphere.beatStrength * beatWeight;
        const accentWeight = isRim
          ? 0.34
          : f.id === 'corner'
            ? 0.3
            : f.id === 'top'
              ? 0.24
              : f.id === 'centerSpot' || f.id === 'leftBeam'
                ? 0.12
                : 0.18;
        const peakGain =
          frame.peakTransient * atmosphere.peakAccent * accentWeight * (0.35 + sig * 0.65);
        const limited = this.softLimit(
          level + beatGain + peakGain,
          limiter * (isRim ? 1.06 : f.id === 'corner' ? 1.12 : 1)
        );
        audioScale = THREE.MathUtils.lerp(1, limited, channelBlend) * cueGate;

        // During silhouette cuts the hard amber rims stay crisp and bright.
        if (isRim) {
          audioScale *= THREE.MathUtils.lerp(1, 1.22, (1 - this.silhouetteMul) * channelBlend);
        }

        // Gentle secondary drift + soft light-trail blur in Linh hoạt.
        const driftFixture =
          f.id === 'corner' ||
          f.id === 'woodAccent' ||
          f.id === 'woodRim' ||
          f.id === 'fill' ||
          f.id === 'top' ||
          isRim;
        if (isDynamicMode && driftFixture) {
          const speed =
            f.id === 'corner' ? 0.24 : f.id === 'woodAccent' ? 0.18 : f.id === 'woodRim' ? 0.12 : 0.2;
          const amp = f.id === 'woodRim' ? 0.06 : f.id === 'corner' ? 0.24 : 0.18;
          f.targetObj.position.x +=
            Math.sin(elapsedSeconds * speed + f.phase) * amp * 0.45 * channelBlend * cueGate;
          f.targetObj.position.y +=
            Math.cos(elapsedSeconds * speed * 0.72 + f.phase) *
            amp *
            0.2 *
            channelBlend *
            cueGate;
          trailBlur = Math.abs(Math.cos(elapsedSeconds * speed + f.phase)) * channelBlend * cueGate;
        }
      }

      f.spot.intensity *= audioScale;

      if (f.id === 'leftBeam') {
        f.spot.intensity *= this.leftBeamAudioMix;
      }

      // Channel-driven beam shape, edge softness, colour drift and aim sweep.
      if (channelBlend > 0.002 && frame) {
        if (Math.abs(audioConfig.angleSpread) > 0.001) {
          const angleSignal = THREE.MathUtils.clamp(
            sig * 0.85 + beatPulse * audioConfig.beatFlash * 0.45,
            0,
            1
          );
          f.spot.angle = THREE.MathUtils.clamp(
            f.baseAngle + audioConfig.angleSpread * angleSignal * channelBlend,
            THREE.MathUtils.degToRad(18),
            THREE.MathUtils.degToRad(62)
          );
        }
        const rolloffSoft = (frame.spectralRolloff - 0.5) * atmosphere.rolloffTexture * channelBlend;
        if (Math.abs(audioConfig.penumbraShift) > 0.001 || Math.abs(rolloffSoft) > 0.001) {
          f.spot.penumbra = THREE.MathUtils.clamp(
            f.basePenumbra + audioConfig.penumbraShift * sig * channelBlend + rolloffSoft * 0.075,
            0.18,
            1
          );
        }
        if (audioConfig.aimSweep > 0.001 && f.id !== 'woodAccent' && f.id !== 'woodRim') {
          const speed = this.audioProfile.preset === 'cinematicContrast' ? 0.09 : 0.08;
          const ampScale =
            f.id === 'leftBeam'
              ? 0.48
              : f.id === 'centerSpot'
                ? 0.12
                : f.id === 'corner'
                  ? 0.34
                  : 0.26;
          const sweep = audioConfig.aimSweep * channelBlend * cueGate * ampScale;
          f.targetObj.position.x +=
            Math.sin(elapsedSeconds * speed + f.phase) * sweep +
            Math.sin(elapsedSeconds * 0.7 + f.phase) * sweep * 0.35;
          f.targetObj.position.y +=
            Math.cos(elapsedSeconds * speed * 0.7 + f.phase) * sweep * 0.3;
        }
        if (
          audioConfig.colorShift > 0.001 &&
          this.audioProfile.preset !== 'luxuryBright' &&
          !focusedLook
        ) {
          f.spot.color.lerp(
            this.moodWashColor,
            THREE.MathUtils.clamp(
              audioConfig.colorShift * (0.3 + sig * 0.4) * 0.7 * channelBlend,
              0,
              0.45
            )
          );
        }
      }

      // Low-pass filter intensity/color so every cue, transition and audio pulse
      // lands as a silky, continuous fade instead of a stepped jump.
      const smoothDt = Math.max(0, deltaSeconds);
      f.smoothIntensity = THREE.MathUtils.damp(f.smoothIntensity, f.spot.intensity, 7.5, smoothDt);
      if (smoothDt > 0) {
        f.smoothColor.lerp(f.spot.color, 1 - Math.exp(-7.5 * smoothDt));
      }
      f.spot.intensity = f.smoothIntensity;
      f.spot.color.copy(f.smoothColor);

      f.group.lookAt(f.targetObj.position);
      const isLit = f.spot.intensity > 0.004;
      f.spot.visible = isLit;
      f.emissiveMat.color.copy(f.spot.color);

      const normInt = THREE.MathUtils.clamp(f.spot.intensity / 3.4, 0, 1);
      f.glowMat.color.copy(f.spot.color);
      const glowProfile = THREE.MathUtils.lerp(
        1,
        0.72 + audioConfig.blurGlow * 0.56,
        channelBlend
      );
      const sparkle =
        frame && channelBlend > 0.002
          ? Math.sin(elapsedSeconds * 22.4 + f.phase * 4.3) *
            frame.zeroCrossingRate *
            this.audioProfile.atmosphere.zcrSparkle *
            0.025 *
            channelBlend
          : 0;
      f.glowMat.opacity = isLit
        ? Math.min(
            0.68,
            (0.1 + normInt * 0.45 + sparkle) * cueGate * glowProfile * (1 + ambDepthLift * 0.16)
          )
        : 0;
      const gScale =
        (0.82 + normInt * 0.62 + trailBlur * 0.2 + ambDepthLift * 0.12) * glowProfile;
      f.glowSprite.scale.set(gScale, gScale, 1);

      const isRim = f.id === 'rimL' || f.id === 'rimR';
      const isCenterSpot = f.id === 'centerSpot';
      const isLeftBeam = f.id === 'leftBeam';
      const beamBase = isLeftBeam && (this.showBeams || focusedLook || this.level === 'dark')
        ? 0.105
        : this.showBeams || (isDynamicMode && isLit) || focusedLook || ((isRim || isCenterSpot) && this.level === 'dark')
          ? focusedLook
            ? isCenterSpot
              ? 0.105
              : isRim
                ? 0.078
                : 0.052
            : this.level === 'dark'
              ? isCenterSpot
                ? 0.105
                : isRim
                  ? 0.072
                  : 0.055
              : this.level === 'medium'
                ? 0.036
                : 0.02
          : 0.0;
      const beamAtmosphereGain = frame
        ? 1 + this.audioProfile.atmosphere.beamBoost * channelBlend * 0.22
        : 1;
      const coneOpacity = isLit
        ? beamBase * (0.35 + normInt * 0.9) * cueGate * beamAtmosphereGain
        : 0;
      f.coneMesh.visible = coneOpacity > 0.002;
      f.coneMat.uniforms.uColor.value.copy(f.spot.color);
      f.coneMat.uniforms.uOpacity.value = Math.min(0.13, coneOpacity);
      f.coneMat.uniforms.uTime.value = elapsedSeconds;
      const coneLen = Math.min(4.8, f.group.position.distanceTo(f.targetObj.position) * 1.1);
      const coneRad = Math.tan(f.spot.angle) * coneLen * (0.68 + trailBlur * 0.18);
      f.coneMesh.scale.set(coneRad, coneRad, coneLen);
    }

    const centerSpot = this.fixtures.find((f) => f.id === 'centerSpot');
    const floorIntensity =
      this.floorWashEnabled && centerSpot?.spot.visible
        ? Math.min(2.2, centerSpot.spot.intensity * 0.4)
        : 0;
    this.floorWashSpot.intensity = THREE.MathUtils.damp(
      this.floorWashSpot.intensity,
      floorIntensity,
      3.5,
      Math.max(0, deltaSeconds)
    );
    if (centerSpot) {
      this.floorWashColor.copy(centerSpot.spot.color).lerp(this.floorWashAmber, 0.42);
      this.floorWashSpot.color.copy(this.floorWashColor);
    }
    this.floorWashSpot.visible = this.floorWashSpot.intensity > 0.004;

    // The beam is tied to the centre overhead spot; fade it smoothly in/out.
    if (this.htmlSpot) {
      const centerFixture = this.fixtures.find((f) => f.id === 'centerSpot');
      const centerLit =
        !!centerFixture && centerFixture.spot.visible && centerFixture.spot.intensity > 0.004;
      const centerNorm = centerFixture
        ? THREE.MathUtils.clamp(centerFixture.spot.intensity / 3.2, 0, 1)
        : 0;
      const dt = Math.max(0, deltaSeconds);
      const targetBeamOpacity = centerLit ? 0.045 + centerNorm * 0.095 : 0;
      const targetGlowOpacity = centerLit ? 0.4 + centerNorm * 0.32 : 0;
      this.htmlSpotBeamOpacity = THREE.MathUtils.damp(
        this.htmlSpotBeamOpacity,
        targetBeamOpacity,
        4.5,
        dt
      );
      this.htmlSpotGlowOpacity = THREE.MathUtils.damp(
        this.htmlSpotGlowOpacity,
        targetGlowOpacity,
        5.5,
        dt
      );
      const spotColor = centerFixture ? centerFixture.spot.color : this.backdropSpot.color;
      this.htmlSpot.beamMat.uniforms.uColor.value.copy(spotColor);
      this.htmlSpot.beamMat.uniforms.uOpacity.value = this.htmlSpotBeamOpacity;
      this.htmlSpot.beam.visible = this.htmlSpotBeamOpacity > 0.003;
      this.htmlSpot.glowMat.color.copy(spotColor);
      this.htmlSpot.glowMat.opacity = this.htmlSpotGlowOpacity;
      this.htmlSpot.glow.visible = this.htmlSpotGlowOpacity > 0.004;
      this.htmlSpot.lensMat.color.copy(spotColor).lerp(this.whiteScratch, 0.55);
    }

    // 4. Independent overhead backdrop cone. Its audio channel may dim it to near-black
    // without forcing Key, Rim or the diagonal wall beam to follow.
    const backdropConfig = this.audioProfile.channels.backdrop;
    const backdropBlend = backdropConfig.enabled ? blend : 0;
    const backdropSignal = frame ? this.getAudioChannelSignal('backdrop', frame) : 0;
    const bdCueGate = THREE.MathUtils.lerp(
      1,
      this.cueStates.BACKDROP.currentInt,
      backdropBlend
    );
    if (backdropBlend > 0.002 && frame && this.backdropEnabled) {
      const dist = THREE.MathUtils.lerp(this.targetBackdropDist, this.backdropSmoothDist, backdropBlend);
      this.backdropRig.position.z = RED_STUDIO_WALL_Z + dist;
      const progressiveAngleAdd = THREE.MathUtils.degToRad(
        THREE.MathUtils.lerp(-5, 11, this.progressiveLift)
      );
      this.backdropSpot.angle = THREE.MathUtils.clamp(
        this.targetBackdropAngle +
          progressiveAngleAdd * backdropBlend +
          backdropConfig.angleSpread * backdropSignal * backdropBlend,
        THREE.MathUtils.degToRad(20),
        THREE.MathUtils.degToRad(60)
      );
      this.backdropSpot.penumbra = THREE.MathUtils.clamp(
        THREE.MathUtils.lerp(this.targetBackdropPenumbra, this.backdropSmoothPenumbra, backdropBlend) +
          backdropConfig.penumbraShift * backdropSignal * backdropBlend +
          (frame.spectralRolloff - 0.5) * this.audioProfile.atmosphere.rolloffTexture * 0.08 * backdropBlend,
        0.1,
        1
      );
      if (backdropConfig.aimSweep > 0.001) {
        const sweep = backdropConfig.aimSweep * backdropBlend * bdCueGate * 0.36;
        this.backdropTarget.position.x += Math.sin(elapsedSeconds * 0.08 + 0.7) * sweep;
        this.backdropTarget.position.y +=
          Math.cos(elapsedSeconds * 0.056) * sweep * 0.3;
      }
      const dFactor = Math.min(3.2, 2.4 / Math.max(0.32, dist * dist));
      const baseP = this.targetBackdropPower * dFactor * 2.8;
      const bdBeat = beatPulse * backdropConfig.beatFlash * atmosphere.beatStrength * 0.24;
      const bdSilDim = THREE.MathUtils.lerp(1, 0.72, (1 - this.silhouetteMul) * backdropBlend);
      const configuredPower = THREE.MathUtils.lerp(
        backdropConfig.minLevel,
        backdropConfig.maxLevel,
        backdropSignal
      );
      const silhouetteConeDip = THREE.MathUtils.lerp(1, 0.55, (1 - this.silhouetteMul) * backdropBlend);
      const profilePower = this.softLimit(
        configuredPower + bdBeat,
        limiter * 1.08
      );
      this.backdropSpot.intensity =
        baseP *
        THREE.MathUtils.lerp(1, 0.9 + this.smoothVol * 0.18, backdropBlend) *
        THREE.MathUtils.lerp(1, profilePower, backdropBlend) *
        bdCueGate *
        bdSilDim *
        silhouetteConeDip;

      if (this.audioProfile.preset !== 'luxuryBright' && !focusedLook) {
        this.moodTempColor
          .copy(this.moodBackdropColorA)
          .lerp(this.moodBackdropColorB, this.audioColorPhase);
        this.backdropSpot.color.lerp(
          this.moodTempColor,
          THREE.MathUtils.clamp(backdropConfig.colorShift * (0.3 + backdropSignal * 0.4) * backdropBlend, 0, 0.45)
        );
      }
    }

    const bdAlive = this.backdropEnabled && this.backdropSpot.intensity > 0.004;
    this.backdropSpot.visible = bdAlive;
    this.backdropHead.lookAt(this.backdropTarget.position);

    const doorOpen = THREE.MathUtils.mapLinear(
      this.backdropSpot.angle,
      THREE.MathUtils.degToRad(20),
      THREE.MathUtils.degToRad(62),
      0.08,
      0.48
    );
    this.backdropDoors[0].rotation.x = -doorOpen;
    this.backdropDoors[1].rotation.x = doorOpen;
    this.backdropDoors[2].rotation.y = doorOpen;
    this.backdropDoors[3].rotation.y = -doorOpen;

    this.backdropLensMat.color.copy(this.backdropSpot.color);
    this.backdropGlowMat.color.copy(this.backdropSpot.color);
    this.backdropGlowMat.opacity = bdAlive ? 0.56 * bdCueGate : 0;

    const bdDistVec = this.scratchVec
      .copy(this.backdropTarget.position)
      .sub(this.backdropRig.position);
    const bdLen = Math.max(0.6, bdDistVec.length());
    const bdRad = Math.tan(this.backdropSpot.angle) * bdLen * 0.78;
    // Show the signature volumetric cone in focused looks, Dark mode, Dynamic mode or when Beams is on
    this.backdropConeMesh.visible =
      bdAlive && (this.showBeams || focusedLook || this.level === 'dark' || isDynamicMode);
    this.backdropConeMesh.scale.set(bdRad, bdRad, bdLen * 1.12);
    this.backdropConeMat.uniforms.uColor.value.copy(this.backdropSpot.color);
    const coneBaseOpacity = this.showBeams
      ? Math.max(0.06, look.beamOpacity)
      : focusedLook
        ? look.beamOpacity
        : this.level === 'dark'
          ? Math.max(0.06, look.beamOpacity * 0.85)
          : look.beamOpacity * 0.55;
    this.backdropConeMat.uniforms.uOpacity.value = bdAlive
      ? coneBaseOpacity * bdCueGate
      : 0;
    this.backdropConeMat.uniforms.uTime.value = elapsedSeconds;

    const haloScale = Math.max(1.3, Math.tan(this.backdropSpot.angle) * bdLen * 1.55);
    this.backdropHaloSprite.scale.set(
      haloScale * (1 + ambDepthLift * 0.14),
      haloScale * 0.92,
      1
    );
    this.backdropHaloMat.color.copy(this.backdropSpot.color);
    this.backdropHaloMat.opacity = bdAlive
      ? Math.min(
          0.32,
          (focusedLook ? 0.26 : this.level === 'dark' ? 0.25 : 0.18) *
            bdCueGate *
            (1 + ambDepthLift * 0.18)
        )
      : 0;
    this.backdropHaloSprite.visible = this.backdropHaloMat.opacity > 0.002;

    // 5. Auto Contrast: when the overhead cone is bright, dim ambient/hemi/env
    // proportionally to the live cone intensity to deepen silhouette contrast.
    const liveConeIntensity = this.backdropSpot.visible ? this.backdropSpot.intensity : 0;
    const coneDrive = computeRedAutoContrastConeDrive(liveConeIntensity);
    const targetDim = this.autoContrastEnabled ? coneDrive * RED_AUTO_CONTRAST_MAX_DIM : 0;
    const dimResponse = targetDim > this.autoContrastDim ? 5.5 : 3.2;
    this.autoContrastDim = THREE.MathUtils.damp(
      this.autoContrastDim,
      targetDim,
      dimResponse,
      Math.max(0, deltaSeconds)
    );
    this.autoContrastAnimating = Math.abs(targetDim - this.autoContrastDim) > 0.0008;
    if (this.autoContrastDim > 0.0005) {
      const contrastMul = 1 - this.autoContrastDim;
      this.ambientLight.intensity *= contrastMul;
      this.hemiLight.intensity *= contrastMul;
      this.scene.environmentIntensity *= contrastMul;
      this.ambientLight.visible = this.ambientLight.intensity > 0.002;
      this.hemiLight.visible = this.hemiLight.intensity > 0.002;
    }
  }

  public update(deltaSeconds: number, elapsedSeconds: number): boolean {
    const nowMs = performance.now();
    this.advanceAudioBlend(nowMs);
    if (this.audioBeatPeak > 0.002) {
      const p = THREE.MathUtils.clamp(
        (nowMs - this.audioBeatStartTime) / this.audioBeatDurationMs,
        0,
        1
      );
      this.audioBeatPulse = this.audioBeatPeak * (1 - p) * (1 - p);
      if (p >= 1) this.audioBeatPeak = 0;
    } else {
      this.audioBeatPulse = 0;
    }

    this.updateFrequencyCoordinators(deltaSeconds, nowMs);
    this.updateAutoLook(nowMs);
    this.updateCueEngine(nowMs, deltaSeconds);

    const rawProgress = this.peakDropActive
      ? THREE.MathUtils.clamp((nowMs - this.peakDropStartTime) / this.peakDropDurationMs, 0, 1)
      : this.transitionActive
        ? THREE.MathUtils.clamp((nowMs - this.transitionStartTime) / this.transitionDurationMs, 0, 1)
        : 1;
    const easedProgress = this.peakDropActive
      ? cubicEaseOut(rawProgress)
      : rawProgress * rawProgress * (3 - 2 * rawProgress);

    this.applyTransitionFrame(easedProgress, elapsedSeconds);
    this.applyAudioOverlayAndVfx(deltaSeconds, elapsedSeconds);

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
      this.silhouetteActive ||
      this.transitionActive ||
      this.autoCycleOn ||
      this.showBeams ||
      this.level === 'dark' ||
      this.isFocusedLook() ||
      this.audioBlend > 0.002 ||
      Math.abs(this.audioBlendTarget - this.audioBlend) > 0.002 ||
      this.audioBeatPulse > 0.002 ||
      this.autoContrastAnimating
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
