import React from 'react';
import {
  Clapperboard,
  Contrast,
  ChevronDown,
  Eye,
  EyeOff,
  Flame,
  Focus,
  Flower2,
  Lamp,
  Layers,
  LayoutGrid,
  Lightbulb,
  Palette,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Sun,
  SunDim,
} from 'lucide-react';
import { LightLevel, LuxuryStudioState, RedFixtureId, RedLookId } from '../types';
import {
  createDefaultRedFixtureGains,
  createDefaultRedFixtureTints,
  getRedLookPreset,
  isRedLookPresetId,
  RED_COLOR_GRADE_MAX,
  RED_COLOR_GRADE_MIN,
  RED_FIXTURE_GAIN_MAX,
  RED_FIXTURE_GAIN_MIN,
  RED_LEFT_BACKDROP_BEAM,
  RED_LOOK_OPTIONS,
  RED_TRIM_LIMITS,
} from '../scene/redLightingLooks';

interface RedLightingDashboardProps {
  state: LuxuryStudioState;
  onChange: (updater: (prev: LuxuryStudioState) => LuxuryStudioState) => void;
}

interface RedSliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  output: string;
  onChange: (value: number) => void;
}

const RedSlider: React.FC<RedSliderProps> = ({
  label,
  value,
  min,
  max,
  step,
  output,
  onChange,
}) => (
  <label className="flex min-w-0 flex-col gap-1.5 rounded-xl border border-slate-900/8 bg-white/65 px-2.5 py-2 text-xs text-slate-700 dark:border-white/10 dark:bg-slate-900/55 dark:text-slate-200">
    <span className="flex items-center justify-between gap-2">
      <span className="truncate font-medium text-slate-600 dark:text-slate-300">{label}</span>
      <output className="shrink-0 font-mono text-[11px] font-semibold tabular-nums text-slate-900 dark:text-slate-100">
        {output}
      </output>
    </span>
    <input
      type="range"
      aria-label={label}
      value={value}
      min={min}
      max={max}
      step={step}
      onChange={(event) => onChange(Number(event.target.value))}
      className="studio-range w-full"
    />
  </label>
);

type RedFixtureToggleKey =
  | 'lanternLightOn'
  | 'fillLightOn'
  | 'topLightOn'
  | 'redCenterSpotOn'
  | 'rimLightOn'
  | 'leftCornerLightOn'
  | 'columnLightsOn'
  | 'woodRimOn'
  | 'backdropLightOn';

interface RedFixtureRowConfig {
  id: RedFixtureId;
  label: string;
  subtitle: string;
  toggleKey: RedFixtureToggleKey;
  icon: React.ComponentType<{ className?: string }>;
}

const RED_FIXTURE_ROWS: RedFixtureRowConfig[] = [
  { id: 'warmSpot', label: 'Rọi ấm nền', subtitle: 'Warm Spot gốc', toggleKey: 'lanternLightOn', icon: Flame },
  { id: 'fill', label: 'Đèn Fill', subtitle: 'Softbox phải', toggleKey: 'fillLightOn', icon: SunDim },
  { id: 'top', label: 'Đỉnh mềm', subtitle: 'Overhead Soft', toggleKey: 'topLightOn', icon: Lightbulb },
  { id: 'centerSpot', label: 'Đỉnh rọi giữa', subtitle: 'Center Dancer · chỉnh mọi lúc', toggleKey: 'redCenterSpotOn', icon: Focus },
  { id: 'rimL', label: 'Viền trái', subtitle: 'Amber Rim L', toggleKey: 'rimLightOn', icon: Lamp },
  { id: 'rimR', label: 'Viền phải', subtitle: 'Amber Rim R', toggleKey: 'rimLightOn', icon: Lamp },
  { id: 'corner', label: 'Quét sàn trái', subtitle: 'Bàn & cánh hoa', toggleKey: 'leftCornerLightOn', icon: LayoutGrid },
  { id: 'woodAccent', label: 'Tắm sáng gỗ', subtitle: 'Wood Wash', toggleKey: 'columnLightsOn', icon: Layers },
  { id: 'woodRim', label: 'Viền khung gỗ', subtitle: 'Amber edge grazing', toggleKey: 'woodRimOn', icon: Layers },
  { id: 'leftBeam', label: 'Phông góc trái', subtitle: '1200 lm · 46,5° · mềm 1,00 · 1,5 m · nhạc 3 s', toggleKey: 'backdropLightOn', icon: Lamp },
];

