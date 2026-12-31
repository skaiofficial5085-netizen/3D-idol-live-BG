import { RedLookId } from '../types';

export type RedLookPresetId = Exclude<RedLookId, 'auto'>;

export type RedLookFixtureId =
  | 'warmSpot'
  | 'fill'
  | 'top'
  | 'rimL'
  | 'rimR'
  | 'corner'
  | 'woodAccent';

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
  'rimL',
  'rimR',
  'corner',
  'woodAccent',
];

/**
 * Red Studio S-WORLD 001 looks, reconstructed from the two reference videos:
 *  - highKeyCrimson   : bright crimson wall, clean neutral key, full group lit
 *  - blackoutBlueCone : near-black stage, tight blue/violet overhead cone + amber hair rim
 *  - amberRimDark     : dark stage, strong golden rim on hair/shoulders, dim magenta halo
 *  - magentaBacklight : violet/magenta top-backlight, semi silhouette subject
 *  - fullStageReveal  : vivid crimson stage reveal, warm wood/floor gate
 */
export const RED_LOOK_PRESETS: Record<RedLookPresetId, RedLookPreset> = {
  highKeyCrimson: {
    id: 'highKeyCrimson',
    label: 'Crimson Sáng',
    subtitle: 'High-key đỏ',
    swatch: ['#ff3344', '#6d0409'],
    background: '#6a040c',
    fogDensity: 0.022,
    exposure: 1.06,
    envIntensity: 0.28,
    ambient: { intensity: 0.72, color: '#fff4ef' },
    hemi: { intensity: 1.45, sky: '#fff7f2', ground: '#5c0f14' },
    key: { intensity: 2.05, color: '#f7f9fc' },
    fixtures: {
      warmSpot: { intensity: 1.6, color: '#ffc27a' },
      fill: { intensity: 1.35, color: '#eef2fb' },
      top: { intensity: 2.1, color: '#fffaf5' },
      rimL: { intensity: 1.55, color: '#ffc47a' },
      rimR: { intensity: 1.6, color: '#ffd08a' },
      corner: { intensity: 2.35, color: '#ffd9b0' },
      woodAccent: { intensity: 2.9, color: '#ffc999' },
    },
    backdrop: {
      color: '#d20a16',
      powerLumens: 155,
      angleDeg: 42,
      penumbra: 0.72,
      distance: 3.2,
    },
    focused: false,
    beamOpacity: 0.03,
  },
  blackoutBlueCone: {
    id: 'blackoutBlueCone',
    label: 'Blue Cone',
    subtitle: 'Tối + nón xanh',
    swatch: ['#4466ff', '#050713'],
    background: '#03040c',
    fogDensity: 0.034,
    exposure: 0.88,
    envIntensity: 0.02,
    ambient: { intensity: 0.018, color: '#8ea2ff' },
    hemi: { intensity: 0.03, sky: '#26327a', ground: '#02030a' },
    key: { intensity: 0.05, color: '#b8c6ff' },
    fixtures: {
      warmSpot: { intensity: 0.1, color: '#4862ff' },
      fill: { intensity: 0, color: '#93a7ff' },
      top: { intensity: 0.55, color: '#6d7dff' },
      rimL: { intensity: 1.1, color: '#ffb45a' },
      rimR: { intensity: 1.25, color: '#ffd08a' },
      corner: { intensity: 0.45, color: '#3b55ff' },
      woodAccent: { intensity: 0.5, color: '#3448c8' },
    },
    backdrop: {
      color: '#3d5bff',
      powerLumens: 230,
      angleDeg: 30,
      penumbra: 0.45,
      distance: 2.4,
    },
    focused: true,
    beamOpacity: 0.1,
  },
  amberRimDark: {
    id: 'amberRimDark',
    label: 'Amber Rim',
    subtitle: 'Tối + viền vàng',
    swatch: ['#ffbe6b', '#140607'],
    background: '#070203',
    fogDensity: 0.034,
    exposure: 0.9,
    envIntensity: 0.02,
    ambient: { intensity: 0.022, color: '#ffd9b0' },
    hemi: { intensity: 0.04, sky: '#3a1b14', ground: '#0a0302' },
    key: { intensity: 0.1, color: '#ffd9b5' },
    fixtures: {
      warmSpot: { intensity: 0.35, color: '#ff9d4d' },
      fill: { intensity: 0.05, color: '#ffb37a' },
      top: { intensity: 0.12, color: '#ffb066' },
      rimL: { intensity: 4.1, color: '#ffb24a' },
      rimR: { intensity: 4.4, color: '#ffd27a' },
      corner: { intensity: 0.55, color: '#ff9a52' },
      woodAccent: { intensity: 0.85, color: '#ff9d55' },
    },
    backdrop: {
      color: '#d61f7a',
      powerLumens: 90,
      angleDeg: 26,
      penumbra: 0.55,
      distance: 2.6,
    },
    focused: true,
    beamOpacity: 0.06,
  },
  magentaBacklight: {
    id: 'magentaBacklight',
    label: 'Magenta',
    subtitle: 'Ngược tím hồng',
    swatch: ['#e44dff', '#17051f'],
    background: '#08020c',
    fogDensity: 0.03,
    exposure: 0.94,
    envIntensity: 0.03,
    ambient: { intensity: 0.04, color: '#e6b8ff' },
    hemi: { intensity: 0.06, sky: '#3b1050', ground: '#08020c' },
    key: { intensity: 0.22, color: '#e8d6ff' },
    fixtures: {
      warmSpot: { intensity: 0.25, color: '#c04bff' },
      fill: { intensity: 0.06, color: '#b06bff' },
      top: { intensity: 1.35, color: '#d54bff' },
      rimL: { intensity: 2.3, color: '#ff4fd8' },
      rimR: { intensity: 2.5, color: '#c15cff' },
      corner: { intensity: 0.95, color: '#8a2cff' },
      woodAccent: { intensity: 1.25, color: '#b33cff' },
    },
    backdrop: {
      color: '#c026ff',
      powerLumens: 185,
      angleDeg: 34,
      penumbra: 0.52,
      distance: 2.6,
    },
    focused: true,
    beamOpacity: 0.075,
  },
  fullStageReveal: {
    id: 'fullStageReveal',
    label: 'Full Reveal',
    subtitle: 'Bung đỏ toàn sân',
    swatch: ['#ff3b45', '#8a0610'],
    background: '#8a0610',
    fogDensity: 0.02,
    exposure: 1.12,
    envIntensity: 0.32,
    ambient: { intensity: 0.8, color: '#fff5f0' },
    hemi: { intensity: 1.6, sky: '#fff8f3', ground: '#6b1015' },
    key: { intensity: 2.25, color: '#fbfbff' },
    fixtures: {
      warmSpot: { intensity: 2.4, color: '#ffcf8e' },
      fill: { intensity: 1.55, color: '#fff0e0' },
      top: { intensity: 2.5, color: '#fff7ee' },
      rimL: { intensity: 2.7, color: '#ffc15e' },
      rimR: { intensity: 2.85, color: '#ffd27a' },
      corner: { intensity: 2.9, color: '#ffd6a6' },
      woodAccent: { intensity: 3.4, color: '#ffc48c' },
    },
    backdrop: {
      color: '#f21a2a',
      powerLumens: 200,
      angleDeg: 48,
      penumbra: 0.78,
      distance: 3.0,
    },
    focused: false,
    beamOpacity: 0.045,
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
    label: 'Tự động',
    subtitle: 'Theo nhịp nhạc',
    swatch: ['#ff4d5a', '#3a0710'],
  },
  ...Object.values(RED_LOOK_PRESETS).map((preset) => ({
    id: preset.id as RedLookId,
    label: preset.label,
    subtitle: preset.subtitle,
    swatch: preset.swatch,
  })),
];

export function isRedLookPresetId(id: RedLookId): id is RedLookPresetId {
  return id !== 'auto';
}

export function getRedLookPreset(id: RedLookPresetId): RedLookPreset {
  return RED_LOOK_PRESETS[id];
}
