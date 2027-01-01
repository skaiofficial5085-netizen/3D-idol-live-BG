export type LightingVibe = 'neutral' | 'warm' | 'cool' | 'sunset';
export type LightLevel = 'dark' | 'medium' | 'bright';
export type AccentPalette = 'bluePink' | 'violet' | 'cyan';

export type AudioLightId =
  | 'ambient'
  | 'key'
  | 'corner'
  | 'fill'
  | 'columns'
  | 'top'
  | 'rim'
  | 'backdrop'
  | 'lantern';

export type AudioBandSource =
  | 'bass'
  | 'mid'
  | 'treble'
  | 'rms'
  | 'beat'
  | 'peak'
  | 'flux'
  | 'centroid'
  | 'rolloff'
  | 'zcr';
export type AudioPhase = 'intro' | 'build' | 'groove' | 'drop';
export type AudioPresetId = 'luxuryBright' | 'cinematicContrast' | 'stageGroove' | 'custom';

export interface AudioLightChannelConfig {
  enabled: boolean;
  band: AudioBandSource;
  minLevel: number;
  maxLevel: number;
  angleSpread: number;
  penumbraShift: number;
  blurGlow: number;
  colorShift: number;
  beatFlash: number;
  aimSweep: number;
}

export interface AudioAtmosphereConfig {
  beamBoost: number;
  fogBoost: number;
  exposurePulse: number;
  attackSpeed: number;
  releaseSpeed: number;
  softLimiter: number;
  /** Strength of short accent lights triggered by sharp peak transients. */
  peakAccent: number;
  /** Influence of spectral centroid on colour temperature. */
  centroidColor: number;
  /** Influence of spectral rolloff on beam texture / edge softness. */
  rolloffTexture: number;
  /** Subtle sparkle/flicker amount driven by zero-crossing rate. */
  zcrSparkle: number;
  /**
   * Gentle RGB blink on the backdrop wash (đèn hắt phông): softly cycles
   * red → green → blue and breathes with the beat. 0 = off, 1 = full gentle effect.
   */
  backdropRgbBlink: number;
  /** Global bass-band response multiplier (0..2, 1 = neutral). */
  bassResponse: number;
  /** Global mid-band response multiplier (0..2, 1 = neutral). */
  midResponse: number;
  /** Global treble-band response multiplier (0..2, 1 = neutral). */
  trebleResponse: number;
  /** Global beat accent strength multiplier (0..2, 1 = neutral). */
  beatStrength: number;
}

export interface AudioSyncProfile {
  preset: AudioPresetId;
  autoPhaseEnabled: boolean;
  atmosphere: AudioAtmosphereConfig;
  channels: Record<AudioLightId, AudioLightChannelConfig>;
}

export type StudioTextFontId =
  | 'playfair'
  | 'cinzel'
  | 'cormorant'
  | 'oswald'
  | 'jakarta'
  | 'mono';

export const STUDIO_TEXT_FONT_IDS: readonly StudioTextFontId[] = [
  'playfair',
  'cinzel',
  'cormorant',
  'oswald',
  'jakarta',
  'mono',
];

export const STUDIO_TEXT_FONT_FAMILIES: Record<StudioTextFontId, string> = {
  playfair: '"Playfair Display", Georgia, serif',
  cinzel: '"Cinzel", "Times New Roman", Georgia, serif',
  cormorant: '"Cormorant Garamond", Georgia, serif',
  oswald: '"Oswald", "Arial Narrow", ui-sans-serif, sans-serif',
  jakarta: '"Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif',
  mono: '"JetBrains Mono", ui-monospace, SFMono-Regular, monospace',
};

export interface StudioOverlayText {
  eyebrow: string;
  heading: string;
  font: StudioTextFontId;
  eyebrowSize: number;
  headingSize: number;
  /** Horizontal anchor position on the stage in percent (5..95, 50 = center). */
  posX: number;
  /** Vertical anchor position on the stage in percent (4..92). */
  posY: number;
}

export type StudioOverlayTextMap = Record<StudioSceneId, StudioOverlayText>;

