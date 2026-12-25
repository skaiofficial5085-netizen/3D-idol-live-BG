import {
  AudioAtmosphereConfig,
  AudioBandSource,
  AudioLightChannelConfig,
  AudioLightId,
  AudioPhase,
  AudioPresetId,
  AudioSyncProfile,
} from '../types';

export const AUDIO_LIGHT_IDS: AudioLightId[] = [
  'key',
  'ambient',
  'fill',
  'corner',
  'columns',
  'top',
  'rim',
  'backdrop',
  'lantern',
];

export interface AudioLightMeta {
  id: AudioLightId;
  label: string;
  shortLabel: string;
  subtitle: string;
  supportsAngle: boolean;
  supportsPenumbra: boolean;
  supportsShadowBlur: boolean;
  supportsGlow: boolean;
  supportsAimSweep: boolean;
}

export const AUDIO_LIGHT_META: Record<AudioLightId, AudioLightMeta> = {
  key: {
    id: 'key',
    label: 'Đèn chính',
    shortLabel: 'Chính',
    subtitle: 'Key Light · Bóng VSM',
    supportsAngle: true,
    supportsPenumbra: true,
    supportsShadowBlur: true,
    supportsGlow: false,
    supportsAimSweep: true,
  },
  ambient: {
    id: 'ambient',
    label: 'Môi trường',
    shortLabel: 'Môi trường',
    subtitle: 'Ambient & Hemisphere',
    supportsAngle: false,
    supportsPenumbra: false,
    supportsShadowBlur: false,
    supportsGlow: false,
    supportsAimSweep: false,
  },
  fill: {
    id: 'fill',
    label: 'Đèn Fill',
    shortLabel: 'Fill',
    subtitle: 'Làm mềm vùng tối',
    supportsAngle: true,
    supportsPenumbra: true,
    supportsShadowBlur: false,
    supportsGlow: false,
    supportsAimSweep: true,
  },
  corner: {
    id: 'corner',
    label: 'Góc trái',
    shortLabel: 'Góc trái',
    subtitle: 'Spot quét góc',
    supportsAngle: true,
    supportsPenumbra: true,
    supportsShadowBlur: false,
    supportsGlow: true,
    supportsAimSweep: true,
  },
  columns: {
    id: 'columns',
    label: 'Rọi cột',
    shortLabel: 'Rọi cột',
    subtitle: 'Tôn rãnh cột Ionic',
    supportsAngle: true,
    supportsPenumbra: true,
    supportsShadowBlur: false,
    supportsGlow: false,
    supportsAimSweep: false,
  },
  top: {
    id: 'top',
    label: 'Đỉnh mềm',
    shortLabel: 'Đỉnh mềm',
    subtitle: 'Softbox panel trần',
    supportsAngle: true,
    supportsPenumbra: true,
    supportsShadowBlur: false,
    supportsGlow: true,
    supportsAimSweep: false,
  },
  rim: {
    id: 'rim',
    label: 'Đèn viền',
    shortLabel: 'Viền',
    subtitle: 'Rim Flare hai bên',
    supportsAngle: true,
    supportsPenumbra: true,
    supportsShadowBlur: false,
    supportsGlow: true,
    supportsAimSweep: true,
  },
  backdrop: {
    id: 'backdrop',
    label: 'Hắt phông',
    shortLabel: 'Hắt phông',
    subtitle: 'Cánh chắn & Halo',
    supportsAngle: true,
    supportsPenumbra: true,
    supportsShadowBlur: false,
    supportsGlow: true,
    supportsAimSweep: true,
  },
  lantern: {
    id: 'lantern',
    label: 'Nến lồng đèn',
    shortLabel: 'Nến',
    subtitle: 'PointLight ấm góc trái',
    supportsAngle: false,
    supportsPenumbra: false,
    supportsShadowBlur: false,
    supportsGlow: false,
    supportsAimSweep: false,
  },
};

export const AUDIO_BAND_OPTIONS: { id: AudioBandSource; label: string; badge: string }[] = [
  { id: 'bass', label: 'Bass', badge: 'B' },
  { id: 'mid', label: 'Mid', badge: 'M' },
  { id: 'treble', label: 'Treble', badge: 'T' },
  { id: 'rms', label: 'RMS', badge: 'R' },
  { id: 'beat', label: 'Beat', badge: 'Beat' },
  { id: 'peak', label: 'Peak', badge: 'Pk' },
  { id: 'flux', label: 'Flux', badge: 'Fx' },
  { id: 'centroid', label: 'Centroid', badge: 'Cen' },
  { id: 'rolloff', label: 'Rolloff', badge: 'Rol' },
  { id: 'zcr', label: 'ZCR', badge: 'ZCR' },
];

