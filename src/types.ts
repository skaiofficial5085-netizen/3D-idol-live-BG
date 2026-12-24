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

export type AudioBandSource = 'bass' | 'mid' | 'treble' | 'rms' | 'beat';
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
}

export interface AudioSyncProfile {
  preset: AudioPresetId;
  autoPhaseEnabled: boolean;
  atmosphere: AudioAtmosphereConfig;
  channels: Record<AudioLightId, AudioLightChannelConfig>;
}

export interface StudioOverlayText {
  eyebrow: string;
  heading: string;
}

export interface AudioAnalysisFrame {
  rms: number;
  bass: number;
  mid: number;
  treble: number;
  beat: boolean;
  beatStrength: number;
  beatCount: number;
  bpm: number | null;
  energy: number;
  phase: AudioPhase;
  channelLevels?: Record<AudioLightId, number>;
}

export interface LuxuryStudioState {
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
