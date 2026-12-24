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
  { id: 'rms', label: 'Tổng (RMS)', badge: 'R' },
  { id: 'beat', label: 'Đỉnh Beat', badge: 'Beat' },
];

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
    desc: 'Phản ứng nhẹ, giữ nguyên tông & cường độ đã chọn',
  },
  {
    id: 'cinematicContrast',
    label: 'Êm dịu',
    desc: 'Mượt như sóng sin, tự chuyển dịu theo đoạn nhạc',
  },
  {
    id: 'stageGroove',
    label: 'Linh hoạt',
    desc: 'Nhạy Bass/Mid/High, tự nhảy tông & tương phản',
  },
];

export const DEFAULT_AUDIO_PRESETS: Record<Exclude<AudioPresetId, 'custom'>, AudioSyncProfile> = {
  luxuryBright: {
    preset: 'luxuryBright',
    autoPhaseEnabled: false,
    atmosphere: {
      beamBoost: 0.25,
      fogBoost: 0.16,
      exposurePulse: 0.05,
      attackSpeed: 9,
      releaseSpeed: 3.8,
      softLimiter: 1.04,
    },
    channels: {
      ambient: {
        enabled: true,
        band: 'rms',
        minLevel: 0.9,
        maxLevel: 1.08,
        angleSpread: 0,
        penumbraShift: 0,
        blurGlow: 0.35,
        colorShift: 0,
        beatFlash: 0.03,
        aimSweep: 0,
      },
      key: {
        enabled: true,
        band: 'bass',
        minLevel: 0.85,
        maxLevel: 1.18,
        angleSpread: 0.05,
        penumbraShift: 0.08,
        blurGlow: 0.75,
        colorShift: 0,
        beatFlash: 0.1,
        aimSweep: 0.08,
      },
      corner: {
        enabled: true,
        band: 'beat',
        minLevel: 0.65,
        maxLevel: 1.2,
        angleSpread: 0.08,
        penumbraShift: 0.1,
        blurGlow: 0.7,
        colorShift: 0,
        beatFlash: 0.12,
        aimSweep: 0.18,
      },
      fill: {
        enabled: true,
        band: 'mid',
        minLevel: 0.86,
        maxLevel: 1.1,
        angleSpread: 0.04,
        penumbraShift: 0.08,
        blurGlow: 0.45,
        colorShift: 0,
        beatFlash: 0.05,
        aimSweep: 0.06,
      },
      columns: {
        enabled: true,
        band: 'bass',
        minLevel: 0.85,
        maxLevel: 1.16,
        angleSpread: 0.05,
        penumbraShift: 0.06,
        blurGlow: 0.55,
        colorShift: 0,
        beatFlash: 0.08,
        aimSweep: 0,
      },
      top: {
        enabled: true,
        band: 'rms',
        minLevel: 0.88,
        maxLevel: 1.12,
        angleSpread: 0.06,
        penumbraShift: 0.08,
        blurGlow: 0.8,
        colorShift: 0,
        beatFlash: 0.05,
        aimSweep: 0,
      },
      rim: {
        enabled: true,
        band: 'treble',
        minLevel: 0.78,
        maxLevel: 1.24,
        angleSpread: 0.05,
        penumbraShift: 0.08,
        blurGlow: 0.9,
        colorShift: 0,
        beatFlash: 0.12,
        aimSweep: 0.1,
      },
      backdrop: {
        enabled: true,
        band: 'mid',
        minLevel: 0.8,
        maxLevel: 1.22,
        angleSpread: 0.1,
        penumbraShift: 0.12,
        blurGlow: 0.95,
        colorShift: 0,
        beatFlash: 0.1,
        aimSweep: 0.14,
      },
      lantern: {
        enabled: true,
        band: 'treble',
        minLevel: 0.85,
        maxLevel: 1.28,
        angleSpread: 0,
        penumbraShift: 0,
        blurGlow: 0.7,
        colorShift: 0,
        beatFlash: 0.12,
        aimSweep: 0,
      },
    },
  },
  cinematicContrast: {
    preset: 'cinematicContrast',
    autoPhaseEnabled: true,
    atmosphere: {
      beamBoost: 0.55,
      fogBoost: 0.48,
      exposurePulse: 0.07,
      attackSpeed: 4.5,
      releaseSpeed: 1.45,
      softLimiter: 1.04,
    },
    channels: {
      ambient: {
        enabled: true,
        band: 'rms',
        minLevel: 0.72,
        maxLevel: 1.05,
        angleSpread: 0,
        penumbraShift: 0,
        blurGlow: 0.65,
        colorShift: 0.28,
        beatFlash: 0.04,
        aimSweep: 0,
      },
      key: {
        enabled: true,
        band: 'bass',
        minLevel: 0.85,
        maxLevel: 1.22,
        angleSpread: 0.08,
        penumbraShift: 0.14,
        blurGlow: 1.05,
        colorShift: 0.26,
        beatFlash: 0.08,
        aimSweep: 0.28,
      },
      corner: {
        enabled: true,
        band: 'rms',
        minLevel: 0.58,
        maxLevel: 1.22,
        angleSpread: 0.1,
        penumbraShift: 0.16,
        blurGlow: 1.15,
        colorShift: 0.34,
        beatFlash: 0.08,
        aimSweep: 0.52,
      },
      fill: {
        enabled: true,
        band: 'mid',
        minLevel: 0.74,
        maxLevel: 1.14,
        angleSpread: 0.08,
        penumbraShift: 0.18,
        blurGlow: 0.75,
        colorShift: 0.24,
        beatFlash: 0.04,
        aimSweep: 0.2,
      },
      columns: {
        enabled: true,
        band: 'bass',
        minLevel: 0.76,
        maxLevel: 1.2,
        angleSpread: 0.08,
        penumbraShift: 0.12,
        blurGlow: 0.85,
        colorShift: 0.28,
        beatFlash: 0.06,
        aimSweep: 0,
      },
      top: {
        enabled: true,
        band: 'rms',
        minLevel: 0.78,
        maxLevel: 1.16,
        angleSpread: 0.1,
        penumbraShift: 0.14,
        blurGlow: 1.1,
        colorShift: 0.18,
        beatFlash: 0.04,
        aimSweep: 0,
      },
      rim: {
        enabled: true,
        band: 'treble',
        minLevel: 0.82,
        maxLevel: 1.25,
        angleSpread: 0.06,
        penumbraShift: 0.14,
        blurGlow: 1.28,
        colorShift: 0.42,
        beatFlash: 0.12,
        aimSweep: 0.25,
      },
      backdrop: {
        enabled: true,
        band: 'mid',
        minLevel: 0.65,
        maxLevel: 1.28,
        angleSpread: 0.18,
        penumbraShift: 0.2,
        blurGlow: 1.32,
        colorShift: 0.56,
        beatFlash: 0.1,
        aimSweep: 0.36,
      },
      lantern: {
        enabled: true,
        band: 'treble',
        minLevel: 0.85,
        maxLevel: 1.32,
        angleSpread: 0,
        penumbraShift: 0,
        blurGlow: 1.0,
        colorShift: 0.32,
        beatFlash: 0.1,
        aimSweep: 0,
      },
    },
  },
  stageGroove: {
    preset: 'stageGroove',
    autoPhaseEnabled: true,
    atmosphere: {
      beamBoost: 1.45,
      fogBoost: 1.15,
      exposurePulse: 0.22,
      attackSpeed: 22,
      releaseSpeed: 5.8,
      softLimiter: 1.16,
    },
    channels: {
      ambient: {
        enabled: true,
        band: 'rms',
        minLevel: 0.48,
        maxLevel: 1.15,
        angleSpread: 0,
        penumbraShift: 0,
        blurGlow: 0.6,
        colorShift: 0.35,
        beatFlash: 0.14,
        aimSweep: 0,
      },
      key: {
        enabled: true,
        band: 'bass',
        minLevel: 0.42,
        maxLevel: 1.52,
        angleSpread: 0.22,
        penumbraShift: -0.2,
        blurGlow: 1.25,
        colorShift: 0.35,
        beatFlash: 0.48,
        aimSweep: 0.38,
      },
      corner: {
        enabled: true,
        band: 'beat',
        minLevel: 0.25,
        maxLevel: 1.75,
        angleSpread: 0.2,
        penumbraShift: -0.25,
        blurGlow: 1.45,
        colorShift: 0.55,
        beatFlash: 0.65,
        aimSweep: 0.92,
      },
      fill: {
        enabled: true,
        band: 'mid',
        minLevel: 0.4,
        maxLevel: 1.32,
        angleSpread: 0.15,
        penumbraShift: 0.18,
        blurGlow: 0.7,
        colorShift: 0.32,
        beatFlash: 0.22,
        aimSweep: 0.28,
      },
      columns: {
        enabled: true,
        band: 'bass',
        minLevel: 0.42,
        maxLevel: 1.55,
        angleSpread: 0.16,
        penumbraShift: 0.12,
        blurGlow: 0.85,
        colorShift: 0.38,
        beatFlash: 0.34,
        aimSweep: 0,
      },
      top: {
        enabled: true,
        band: 'beat',
        minLevel: 0.45,
        maxLevel: 1.45,
        angleSpread: 0.2,
        penumbraShift: 0.15,
        blurGlow: 1.3,
        colorShift: 0.25,
        beatFlash: 0.38,
        aimSweep: 0,
      },
      rim: {
        enabled: true,
        band: 'treble',
        minLevel: 0.55,
        maxLevel: 1.82,
        angleSpread: 0.14,
        penumbraShift: -0.18,
        blurGlow: 1.65,
        colorShift: 0.78,
        beatFlash: 0.58,
        aimSweep: 0.48,
      },
      backdrop: {
        enabled: true,
        band: 'mid',
        minLevel: 0.4,
        maxLevel: 1.85,
        angleSpread: 0.34,
        penumbraShift: 0.24,
        blurGlow: 1.75,
        colorShift: 0.72,
        beatFlash: 0.42,
        aimSweep: 0.82,
      },
      lantern: {
        enabled: true,
        band: 'beat',
        minLevel: 0.7,
        maxLevel: 1.9,
        angleSpread: 0,
        penumbraShift: 0,
        blurGlow: 1.2,
        colorShift: 0.4,
        beatFlash: 0.52,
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
  return value === 'bass' || value === 'mid' || value === 'treble' || value === 'rms' || value === 'beat';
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