export const AUDIO_FEATURE_DEFAULTS: Pick<
  AudioAtmosphereConfig,
  | 'peakAccent'
  | 'centroidColor'
  | 'rolloffTexture'
  | 'zcrSparkle'
  | 'backdropRgbBlink'
  | 'bassResponse'
  | 'midResponse'
  | 'trebleResponse'
  | 'beatStrength'
> = {
  peakAccent: 0.18,
  centroidColor: 0.28,
  rolloffTexture: 0.16,
  zcrSparkle: 0.12,
  backdropRgbBlink: 0.35,
  bassResponse: 1,
  midResponse: 1,
  trebleResponse: 1,
  beatStrength: 1,
};

export const AUDIO_PHASE_META: Record<AudioPhase, { label: string; desc: string }> = {
  intro: { label: 'Mở đầu êm', desc: 'Nhạc nhẹ, giữ không gian sâu và dịu' },
  build: { label: 'Tích lũy', desc: 'Năng lượng dâng dần, mở góc sáng' },
  groove: { label: 'Vào nhịp', desc: 'Nhịp ổn định, thở mượt theo bass/mid' },
  drop: { label: 'Cao trào', desc: 'Bừng sáng sạch sẽ, nhấn rim và halo' },
};

export const AUDIO_PRESET_META: {
  id: Exclude<AudioPresetId, 'custom'>;
  label: string;
  desc: string;
}[] = [
  {
    id: 'luxuryBright',
    label: 'Mặc định',
    desc: 'Giữ nền KEY + 2 đèn viền, mở thêm Fill/Đỉnh/Phông khi nhạc cao',
  },
  {
    id: 'cinematicContrast',
    label: 'Êm dịu',
    desc: '6 đèn luân phiên Solo ↔ Cặp/Bộ ba mượt kiểu tungsten, 3 đèn phụ ổn định',
  },
  {
    id: 'stageGroove',
    label: 'Linh hoạt',
    desc: 'Key, Góc trái, Viền & Phông nháy theo beat (ăn theo độ trễ ms), bừng sáng khi Drop',
  },
];

