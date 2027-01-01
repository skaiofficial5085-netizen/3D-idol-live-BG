import type { LightLevel, RedFixtureId, RedLookId } from '../types';

export type RedLookPresetId = Exclude<RedLookId, 'auto'>;
export type RedLookFixtureId = RedFixtureId;

export interface RedLookFixturePreset {
  intensity: number;
  color: string;
}

export interface RedLookBackdropPreset {
  color: string;
  powerLumens: number;
  angleDeg: number;
  penumbra: number;
  distance: number;
}

export const RED_LEFT_BACKDROP_BEAM: RedLookBackdropPreset = {
  color: '#ff9a45',
  powerLumens: 1200,
  angleDeg: 46.5,
  penumbra: 1,
  distance: 1.5,
};

export interface RedLookPreset {
  id: RedLookPresetId;
  label: string;
  subtitle: string;
  swatch: [string, string];
  background: string;
  fogDensity: number;
  exposure: number;
  envIntensity: number;
  ambient: { intensity: number; color: string };
  hemi: { intensity: number; sky: string; ground: string };
  key: { intensity: number; color: string };
  fixtures: Record<RedLookFixtureId, RedLookFixturePreset>;
  backdrop: RedLookBackdropPreset;
  /** Dark-stage look: beams stay visible and bloom pulses even when level is bright. */
  focused: boolean;
  beamOpacity: number;
}

export const RED_LOOK_FIXTURE_IDS: readonly RedLookFixtureId[] = [
  'warmSpot',
  'fill',
  'top',
  'centerSpot',
  'rimL',
  'rimR',
  'corner',
  'woodAccent',
  'woodRim',
  'leftBeam',
];

export const RED_FIXTURE_GAIN_MIN = 0;
export const RED_FIXTURE_GAIN_MAX = 2;
export const RED_COLOR_GRADE_MIN = 0;
export const RED_COLOR_GRADE_MAX = 1;

export const RED_TRIM_LIMITS = {
  key: { min: 0.2, max: 1.8, step: 0.05 },
  ambient: { min: 0.2, max: 1.8, step: 0.05 },
  fog: { min: 0.4, max: 2.2, step: 0.05 },
  exposure: { min: 0.75, max: 1.1, step: 0.01 },
} as const;

export const RED_LEVEL_BACKDROP_SCALE: Record<LightLevel, number> = {
  dark: 0.78,
  medium: 0.9,
  bright: 1,
};

/** Maximum relative ambient/hemi/environment reduction when the cone is at full drive. */
export const RED_AUTO_CONTRAST_MAX_DIM = 0.58;

export function createDefaultRedFixtureGains(): Record<RedLookFixtureId, number> {
  return {
    warmSpot: 1,
    fill: 1,
    top: 1,
    centerSpot: 1,
    rimL: 1,
    rimR: 1,
    corner: 1,
    woodAccent: 1,
    woodRim: 1,
    leftBeam: 1,
  };
}

export function createDefaultRedFixtureTints(): Partial<Record<RedLookFixtureId, string>> {
  return {};
}

/**
 * Normalises the overhead cone's physical SpotLight intensity into a 0..1
 * "contrast drive". The curve stays gentle at low cone levels and ramps up
 * quickly once the cone becomes the dominant source on stage.
 */
export function computeRedAutoContrastConeDrive(coneIntensity: number): number {
  if (!(coneIntensity > 0.01)) return 0;
  const normalized = Math.pow(Math.min(coneIntensity, 36) / 36, 0.75);
  return Math.max(0, Math.min(1, (normalized - 0.08) / 0.92));
}

export function mapRedBackdropDistance(stateDist: number): number {
  // Overhead ceiling distance from the back wall (0.55..2.05m keeps tight cone on S-WORLD 001)
  const clamped = Math.max(1.5, Math.min(6, stateDist));
  return 0.55 + ((clamped - 1.5) / 4.5) * 1.5;
}

/** Estimated static cone SpotLight intensity, mirrors the RedLightingManager formula. */
export function computeRedConeSpotIntensity(
  powerLumens: number,
  stateDistance: number,
  backdropScale: number,
  enabled: boolean
): number {
  if (!enabled || powerLumens <= 1) return 0;
  const normalizedPower = Math.max(0, Math.min(12, powerLumens / 100));
  const targetPower = Math.max(0.8, normalizedPower * 1.45) * backdropScale;
  const dist = mapRedBackdropDistance(stateDistance);
  const dFactor = Math.min(3.2, 2.4 / Math.max(0.32, dist * dist));
  return targetPower * dFactor * 2.8;
}