type RedPropToggleKey = 'redPetalsOn' | 'redRugOn';

const RED_PROP_TILES: {
  key: RedPropToggleKey;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { key: 'redPetalsOn', label: 'Cánh hoa', icon: Flower2 },
  { key: 'redRugOn', label: 'Thảm', icon: LayoutGrid },
];

const RED_CONE_GELS = [
  { label: 'Cam nón', color: '#ff8a3c' },
  { label: 'Đỏ S-WORLD', color: '#d20a16' },
  { label: 'Đỏ rực', color: '#ff192b' },
  { label: 'Xanh cone', color: '#3b5dff' },
  { label: 'Tím hồng', color: '#c026ff' },
  { label: 'Hồng đào', color: '#e01b7a' },
];

const LEVEL_LABEL: Record<LightLevel, string> = {
  dark: 'Bóng tối',
  medium: 'Cân bằng',
  bright: 'Chiếu sáng',
};

const QUICK_TOGGLES: {
  key:
    | 'redAutoContrast'
    | 'redColorGrade'
    | 'lightBeamsOn'
    | 'redCenterFloorWashOn'
    | 'woodRimOn';
  label: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { key: 'redCenterFloorWashOn', label: 'Hắt sàn', desc: 'Bám đèn đỉnh + master', icon: Lamp },
  { key: 'woodRimOn', label: 'Viền gỗ', desc: 'Rọi cạnh amber mềm', icon: Layers },
  { key: 'redAutoContrast', label: 'Tương phản tự động', desc: 'Giữ sân khấu rõ nét', icon: Contrast },
  { key: 'redColorGrade', label: 'Bộ lọc màu', desc: 'Giữ gỗ ấm tự nhiên', icon: Palette },
  { key: 'lightBeamsOn', label: 'Tia sáng', desc: 'Thể tích nhẹ theo nhạc', icon: SlidersHorizontal },
];

const MASTER_LEVELS: { id: LightLevel; label: string }[] = [
  { id: 'dark', label: 'Thấp' },
  { id: 'medium', label: 'Cân bằng' },
  { id: 'bright', label: 'Sáng' },
];

const EFFECT_TOGGLES: {
  key: 'redCinematicFx' | 'shadowsEnabled';
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    key: 'redCinematicFx',
    label: 'Vignette & grain',
    description: 'Hiệu ứng phim nhẹ',
    icon: Clapperboard,
  },
  {
    key: 'shadowsEnabled',
    label: 'Bóng đổ',
    description: 'Bóng thời gian thực',
    icon: Sun,
  },
];

function getActiveConeColor(state: LuxuryStudioState): string {
  const presetId = state.redLook === 'auto' ? 'highKeyCrimson' : state.redLook;
  return state.redLook === 'auto' && !state.redConeManual
    ? getRedLookPreset(presetId).backdrop.color
    : state.backdropColor;
}

function getPresetFixtureColor(state: LuxuryStudioState, id: RedFixtureId): string {
  if (id === 'leftBeam') return RED_LEFT_BACKDROP_BEAM.color;
  const presetId = state.redLook === 'auto' ? 'highKeyCrimson' : state.redLook;
  return getRedLookPreset(presetId).fixtures[id].color;
}