export interface AudioAnalysisFrame {
  /** Raw RMS amplitude of the waveform (0..1). */
  rms: number;
  /** Attack/release smoothed RMS envelope (0..1). */
  rmsEnvelope: number;
  /** Peak sample amplitude of the current frame (0..1). */
  peak: number;
  /** Slowly decaying peak hold (0..1). */
  peakHold: number;
  /** Short transient envelope from sharp peak rises (0..1). */
  peakTransient: number;
  /** Low band energy, approx. 20Hz - 250Hz (0..1). */
  bass: number;
  /** Mid band energy, approx. 250Hz - 4kHz (0..1). */
  mid: number;
  /** High band energy, approx. 4kHz - 16kHz (0..1). */
  treble: number;
  /** Log-normalised spectral centroid (0 = dark, 1 = bright). */
  spectralCentroid: number;
  spectralCentroidHz: number;
  /** Smoothed positive spectral flux (0..1). */
  spectralFlux: number;
  /** 85% energy spectral rolloff position, log-normalised (0..1). */
  spectralRolloff: number;
  spectralRolloffHz: number;
  /** Zero-crossing rate, normalised (0..1). */
  zeroCrossingRate: number;
  /** True on any detected onset (broadband or kick). */
  onset: boolean;
  onsetStrength: number;
  /** True only on a confident, frequency-aware beat event. */
  beat: boolean;
  beatStrength: number;
  /** Live beat/tempo tracking confidence (0..1). */
  beatConfidence: number;
  beatCount: number;
  /** Position inside the current beat window (0..1). */
  beatPhase: number;
  beatIntervalMs: number | null;
  /** Stable BPM estimate, or null when confidence is too low. */
  bpm: number | null;
  bpmConfidence: number;
  energy: number;
  phase: AudioPhase;
  channelLevels?: Record<AudioLightId, number>;
}

export type StudioSceneId = 'greek' | 'redLivestream';

export type RedLookId =
  | 'auto'
  | 'highKeyCrimson'
  | 'blackoutBlueCone'
  | 'amberRimDark'
  | 'magentaBacklight'
  | 'fullStageReveal';

export const RED_LOOK_IDS: readonly RedLookId[] = [
  'auto',
  'highKeyCrimson',
  'blackoutBlueCone',
  'amberRimDark',
  'magentaBacklight',
  'fullStageReveal',
];

export type RedFixtureId =
  | 'warmSpot'
  | 'fill'
  | 'top'
  | 'centerSpot'
  | 'rimL'
  | 'rimR'
  | 'corner'
  | 'woodAccent'
  | 'woodRim'
  | 'leftBeam';

export type RedFixtureGainMap = Record<RedFixtureId, number>;
export type RedFixtureTintMap = Partial<Record<RedFixtureId, string>>;

export interface LuxuryStudioState {
  activeScene: StudioSceneId;
  redPetalsOn: boolean;
  redRugOn: boolean;
  redDummyOn: boolean;
  /** Red Studio only: active lighting look. `auto` lets the Red manager follow the music. */
  redLook: RedLookId;
  /** Red Studio only: hide physical fixture models while keeping lights, beams and glow. */
  redHideFixtures: boolean;
  /** Red Studio only: overhead center-dancer spot, only active when overall level is `dark`. */
  redCenterSpotOn: boolean;
  /** Red Studio only: warm floor pool follows the overhead center spot. */
  redCenterFloorWashOn: boolean;
  /** Red Studio only: soft grazing light that traces the wooden frame edges. */
  woodRimOn: boolean;
  /** Red Studio only: keep the cone on the active look instead of manual backdrop controls. */
  redConeManual: boolean;
  /** Red Studio only: auto-dim ambient/hemi when the overhead cone gets bright. */
  redAutoContrast: boolean;
  /** Red Studio only: cinematic vignette + film grain overlay. */
  redCinematicFx: boolean;
  /** Red Studio only: crimson film colour grade applied to the whole render. */
  redColorGrade: boolean;
  /** Red Studio only: strength multiplier for the crimson colour grade. */
  redColorGradeStrength: number;
  /** Red Studio only: manual trims on top of the selected look. */
  redKeyTrim: number;
  redAmbientTrim: number;
  redFogTrim: number;
  redExposureTrim: number;
  /** Red Studio only: per-fixture gain multipliers (0..2, 1 = look preset). */
  redFixtureGains: RedFixtureGainMap;
  /** Red Studio only: per-fixture color overrides (empty = follow look color). */
  redFixtureTints: RedFixtureTintMap;
  ambientLightOn: boolean;
  keyLightOn: boolean;
  leftCornerLightOn: boolean;
  fillLightOn: boolean;
  columnLightsOn: boolean;
  topLightOn: boolean;
  rimLightOn: boolean;
  backdropLightOn: boolean;
  backdropColor: string;
  backdropPowerLumens: number;
  backdropBeamAngle: number;
  backdropPenumbra: number;
  backdropDistance: number;
  cameraZoomPercent: number;
  fadeDurationMs: number;
  lanternLightOn: boolean;
  shadowsEnabled: boolean;
  lightBeamsOn: boolean;
  autoCycleOn: boolean;
  audioSyncOn: boolean;
  audioSensitivity: number;
  audioSmoothing: number;
  audioProfile: AudioSyncProfile;
  accentLightsOn: boolean;
  accentPalette: AccentPalette;
  vibe: LightingVibe;
  level: LightLevel;
}