export const DEFAULT_AUDIO_PRESETS: Record<Exclude<AudioPresetId, 'custom'>, AudioSyncProfile> = {
  luxuryBright: {
    preset: 'luxuryBright',
    autoPhaseEnabled: false,
    atmosphere: {
      beamBoost: 0.22,
      fogBoost: 0.08,
      exposurePulse: 0.035,
      attackSpeed: 6.5,
      releaseSpeed: 2.2,
      softLimiter: 1.03,
      peakAccent: 0.16,
      centroidColor: 0.22,
      rolloffTexture: 0.14,
      zcrSparkle: 0.1,
      backdropRgbBlink: 0.3,
      bassResponse: 1,
      midResponse: 1,
      trebleResponse: 1,
      beatStrength: 1,
    },
    channels: {
      ambient: {
        enabled: true,
        band: 'rms',
        minLevel: 0.92,
        maxLevel: 1.06,
        angleSpread: 0,
        penumbraShift: 0,
        blurGlow: 0.35,
        colorShift: 0,
        beatFlash: 0,
        aimSweep: 0,
      },
      key: {
        enabled: true,
        band: 'bass',
        minLevel: 0.9,
        maxLevel: 1.12,
        angleSpread: 0.03,
        penumbraShift: 0.05,
        blurGlow: 0.65,
        colorShift: 0,
        beatFlash: 0,
        aimSweep: 0,
      },
      corner: {
        enabled: true,
        band: 'beat',
        minLevel: 0.84,
        maxLevel: 1.15,
        angleSpread: 0.04,
        penumbraShift: 0.06,
        blurGlow: 0.65,
        colorShift: 0,
        beatFlash: 0,
        aimSweep: 0.06,
      },
      fill: {
        enabled: true,
        band: 'mid',
        minLevel: 0.9,
        maxLevel: 1.08,
        angleSpread: 0.02,
        penumbraShift: 0.05,
        blurGlow: 0.4,
        colorShift: 0,
        beatFlash: 0,
        aimSweep: 0,
      },
      columns: {
        enabled: true,
        band: 'bass',
        minLevel: 0.9,
        maxLevel: 1.12,
        angleSpread: 0.03,
        penumbraShift: 0.05,
        blurGlow: 0.5,
        colorShift: 0,
        beatFlash: 0,
        aimSweep: 0,
      },
      top: {
        enabled: true,
        band: 'rms',
        minLevel: 0.92,
        maxLevel: 1.08,
        angleSpread: 0.03,
        penumbraShift: 0.05,
        blurGlow: 0.65,
        colorShift: 0,
        beatFlash: 0,
        aimSweep: 0,
      },
      rim: {
        enabled: true,
        band: 'treble',
        minLevel: 0.86,
        maxLevel: 1.16,
        angleSpread: 0.04,
        penumbraShift: 0.06,
        blurGlow: 0.78,
        colorShift: 0,
        beatFlash: 0,
        aimSweep: 0,
      },
      backdrop: {
        enabled: true,
        band: 'mid',
        minLevel: 0.86,
        maxLevel: 1.16,
        angleSpread: 0.06,
        penumbraShift: 0.08,
        blurGlow: 0.82,
        colorShift: 0,
        beatFlash: 0,
        aimSweep: 0.06,
      },
      lantern: {
        enabled: true,
        band: 'treble',
        minLevel: 0.9,
        maxLevel: 1.18,
        angleSpread: 0,
        penumbraShift: 0,
        blurGlow: 0.6,
        colorShift: 0,
        beatFlash: 0,
        aimSweep: 0,
      },
    },
  },
  cinematicContrast: {
    preset: 'cinematicContrast',
    autoPhaseEnabled: true,
    atmosphere: {
      beamBoost: 0.42,
      fogBoost: 0.16,
      exposurePulse: 0.045,
      attackSpeed: 3.4,
      releaseSpeed: 1.15,
      softLimiter: 1.04,
      peakAccent: 0.24,
      centroidColor: 0.42,
      rolloffTexture: 0.26,
      zcrSparkle: 0.16,
      backdropRgbBlink: 0.42,
      bassResponse: 1,
      midResponse: 1,
      trebleResponse: 1,
      beatStrength: 1,
    },
    channels: {
      ambient: {
        enabled: true,
        band: 'rms',
        minLevel: 0.84,
        maxLevel: 1.04,
        angleSpread: 0,
        penumbraShift: 0,
        blurGlow: 0.55,
        colorShift: 0,
        beatFlash: 0,
        aimSweep: 0,
      },
      key: {
        enabled: true,
        band: 'bass',
        minLevel: 0.86,
        maxLevel: 1.16,
        angleSpread: 0.05,
        penumbraShift: 0.1,
        blurGlow: 0.9,
        colorShift: 0,
        beatFlash: 0,
        aimSweep: 0.03,
      },
      corner: {
        enabled: true,
        band: 'rms',
        minLevel: 0.72,
        maxLevel: 1.18,
        angleSpread: 0.06,
        penumbraShift: 0.12,
        blurGlow: 1.0,
        colorShift: 0,
        beatFlash: 0,
        aimSweep: 0.12,
      },
      fill: {
        enabled: true,
        band: 'mid',
        minLevel: 0.82,
        maxLevel: 1.08,
        angleSpread: 0.04,
        penumbraShift: 0.12,
        blurGlow: 0.65,
        colorShift: 0,
        beatFlash: 0,
        aimSweep: 0,
      },
      columns: {
        enabled: true,
        band: 'bass',
        minLevel: 0.84,
        maxLevel: 1.15,
        angleSpread: 0.05,
        penumbraShift: 0.08,
        blurGlow: 0.75,
        colorShift: 0,
        beatFlash: 0,
        aimSweep: 0,
      },
      top: {
        enabled: true,
        band: 'rms',
        minLevel: 0.86,
        maxLevel: 1.08,
        angleSpread: 0.06,
        penumbraShift: 0.1,
        blurGlow: 0.9,
        colorShift: 0,
        beatFlash: 0,
        aimSweep: 0,
      },
      rim: {
        enabled: true,
        band: 'treble',
        minLevel: 0.82,
        maxLevel: 1.22,
        angleSpread: 0.05,
        penumbraShift: 0.1,
        blurGlow: 1.12,
        colorShift: 0.45,
        beatFlash: 0,
        aimSweep: 0.04,
      },
      backdrop: {
        enabled: true,
        band: 'mid',
        minLevel: 0.74,
        maxLevel: 1.24,
        angleSpread: 0.12,
        penumbraShift: 0.14,
        blurGlow: 1.18,
        colorShift: 0.58,
        beatFlash: 0,
        aimSweep: 0.12,
      },
      lantern: {
        enabled: true,
        band: 'treble',
        minLevel: 0.88,
        maxLevel: 1.24,
        angleSpread: 0,
        penumbraShift: 0,
        blurGlow: 0.85,
        colorShift: 0.35,
        beatFlash: 0,
        aimSweep: 0,
      },
    },
  },
  stageGroove: {
    preset: 'stageGroove',
    autoPhaseEnabled: true,
    atmosphere: {
      beamBoost: 0.68,
      fogBoost: 0.2,
      exposurePulse: 0.075,
      attackSpeed: 9.5,
      releaseSpeed: 3.0,
      softLimiter: 1.1,
      peakAccent: 0.34,
      centroidColor: 0.58,
      rolloffTexture: 0.34,
      zcrSparkle: 0.24,
      backdropRgbBlink: 0.55,
      bassResponse: 1,
      midResponse: 1,
      trebleResponse: 1,
      beatStrength: 1,
    },
    channels: {
      ambient: {
        enabled: true,
        band: 'rms',
        minLevel: 0.76,
        maxLevel: 1.08,
        angleSpread: 0,
        penumbraShift: 0,
        blurGlow: 0.55,
        colorShift: 0,
        beatFlash: 0,
        aimSweep: 0,
      },
      key: {
        enabled: true,
        band: 'bass',
        minLevel: 0.82,
        maxLevel: 1.24,
        angleSpread: 0.08,
        penumbraShift: -0.06,
        blurGlow: 1.0,
        colorShift: 0,
        beatFlash: 0.38,
        aimSweep: 0.04,
      },
      corner: {
        enabled: true,
        band: 'beat',
        minLevel: 0.68,
        maxLevel: 1.36,
        angleSpread: 0.08,
        penumbraShift: -0.08,
        blurGlow: 1.18,
        colorShift: 0,
        beatFlash: 0.48,
        aimSweep: 0.14,
      },
      fill: {
        enabled: true,
        band: 'mid',
        minLevel: 0.74,
        maxLevel: 1.18,
        angleSpread: 0.06,
        penumbraShift: 0.1,
        blurGlow: 0.6,
        colorShift: 0,
        beatFlash: 0,
        aimSweep: 0,
      },
      columns: {
        enabled: true,
        band: 'bass',
        minLevel: 0.92,
        maxLevel: 1.08,
        angleSpread: 0.02,
        penumbraShift: 0.04,
        blurGlow: 0.6,
        colorShift: 0,
        beatFlash: 0,
        aimSweep: 0,
      },
      top: {
        enabled: true,
        band: 'rms',
        minLevel: 0.8,
        maxLevel: 1.2,
        angleSpread: 0.07,
        penumbraShift: 0.1,
        blurGlow: 0.95,
        colorShift: 0,
        beatFlash: 0,
        aimSweep: 0,
      },
      rim: {
        enabled: true,
        band: 'treble',
        minLevel: 0.76,
        maxLevel: 1.32,
        angleSpread: 0.08,
        penumbraShift: -0.08,
        blurGlow: 1.3,
        colorShift: 0.72,
        beatFlash: 0.46,
        aimSweep: 0.06,
      },
      backdrop: {
        enabled: true,
        band: 'mid',
        minLevel: 0.68,
        maxLevel: 1.36,
        angleSpread: 0.14,
        penumbraShift: 0.14,
        blurGlow: 1.35,
        colorShift: 0.78,
        beatFlash: 0.3,
        aimSweep: 0.14,
      },
      lantern: {
        enabled: true,
        band: 'mid',
        minLevel: 0.86,
        maxLevel: 1.3,
        angleSpread: 0,
        penumbraShift: 0,
        blurGlow: 0.95,
        colorShift: 0.4,
        beatFlash: 0,
        aimSweep: 0,
      },
    },
  },
};