/**
 * Red Studio S-WORLD 001 looks, reconstructed from the reference videos with a
 * more cinematic contrast curve: deeper blacks, tighter specular rims, richer
 * volumetric haze and cleaner colour separation between subject and backdrop.
 */
export const RED_LOOK_PRESETS: Record<RedLookPresetId, RedLookPreset> = {
  highKeyCrimson: {
    id: 'highKeyCrimson',
    label: 'Ảnh tham chiếu',
    subtitle: 'Ấm trung tính',
    swatch: ['#e4a25d', '#52251c'],
    background: '#63351f',
    fogDensity: 0.022,
    exposure: 1.02,
    envIntensity: 0.2,
    ambient: { intensity: 0.56, color: '#fffaf5' },
    hemi: { intensity: 1.12, sky: '#fffaf6', ground: '#3b3028' },
    key: { intensity: 1.95, color: '#fffaf4' },
    fixtures: {
      warmSpot: { intensity: 1.5, color: '#ffbd7e' },
      fill: { intensity: 1.05, color: '#f7f2e9' },
      top: { intensity: 1.85, color: '#fffaf2' },
      centerSpot: { intensity: 5.6, color: '#fff7ed' },
      rimL: { intensity: 2.0, color: '#ffb257' },
      rimR: { intensity: 2.1, color: '#ffd080' },
      corner: { intensity: 1.9, color: '#f4bd86' },
      woodAccent: { intensity: 1.9, color: '#e9bd91' },
      woodRim: { intensity: 1.25, color: '#ffddb0' },
      leftBeam: { intensity: 2.0, color: '#c45b43' },
    },
    backdrop: {
      color: '#e89153',
      powerLumens: 150,
      angleDeg: 40,
      penumbra: 0.68,
      distance: 3.0,
    },
    focused: false,
    beamOpacity: 0.032,
  },
  blackoutBlueCone: {
    id: 'blackoutBlueCone',
    label: 'Blue Cone',
    subtitle: 'Tối + nón xanh',
    swatch: ['#4466ff', '#050713'],
    background: '#02030a',
    fogDensity: 0.04,
    exposure: 0.84,
    envIntensity: 0.015,
    ambient: { intensity: 0.014, color: '#8ea2ff' },
    hemi: { intensity: 0.022, sky: '#1e2a78', ground: '#010208' },
    key: { intensity: 0.035, color: '#b8c6ff' },
    fixtures: {
      warmSpot: { intensity: 0.08, color: '#3158ff' },
      fill: { intensity: 0, color: '#93a7ff' },
      top: { intensity: 0.85, color: '#5c78ff' },
      centerSpot: { intensity: 6.0, color: '#eef3ff' },
      rimL: { intensity: 2.1, color: '#ffb04a' },
      rimR: { intensity: 2.35, color: '#ffd27a' },
      corner: { intensity: 0.6, color: '#2f55ff' },
      woodAccent: { intensity: 0.75, color: '#2d46d6' },
      woodRim: { intensity: 1.1, color: '#ffcf8c' },
      leftBeam: { intensity: 2.6, color: '#3b5dff' },
    },
    backdrop: {
      color: '#3b5dff',
      powerLumens: 285,
      angleDeg: 27,
      penumbra: 0.38,
      distance: 2.1,
    },
    focused: true,
    beamOpacity: 0.14,
  },
  amberRimDark: {
    id: 'amberRimDark',
    label: 'Amber Rim',
    subtitle: 'Tối + viền vàng',
    swatch: ['#ffbe6b', '#140607'],
    background: '#060202',
    fogDensity: 0.038,
    exposure: 0.88,
    envIntensity: 0.015,
    ambient: { intensity: 0.016, color: '#ffd9b0' },
    hemi: { intensity: 0.028, sky: '#3a1b14', ground: '#080201' },
    key: { intensity: 0.06, color: '#ffd0a0' },
    fixtures: {
      warmSpot: { intensity: 0.3, color: '#ff8a45' },
      fill: { intensity: 0.03, color: '#ffb37a' },
      top: { intensity: 0.18, color: '#ff9c52' },
      centerSpot: { intensity: 6.4, color: '#ffe9cf' },
      rimL: { intensity: 4.6, color: '#ffb24a' },
      rimR: { intensity: 5.0, color: '#ffd582' },
      corner: { intensity: 0.65, color: '#ff8a45' },
      woodAccent: { intensity: 1.05, color: '#ff9d55' },
      woodRim: { intensity: 1.1, color: '#ffc77f' },
      leftBeam: { intensity: 2.4, color: '#e01b7a' },
    },
    backdrop: {
      color: '#e01b7a',
      powerLumens: 105,
      angleDeg: 25,
      penumbra: 0.5,
      distance: 2.5,
    },
    focused: true,
    beamOpacity: 0.082,
  },
  magentaBacklight: {
    id: 'magentaBacklight',
    label: 'Magenta',
    subtitle: 'Ngược tím hồng',
    swatch: ['#e44dff', '#17051f'],
    background: '#06010a',
    fogDensity: 0.034,
    exposure: 0.93,
    envIntensity: 0.02,
    ambient: { intensity: 0.028, color: '#e6b8ff' },
    hemi: { intensity: 0.042, sky: '#44125c', ground: '#06010a' },
    key: { intensity: 0.18, color: '#f0d8ff' },
    fixtures: {
      warmSpot: { intensity: 0.2, color: '#b23cff' },
      fill: { intensity: 0.04, color: '#a45cff' },
      top: { intensity: 1.6, color: '#cb3cff' },
      centerSpot: { intensity: 5.4, color: '#f3e4ff' },
      rimL: { intensity: 2.9, color: '#ff3fd0' },
      rimR: { intensity: 3.1, color: '#b252ff' },
      corner: { intensity: 1.15, color: '#7a2cff' },
      woodAccent: { intensity: 1.55, color: '#a437ff' },
      woodRim: { intensity: 1.0, color: '#ffd29a' },
      leftBeam: { intensity: 2.5, color: '#c026ff' },
    },
    backdrop: {
      color: '#c026ff',
      powerLumens: 235,
      angleDeg: 32,
      penumbra: 0.48,
      distance: 2.4,
    },
    focused: true,
    beamOpacity: 0.105,
  },
  fullStageReveal: {
    id: 'fullStageReveal',
    label: 'Mở rộng sân khấu',
    subtitle: 'Sáng rộng · giữ tông gỗ',
    swatch: ['#f0b66e', '#713b2b'],
    background: '#713b2b',
    fogDensity: 0.023,
    exposure: 1.02,
    envIntensity: 0.22,
    ambient: { intensity: 0.58, color: '#fff9f3' },
    hemi: { intensity: 1.22, sky: '#fffaf4', ground: '#452920' },
    key: { intensity: 2.0, color: '#fffaf4' },
    fixtures: {
      warmSpot: { intensity: 2.1, color: '#ffc883' },
      fill: { intensity: 1.25, color: '#f6f0e7' },
      top: { intensity: 2.1, color: '#fffaf3' },
      centerSpot: { intensity: 5.8, color: '#fff7ed' },
      rimL: { intensity: 2.7, color: '#ffbf59' },
      rimR: { intensity: 2.9, color: '#ffd27a' },
      corner: { intensity: 2.35, color: '#f4c18c' },
      woodAccent: { intensity: 2.55, color: '#e9bd91' },
      woodRim: { intensity: 1.65, color: '#ffe0b6' },
      leftBeam: { intensity: 2.2, color: '#cf6448' },
    },
    backdrop: {
      color: '#d57a4f',
      powerLumens: 200,
      angleDeg: 45,
      penumbra: 0.72,
      distance: 2.9,
    },
    focused: true,
    beamOpacity: 0.065,
  },
};

export const RED_LOOK_OPTIONS: {
  id: RedLookId;
  label: string;
  subtitle: string;
  swatch: [string, string];
}[] = [
  {
    id: 'auto',
    label: 'Ảnh + nhạc',
    subtitle: 'Tĩnh khi nghỉ · chuyển động mềm',
    swatch: ['#e4a25d', '#52251c'],
  },
  {
    id: 'highKeyCrimson',
    label: 'Ảnh tĩnh',
    subtitle: 'Khóa look mặc định',
    swatch: RED_LOOK_PRESETS.highKeyCrimson.swatch,
  },
  {
    id: 'fullStageReveal',
    label: RED_LOOK_PRESETS.fullStageReveal.label,
    subtitle: RED_LOOK_PRESETS.fullStageReveal.subtitle,
    swatch: RED_LOOK_PRESETS.fullStageReveal.swatch,
  },
];

export function isRedLookPresetId(id: RedLookId): id is RedLookPresetId {
  return id !== 'auto';
}

export function getRedLookPreset(id: RedLookPresetId): RedLookPreset {
  return RED_LOOK_PRESETS[id];
}
