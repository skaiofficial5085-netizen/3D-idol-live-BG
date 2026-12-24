export type LightingVibe = 'neutral' | 'warm' | 'cool' | 'sunset';
export type LightLevel = 'dark' | 'medium' | 'bright';
export type AccentPalette = 'bluePink' | 'violet' | 'cyan';

export interface StudioOverlayText {
  eyebrow: string;
  heading: string;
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
  accentLightsOn: boolean;
  accentPalette: AccentPalette;
  vibe: LightingVibe;
  level: LightLevel;
}