export function cloneAudioProfile(profile: AudioSyncProfile): AudioSyncProfile {
  const channels = {} as Record<AudioLightId, AudioLightChannelConfig>;
  AUDIO_LIGHT_IDS.forEach((id) => {
    channels[id] = { ...profile.channels[id] };
  });
  return {
    preset: profile.preset,
    autoPhaseEnabled: profile.autoPhaseEnabled,
    atmosphere: { ...profile.atmosphere },
    channels,
  };
}

export function createDefaultAudioProfile(
  preset: Exclude<AudioPresetId, 'custom'> = 'luxuryBright'
): AudioSyncProfile {
  return cloneAudioProfile(DEFAULT_AUDIO_PRESETS[preset]);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function clampFinite(value: unknown, fallback: number, min: number, max: number): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.min(max, Math.max(min, value));
  }
  return fallback;
}

function isBandSource(value: unknown): value is AudioBandSource {
  return (
    value === 'bass' ||
    value === 'mid' ||
    value === 'treble' ||
    value === 'rms' ||
    value === 'beat' ||
    value === 'peak' ||
    value === 'flux' ||
    value === 'centroid' ||
    value === 'rolloff' ||
    value === 'zcr'
  );
}

function isPresetId(value: unknown): value is AudioPresetId {
  return (
    value === 'luxuryBright' ||
    value === 'cinematicContrast' ||
    value === 'stageGroove' ||
    value === 'custom'
  );
}

