export type CameraPreset = 'hero' | 'column' | 'mantel' | 'wide';

export interface LuxuryStudioState {
  // Simple light switches (Bật/Tắt)
  keyLightOn: boolean;
  rimLightOn: boolean;
  backdropLightOn: boolean;
  lanternLightOn: boolean;
  overheadLightOn: boolean;
  
  // Environment
  shadowsEnabled: boolean;
}