export const RedLightingDashboard: React.FC<RedLightingDashboardProps> = ({ state, onChange }) => {
  const activeConeColor = getActiveConeColor(state);
  const applyLook = (lookId: RedLookId) => {
    onChange((prev) => {
      if (!isRedLookPresetId(lookId)) {
        return { ...prev, redLook: 'auto', redConeManual: false, autoCycleOn: false };
      }
      const look = getRedLookPreset(lookId);
      return {
        ...prev,
        redLook: lookId,
        redConeManual: false,
        autoCycleOn: false,
        // Pre-fill the cone controls from the look so they stay fully manual afterwards.
        backdropColor: look.backdrop.color,
        backdropPowerLumens: look.backdrop.powerLumens,
        backdropBeamAngle: (look.backdrop.angleDeg * Math.PI) / 180,
        backdropPenumbra: look.backdrop.penumbra,
        backdropDistance: look.backdrop.distance,
      };
    });
  };

  const updateCone = (
    changes: Partial<
      Pick<
        LuxuryStudioState,
        | 'backdropColor'
        | 'backdropPowerLumens'
        | 'backdropBeamAngle'
        | 'backdropPenumbra'
        | 'backdropDistance'
      >
    >
  ) => {
    onChange((prev) => ({
      ...prev,
      ...changes,
      backdropColor: changes.backdropColor ?? getActiveConeColor(prev),
      redConeManual: true,
      autoCycleOn: false,
    }));
  };

  const toggleConeManual = () => {
    onChange((prev) => {
      if (prev.redConeManual) {
        return { ...prev, redConeManual: false, autoCycleOn: false };
      }
      const presetId = prev.redLook === 'auto' ? 'highKeyCrimson' : prev.redLook;
      const look = getRedLookPreset(presetId);
      return {
        ...prev,
        redConeManual: true,
        autoCycleOn: false,
        backdropColor: getActiveConeColor(prev),
        backdropPowerLumens: look.backdrop.powerLumens,
        backdropBeamAngle: (look.backdrop.angleDeg * Math.PI) / 180,
        backdropPenumbra: look.backdrop.penumbra,
        backdropDistance: look.backdrop.distance,
      };
    });
  };

  const updateTrim = (
    key: 'redKeyTrim' | 'redAmbientTrim' | 'redFogTrim' | 'redExposureTrim',
    value: number
  ) => {
    onChange((prev) => ({ ...prev, [key]: value, autoCycleOn: false }));
  };

  const toggleFixture = (toggleKey: RedFixtureToggleKey) => {
    onChange((prev) => ({ ...prev, [toggleKey]: !prev[toggleKey], autoCycleOn: false }));
  };

  const updateFixtureGain = (id: RedFixtureId, value: number) => {
    onChange((prev) => ({
      ...prev,
      redFixtureGains: { ...prev.redFixtureGains, [id]: value },
      autoCycleOn: false,
    }));
  };

  const updateFixtureTint = (id: RedFixtureId, color: string | null) => {
    onChange((prev) => {
      const nextTints = { ...prev.redFixtureTints };
      if (color === null) {
        delete nextTints[id];
      } else {
        nextTints[id] = color;
      }
      return { ...prev, redFixtureTints: nextTints, autoCycleOn: false };
    });
  };

  const resetManual = () => {
    onChange((prev) => ({
      ...prev,
      redLook: 'auto',
      level: 'bright',
      redKeyTrim: 1,
      redAmbientTrim: 1,
      redFogTrim: 1,
      redExposureTrim: 1,
      redFixtureGains: createDefaultRedFixtureGains(),
      redFixtureTints: createDefaultRedFixtureTints(),
      redAutoContrast: true,
      redCinematicFx: true,
      redColorGrade: true,
      redColorGradeStrength: 1,
      redCenterSpotOn: true,
      redCenterFloorWashOn: true,
      woodRimOn: true,
      redConeManual: false,
      autoCycleOn: false,
    }));
  };

  const backdropAngleDegrees = Number(
    ((state.backdropBeamAngle * 180) / Math.PI).toFixed(1)
  );

  return (
    <section
      aria-label="Bảng điều khiển ánh sáng S-WORLD 001"
      className="space-y-2.5 rounded-2xl border border-amber-700/20 bg-gradient-to-b from-amber-50/80 via-white/75 to-white/60 p-2.5 shadow-lg shadow-amber-950/5 backdrop-blur-md dark:border-amber-300/15 dark:from-amber-950/20 dark:via-slate-900/75 dark:to-slate-800/65 dark:shadow-black/20"
    >
      <div className="flex items-center justify-between gap-2 rounded-xl bg-gradient-to-r from-[#21180f] via-[#49331f] to-[#25190f] px-3 py-2.5 text-white shadow-sm">
        <div className="min-w-0">
          <h3 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-amber-100">
            <Sparkles className="h-3.5 w-3.5 text-amber-300" />
            S-WORLD 001 · LIGHT DESK
          </h3>
          <p className="mt-1 text-[10px] text-amber-100/70">
            {state.redLook === 'auto' ? 'Ảnh mặc định · chuyển động theo nhạc' : 'Look thủ công'} ·{' '}
            {LEVEL_LABEL[state.level]}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <span
            className="h-3 w-3 rounded-full ring-2 ring-white/20"
            style={{ backgroundColor: activeConeColor }}
            aria-hidden="true"
          />
          <button
            type="button"
            onClick={resetManual}
            title="Khôi phục look và cường độ mặc định"
            className="flex cursor-pointer items-center gap-1 rounded-lg border border-white/15 bg-white/10 px-2 py-1.5 text-[10px] font-semibold text-white transition-colors hover:bg-white/20 active:scale-[0.98]"
          >
            <RotateCcw className="h-3 w-3" />
            Mặc định
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-amber-700/15 bg-white/65 p-2.5 dark:border-amber-300/10 dark:bg-slate-900/45">
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="text-[11px] font-bold text-slate-800 dark:text-slate-100">
            Cường độ tổng
          </span>
          <span className="text-[9.5px] text-slate-500 dark:text-slate-400">
            Đèn sàn đi cùng mức này
          </span>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {MASTER_LEVELS.map((level) => {
            const active = state.level === level.id;
            return (
              <button
                key={level.id}
                type="button"
                aria-pressed={active}
                onClick={() =>
                  onChange((prev) => ({ ...prev, level: level.id, autoCycleOn: false }))
                }
                className={`cursor-pointer rounded-lg px-2 py-2 text-[11px] font-bold transition-all active:scale-[0.98] ${
                  active
                    ? 'bg-amber-500 text-slate-950 shadow-sm'
                    : 'bg-slate-100/80 text-slate-600 hover:bg-white hover:text-slate-900 dark:bg-slate-800/80 dark:text-slate-300 dark:hover:bg-slate-700'
                }`}
              >
                {level.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Looks */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2 px-0.5">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Chế độ ánh sáng
          </span>
          <span className="text-[10px] font-medium text-slate-400 dark:text-slate-500">
            {state.redLook === 'auto' ? 'Mặc định · theo nhạc' : 'Thủ công'}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {RED_LOOK_OPTIONS.map((look) => {
            const active = state.redLook === look.id;
            return (
              <button
                key={look.id}
                type="button"
                aria-pressed={active}
                onClick={() => applyLook(look.id)}
                className={`flex cursor-pointer items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition-all active:scale-[0.98] ${
                  active
                    ? 'border-amber-500/60 bg-amber-500 text-slate-950 shadow-sm dark:border-amber-300/50 dark:bg-amber-400'
                    : 'border-slate-900/8 bg-slate-100/75 text-slate-700 hover:bg-white hover:text-slate-900 dark:border-white/10 dark:bg-slate-900/55 dark:text-slate-300 dark:hover:bg-slate-700/80 dark:hover:text-white'
                }`}
              >
                <span
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ring-1 ring-black/10 dark:ring-white/15"
                  style={{
                    background: `linear-gradient(135deg, ${look.swatch[0]}, ${look.swatch[1]})`,
                  }}
                >
                  {look.id === 'auto' ? <Sparkles className="h-3.5 w-3.5 text-white drop-shadow" /> : null}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-xs font-bold leading-tight">{look.label}</span>
                  <span
                    className={`block truncate text-[10px] ${
                      active ? 'text-slate-800/80' : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {look.subtitle}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main lighting controls */}
      <div className="grid grid-cols-2 gap-1.5">
        {QUICK_TOGGLES.map((item) => {
          const Icon = item.icon;
          const active = Boolean(state[item.key]);
          return (
            <button
              key={item.key}
              type="button"
              aria-pressed={active}
              onClick={() => onChange((prev) => ({ ...prev, [item.key]: !prev[item.key], autoCycleOn: false }))}
              className={`flex cursor-pointer items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition-all active:scale-[0.98] ${
                active
                  ? 'border-amber-500/50 bg-amber-500/15 text-amber-950 shadow-sm dark:border-amber-300/35 dark:bg-amber-400/15 dark:text-amber-100'
                  : 'border-slate-900/8 bg-white/60 text-slate-600 hover:bg-white hover:text-slate-900 dark:border-white/10 dark:bg-slate-900/50 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span className="min-w-0">
                <span className="block truncate text-[11px] font-bold leading-tight">{item.label}</span>
                <span
                  className={`block truncate text-[9.5px] leading-tight ${
                    active ? 'text-amber-800/80 dark:text-amber-200/75' : 'text-slate-400 dark:text-slate-500'
                  }`}
                >
                  {item.desc}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-2 gap-1.5" aria-label="Đạo cụ sân khấu">
        {RED_PROP_TILES.map((prop) => {
          const Icon = prop.icon;
          const active = state[prop.key];
          return (
            <button
              key={prop.key}
              type="button"
              aria-pressed={active}
              onClick={() =>
                onChange((prev) => ({ ...prev, [prop.key]: !prev[prop.key] }))
              }
              className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-[10px] font-semibold transition-all active:scale-[0.98] ${
                active
                  ? 'border-amber-500/40 bg-amber-50/80 text-amber-900 dark:border-amber-400/30 dark:bg-amber-500/10 dark:text-amber-100'
                  : 'border-slate-900/8 bg-white/55 text-slate-500 hover:bg-white dark:border-white/10 dark:bg-slate-900/45 dark:text-slate-400 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{prop.label}</span>
            </button>
          );
        })}
      </div>

      {/* Crimson colour grade strength */}
      <label
        className={`flex min-w-0 flex-col gap-1.5 rounded-xl border px-2.5 py-2 text-xs transition-opacity ${
          state.redColorGrade
            ? 'border-amber-400/30 bg-amber-50/60 text-amber-950 dark:border-amber-400/25 dark:bg-amber-500/10 dark:text-amber-100'
            : 'border-slate-900/8 bg-white/55 text-slate-400 opacity-60 dark:border-white/10 dark:bg-slate-900/45 dark:text-slate-500'
        }`}
      >
        <span className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 truncate font-medium">
            <Palette className="h-3 w-3 shrink-0" />
            Bộ lọc màu điện ảnh
          </span>
          <output className="shrink-0 font-mono text-[11px] font-semibold tabular-nums">
            {state.redColorGrade
              ? `${Math.round(state.redColorGradeStrength * 100)}%`
              : 'TẮT'}
          </output>
        </span>
        <input
          type="range"
          aria-label="Độ mạnh bộ lọc màu phim"
          value={state.redColorGradeStrength}
          min={RED_COLOR_GRADE_MIN}
          max={RED_COLOR_GRADE_MAX}
          step={0.05}
          disabled={!state.redColorGrade}
          onChange={(event) =>
            onChange((prev) => ({
              ...prev,
              redColorGradeStrength: Number(event.target.value),
              autoCycleOn: false,
            }))
          }
          className="studio-range w-full"
        />
        <span className="text-[9.5px] leading-tight opacity-80">
          Giữ màu gỗ và vùng sáng tự nhiên; sắc đỏ tập trung ở phông và điểm nhấn.
        </span>
      </label>

      {/* Cone & contrast */}
      <details className="group rounded-xl border border-slate-900/8 bg-white/60 p-2.5 dark:border-white/10 dark:bg-slate-900/45">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 [&::-webkit-details-marker]:hidden">
          <span className="flex items-center gap-1.5 text-[11px] font-bold text-slate-800 dark:text-slate-100">
            <Focus className="h-3.5 w-3.5 text-rose-600 dark:text-rose-300" />
            Nón sáng &amp; Tương phản
          </span>
          <span className="ml-auto text-[9px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">
            {state.redConeManual ? 'Thủ công' : 'Theo look'}
          </span>
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform group-open:rotate-180 dark:text-slate-500" />
        </summary>
        <div className="mt-2 space-y-2">
          <div className="flex justify-end">
          <button
            type="button"
            aria-pressed={!state.redConeManual}
            onClick={toggleConeManual}
            className={`cursor-pointer rounded-lg px-2 py-1 text-[10px] font-bold transition-all active:scale-[0.98] ${
              !state.redConeManual
                ? 'bg-slate-900 text-white dark:bg-amber-500 dark:text-slate-950'
                : 'bg-slate-200/80 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
            }`}
          >
            {!state.redConeManual ? 'Nón theo look' : 'Nón thủ công'}
          </button>
          </div>
        <p className="text-[10px] leading-relaxed text-slate-500 dark:text-slate-400">
          {state.redConeManual
            ? 'Đang dùng thông số nón bên dưới, kể cả khi look ở chế độ Tự động.'
            : state.redLook === 'auto'
              ? 'Nón sáng đang bám theo look tự động. Kéo bất kỳ thanh nào để chuyển sang chỉnh tay.'
              : 'Nón sáng đang bám theo look thủ công đã chọn.'}
        </p>

        <div className="flex flex-wrap items-center gap-1.5">
          {RED_CONE_GELS.map((gel) => {
            const selected = activeConeColor.toLowerCase() === gel.color;
            return (
              <button
                key={gel.color}
                type="button"
                title={gel.label}
                aria-label={gel.label}
                aria-pressed={selected}
                onClick={() => updateCone({ backdropColor: gel.color })}
                className={`h-6 w-6 cursor-pointer rounded-full border transition-transform ${
                  selected
                    ? 'scale-110 border-slate-900 ring-2 ring-slate-900/20 dark:border-white dark:ring-white/30'
                    : 'border-slate-300 hover:scale-105 dark:border-slate-600'
                }`}
                style={{ backgroundColor: gel.color }}
              />
            );
          })}
          <label className="flex cursor-pointer items-center gap-1 text-[10px] font-medium text-slate-500 dark:text-slate-400">
            <Palette className="h-3 w-3" />
            <input
              type="color"
              value={activeConeColor}
              aria-label="Màu tùy chỉnh nón sáng"
              onChange={(event) => updateCone({ backdropColor: event.target.value })}
              className="h-6 w-7 cursor-pointer rounded-lg border border-slate-300 bg-white p-0.5 dark:border-slate-600 dark:bg-slate-900"
            />
          </label>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <RedSlider
            label="Công suất nón"
            value={state.backdropPowerLumens}
            min={0}
            max={1200}
            step={10}
            output={`${Math.round(state.backdropPowerLumens)} lm`}
            onChange={(backdropPowerLumens) => updateCone({ backdropPowerLumens })}
          />
          <RedSlider
            label="Góc cánh chắn"
            value={backdropAngleDegrees}
            min={22.5}
            max={60}
            step={0.5}
            output={`${backdropAngleDegrees.toFixed(1)}°`}
            onChange={(angle) => updateCone({ backdropBeamAngle: (angle * Math.PI) / 180 })}
          />
          <RedSlider
            label="Độ mềm viền"
            value={state.backdropPenumbra}
            min={0.1}
            max={1}
            step={0.05}
            output={state.backdropPenumbra.toFixed(2)}
            onChange={(backdropPenumbra) => updateCone({ backdropPenumbra })}
          />
          <RedSlider
            label="Khoảng cách"
            value={state.backdropDistance}
            min={1.5}
            max={6}
            step={0.1}
            output={`${state.backdropDistance.toFixed(1)} m`}
            onChange={(backdropDistance) => updateCone({ backdropDistance })}
          />
        </div>

        <div
          className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-[10px] font-medium ${
            state.redAutoContrast
              ? 'border-amber-400/30 bg-amber-50/70 text-amber-900 dark:border-amber-400/25 dark:bg-amber-500/10 dark:text-amber-200'
              : 'border-slate-900/8 bg-slate-100/60 text-slate-500 dark:border-white/10 dark:bg-slate-900/40 dark:text-slate-400'
          }`}
        >
          <span className="flex items-center gap-1.5">
            <Contrast className="h-3 w-3" />
            {state.redAutoContrast
              ? 'Nón càng sáng → Ambient/Hemi tự hạ (tối đa 58%)'
              : 'Tự động hạ Ambient/Hemi đang tắt'}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <RedSlider
            label="Ambient trim"
            value={state.redAmbientTrim}
            min={RED_TRIM_LIMITS.ambient.min}
            max={RED_TRIM_LIMITS.ambient.max}
            step={RED_TRIM_LIMITS.ambient.step}
            output={`${Math.round(state.redAmbientTrim * 100)}%`}
            onChange={(value) => updateTrim('redAmbientTrim', value)}
          />
          <RedSlider
            label="Key trim"
            value={state.redKeyTrim}
            min={RED_TRIM_LIMITS.key.min}
            max={RED_TRIM_LIMITS.key.max}
            step={RED_TRIM_LIMITS.key.step}
            output={`${Math.round(state.redKeyTrim * 100)}%`}
            onChange={(value) => updateTrim('redKeyTrim', value)}
          />
          <RedSlider
            label="Sương mù (fog)"
            value={state.redFogTrim}
            min={RED_TRIM_LIMITS.fog.min}
            max={RED_TRIM_LIMITS.fog.max}
            step={RED_TRIM_LIMITS.fog.step}
            output={`${Math.round(state.redFogTrim * 100)}%`}
            onChange={(value) => updateTrim('redFogTrim', value)}
          />
          <RedSlider
            label="Phơi sáng"
            value={state.redExposureTrim}
            min={RED_TRIM_LIMITS.exposure.min}
            max={RED_TRIM_LIMITS.exposure.max}
            step={RED_TRIM_LIMITS.exposure.step}
            output={`${Math.round(state.redExposureTrim * 100)}%`}
            onChange={(value) => updateTrim('redExposureTrim', value)}
          />
        </div>
        </div>
      </details>

      <details className="group rounded-xl border border-slate-900/8 bg-white/60 p-2.5 dark:border-white/10 dark:bg-slate-900/45">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 [&::-webkit-details-marker]:hidden">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Hiệu ứng phụ
          </span>
          <ChevronDown className="h-3.5 w-3.5 text-slate-400 transition-transform group-open:rotate-180 dark:text-slate-500" />
        </summary>
        <div className="mt-2 grid grid-cols-2 gap-1.5">
          {EFFECT_TOGGLES.map((effect) => {
            const Icon = effect.icon;
            const active = state[effect.key];
            return (
              <button
                key={effect.key}
                type="button"
                aria-pressed={active}
                onClick={() =>
                  onChange((prev) => ({
                    ...prev,
                    [effect.key]: !prev[effect.key],
                    autoCycleOn: false,
                  }))
                }
                className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-2 text-left transition-colors ${
                  active
                    ? 'border-amber-500/30 bg-amber-50/80 text-amber-900 dark:border-amber-400/25 dark:bg-amber-500/10 dark:text-amber-100'
                    : 'border-slate-900/8 bg-white/55 text-slate-500 dark:border-white/10 dark:bg-slate-900/45 dark:text-slate-400'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="min-w-0">
                  <span className="block truncate text-[10px] font-bold">{effect.label}</span>
                  <span className="block truncate text-[9px] opacity-75">{effect.description}</span>
                </span>
              </button>
            );
          })}
        </div>
      </details>

      {/* Per-fixture controls */}
      <details className="group rounded-xl border border-slate-900/8 bg-white/60 p-2.5 dark:border-white/10 dark:bg-slate-900/45">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 [&::-webkit-details-marker]:hidden">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Từng đèn S-WORLD 001
          </span>
          <span className="ml-auto text-[9px] font-medium text-slate-400 dark:text-slate-500">
            {RED_FIXTURE_ROWS.length} kênh
          </span>
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform group-open:rotate-180 dark:text-slate-500" />
        </summary>
        <p className="mt-1 text-[10px] text-slate-500 dark:text-slate-400">
          Bật/tắt · cường độ · màu
        </p>
        <div className="space-y-1.5">
          {RED_FIXTURE_ROWS.map((row) => {
            const Icon = row.icon;
            const enabled = Boolean(state[row.toggleKey]);
            const isCenter = row.id === 'centerSpot';
            const active = enabled;
            const waitingDark = false;
            const gain = state.redFixtureGains[row.id] ?? 1;
            const tint = state.redFixtureTints[row.id];
            const presetColor = getPresetFixtureColor(state, row.id);
            const colorValue = tint ?? presetColor;
            return (
              <div
                key={row.id}
                className={`rounded-xl border px-2.5 py-2 transition-all ${
                  waitingDark
                    ? 'border-amber-500/25 bg-amber-50/45 dark:border-amber-400/20 dark:bg-amber-500/8'
                    : active
                      ? 'border-slate-900/10 bg-white/70 dark:border-white/10 dark:bg-slate-900/50'
                      : 'border-slate-900/6 bg-slate-100/45 opacity-70 dark:border-white/8 dark:bg-slate-900/35'
                }`}
              >
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-pressed={enabled}
                    onClick={() => toggleFixture(row.toggleKey)}
                    className={`flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg transition-all active:scale-[0.95] ${
                      active
                        ? 'bg-rose-600 text-white'
                        : enabled
                          ? 'bg-amber-500/25 text-amber-800 dark:text-amber-200'
                          : 'bg-slate-200/80 text-slate-500 dark:bg-slate-700/70 dark:text-slate-400'
                    }`}
                    title={enabled ? 'Tắt đèn' : 'Bật đèn'}
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </button>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span className="truncate text-[11px] font-bold text-slate-900 dark:text-slate-100">
                        {row.label}
                      </span>
                      {isCenter && (
                        <span
                          className={`shrink-0 rounded px-1 py-px text-[8.5px] font-bold uppercase tracking-wide ${
                            active
                              ? 'bg-rose-600 text-white'
                              : 'bg-slate-200 text-slate-500 dark:bg-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {isCenter ? 'Đỉnh' : ''}
                        </span>
                      )}
                    </span>
                    <span
                      title={row.subtitle}
                      className="block truncate text-[9.5px] text-slate-500 dark:text-slate-400"
                    >
                      {row.subtitle}
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1">
                    <input
                      type="color"
                      aria-label={`Màu ${row.label}`}
                      title={tint ? 'Màu tùy chỉnh — bấm nút reset để về màu look' : 'Màu theo look'}
                      value={colorValue}
                      onChange={(event) => updateFixtureTint(row.id, event.target.value)}
                      className="h-6 w-7 cursor-pointer rounded-md border border-slate-300 bg-white p-0.5 dark:border-slate-600 dark:bg-slate-900"
                    />
                    {tint ? (
                      <button
                        type="button"
                        onClick={() => updateFixtureTint(row.id, null)}
                        title="Về màu theo look"
                        className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-md bg-slate-200/80 text-slate-600 transition-all hover:bg-slate-300 active:scale-[0.95] dark:bg-slate-700 dark:text-slate-300 dark:hover:bg-slate-600"
                      >
                        <RotateCcw className="h-3 w-3" />
                      </button>
                    ) : null}
                    <span className="flex h-6 w-6 items-center justify-center text-slate-400">
                      {enabled ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                    </span>
                  </span>
                </div>
                <label className="mt-1.5 flex items-center gap-2 pl-0">
                  <span className="w-12 shrink-0 text-[9.5px] font-medium text-slate-500 dark:text-slate-400">
                    Cường độ
                  </span>
                  <input
                    type="range"
                    aria-label={`Cường độ ${row.label}`}
                    value={gain}
                    min={RED_FIXTURE_GAIN_MIN}
                    max={RED_FIXTURE_GAIN_MAX}
                    step={0.05}
                    onChange={(event) => updateFixtureGain(row.id, Number(event.target.value))}
                    className="studio-range w-full"
                  />
                  <output className="w-9 shrink-0 text-right font-mono text-[10px] font-semibold tabular-nums text-slate-700 dark:text-slate-200">
                    {Math.round(gain * 100)}%
                  </output>
                </label>
              </div>
            );
          })}
        </div>
      </details>
    </section>
  );
};