export function validateAudioProfile(raw: unknown): AudioSyncProfile {
  const fallback = createDefaultAudioProfile('luxuryBright');
  if (!isRecord(raw)) return fallback;

  const rawAtmosphere = isRecord(raw.atmosphere) ? raw.atmosphere : {};
  const atmosphere: AudioAtmosphereConfig = {
    beamBoost: clampFinite(rawAtmosphere.beamBoost, fallback.atmosphere.beamBoost, 0, 2),
    fogBoost: clampFinite(rawAtmosphere.fogBoost, fallback.atmosphere.fogBoost, 0, 2),
    exposurePulse: clampFinite(rawAtmosphere.exposurePulse, fallback.atmosphere.exposurePulse, 0, 0.35),
    attackSpeed: clampFinite(rawAtmosphere.attackSpeed, fallback.atmosphere.attackSpeed, 1, 30),
    releaseSpeed: clampFinite(rawAtmosphere.releaseSpeed, fallback.atmosphere.releaseSpeed, 1, 20),
    softLimiter: clampFinite(rawAtmosphere.softLimiter, fallback.atmosphere.softLimiter, 0.5, 1.5),
    peakAccent: clampFinite(
      rawAtmosphere.peakAccent,
      fallback.atmosphere.peakAccent,
      0,
      1
    ),
    centroidColor: clampFinite(
      rawAtmosphere.centroidColor,
      fallback.atmosphere.centroidColor,
      0,
      1
    ),
    rolloffTexture: clampFinite(
      rawAtmosphere.rolloffTexture,
      fallback.atmosphere.rolloffTexture,
      0,
      1
    ),
    zcrSparkle: clampFinite(
      rawAtmosphere.zcrSparkle,
      fallback.atmosphere.zcrSparkle,
      0,
      1
    ),
    backdropRgbBlink: clampFinite(
      rawAtmosphere.backdropRgbBlink,
      fallback.atmosphere.backdropRgbBlink,
      0,
      1
    ),
    bassResponse: clampFinite(
      rawAtmosphere.bassResponse,
      fallback.atmosphere.bassResponse,
      0,
      2
    ),
    midResponse: clampFinite(
      rawAtmosphere.midResponse,
      fallback.atmosphere.midResponse,
      0,
      2
    ),
    trebleResponse: clampFinite(
      rawAtmosphere.trebleResponse,
      fallback.atmosphere.trebleResponse,
      0,
      2
    ),
    beatStrength: clampFinite(
      rawAtmosphere.beatStrength,
      fallback.atmosphere.beatStrength,
      0,
      2
    ),
  };

  const rawChannels = isRecord(raw.channels) ? raw.channels : {};
  const channels = {} as Record<AudioLightId, AudioLightChannelConfig>;
  AUDIO_LIGHT_IDS.forEach((id) => {
    const base = fallback.channels[id];
    const rc = isRecord(rawChannels[id]) ? rawChannels[id] : {};
    const minLevel = clampFinite(rc.minLevel, base.minLevel, 0, 1.5);
    const maxLevel = Math.max(minLevel, clampFinite(rc.maxLevel, base.maxLevel, 0, 2.5));
    channels[id] = {
      enabled: typeof rc.enabled === 'boolean' ? rc.enabled : base.enabled,
      band: isBandSource(rc.band) ? rc.band : base.band,
      minLevel,
      maxLevel,
      angleSpread: clampFinite(rc.angleSpread, base.angleSpread, -0.5, 0.5),
      penumbraShift: clampFinite(rc.penumbraShift, base.penumbraShift, -0.5, 0.5),
      blurGlow: clampFinite(rc.blurGlow, base.blurGlow, 0, 2),
      colorShift: clampFinite(rc.colorShift, base.colorShift, 0, 1),
      beatFlash: clampFinite(rc.beatFlash, base.beatFlash, 0, 1),
      aimSweep: clampFinite(rc.aimSweep, base.aimSweep, 0, 1),
    };
  });

  return {
    preset: isPresetId(raw.preset) ? raw.preset : fallback.preset,
    autoPhaseEnabled:
      typeof raw.autoPhaseEnabled === 'boolean'
        ? raw.autoPhaseEnabled
        : fallback.autoPhaseEnabled,
    atmosphere,
    channels,
  };
}
