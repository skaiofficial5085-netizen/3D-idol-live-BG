export type LightingVibe = 'warm' | 'cool' | 'sunset';
export type LightLevel = 'dark' | 'medium' | 'bright';
export type CameraPreset = 'hero' | 'column' | 'mantel' | 'wide';

export interface LuxuryStudioState {
  keyLightOn: boolean;
  rimLightOn: boolean;
  backdropLightOn: boolean;
  lanternLightOn: boolean;
  shadowsEnabled: boolean;
  vibe: LightingVibe;
  level: LightLevel;
}
