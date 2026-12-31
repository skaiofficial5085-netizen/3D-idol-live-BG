import React, { useRef, useState } from 'react';
import {
  Aperture,
  Camera,
  Clapperboard,
  Contrast,
  Download,
  EyeOff,
  Flame,
  Flower2,
  Focus,
  Lamp,
  Landmark,
  Layers,
  LayoutGrid,
  Lightbulb,
  LockKeyhole,
  Move,
  Palette,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Sun,
  SunDim,
  SunMedium,
  Type,
  User,
  X,
} from 'lucide-react';
import { AudioAnalyzer } from '../audio/AudioAnalyzer';
import { AudioControls } from './AudioControls';
import { RedLightingDashboard } from './RedLightingDashboard';
import {
  AccentPalette,
  AudioAnalysisFrame,
  LightLevel,
  LightingVibe,
  LuxuryStudioState,
  STUDIO_TEXT_FONT_FAMILIES,
  StudioOverlayText,
  StudioSceneId,
  StudioTextFontId,
} from '../types';

interface LightingConsoleProps {
  visible: boolean;
  state: LuxuryStudioState;
  onChange: (updater: (prev: LuxuryStudioState) => LuxuryStudioState) => void;
  onReset: () => void;
  titleText: StudioOverlayText;
  onTitleTextChange: (titleText: StudioOverlayText) => void;
  onResetTitleText?: () => void;
  textDragMode?: boolean;
  onToggleTextDragMode?: () => void;
  fps: number | null;
  audioAnalyzer: AudioAnalyzer | null;
  audioAnalysis: AudioAnalysisFrame | null;
  audioListening: boolean;
  onAudioAnalysis: (analysis: AudioAnalysisFrame) => void;
  onAudioPlaybackChange: (playing: boolean) => void;
  onRequestClose: () => void;
  onTriggerBrightPeak?: () => void;
  onSceneChange?: (scene: StudioSceneId) => void;
}

interface SliderControlProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  output: string;
  onChange: (value: number) => void;
}

const SliderControl: React.FC<SliderControlProps> = ({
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

type LightToggleKey =
  | 'ambientLightOn'
  | 'keyLightOn'
  | 'leftCornerLightOn'
  | 'fillLightOn'
  | 'columnLightsOn'
  | 'topLightOn'
  | 'rimLightOn'
  | 'backdropLightOn'
  | 'lanternLightOn'
  | 'lightBeamsOn'
  | 'shadowsEnabled'
  | 'autoCycleOn';

interface LightTileConfig {
  key: LightToggleKey;
  label: string;
  subtitle: string;
  tone: 'amber' | 'sky' | 'slate';
  icon: React.ComponentType<{ className?: string }>;
}

const LIGHT_TILES: LightTileConfig[] = [
  { key: 'keyLightOn', label: 'Đèn chính', subtitle: 'Key Light', tone: 'amber', icon: Sun },
  { key: 'ambientLightOn', label: 'Môi trường', subtitle: 'Ambient', tone: 'amber', icon: SunMedium },
  { key: 'fillLightOn', label: 'Đèn Fill', subtitle: 'Làm mềm', tone: 'amber', icon: SunDim },
  { key: 'leftCornerLightOn', label: 'Góc trái', subtitle: 'Corner', tone: 'sky', icon: Lamp },
  { key: 'columnLightsOn', label: 'Rọi cột', subtitle: 'Columns', tone: 'amber', icon: Layers },
  { key: 'topLightOn', label: 'Đỉnh mềm', subtitle: 'Overhead', tone: 'sky', icon: Lightbulb },
  { key: 'rimLightOn', label: 'Đèn viền', subtitle: 'Rim Light', tone: 'amber', icon: Aperture },
  { key: 'backdropLightOn', label: 'Hắt phông', subtitle: 'Backdrop', tone: 'amber', icon: Focus },
  { key: 'lanternLightOn', label: 'Nến lồng đèn', subtitle: 'Lantern', tone: 'amber', icon: Flame },
  { key: 'lightBeamsOn', label: 'Tia sáng', subtitle: 'Beams', tone: 'sky', icon: SlidersHorizontal },
  { key: 'shadowsEnabled', label: 'Bóng đổ', subtitle: 'Shadows', tone: 'slate', icon: Contrast },
  { key: 'autoCycleOn', label: 'Tự động', subtitle: 'Auto Cycle', tone: 'sky', icon: RefreshCw },
];

const SCENE_OPTIONS: {
  id: StudioSceneId;
  label: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'greek', label: 'Greek Studio', subtitle: 'Cột Hy Lạp', icon: Landmark },
  { id: 'redLivestream', label: 'Studio Nền Đỏ', subtitle: 'Livestream 3D', icon: Clapperboard },
];

type RedPropToggleKey = 'redPetalsOn' | 'redRugOn' | 'redDummyOn';

const RED_PROP_TILES: {
  key: RedPropToggleKey;
  label: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { key: 'redPetalsOn', label: 'Cánh hoa', subtitle: 'Petals', icon: Flower2 },
  { key: 'redRugOn', label: 'Thảm', subtitle: 'Rug', icon: LayoutGrid },
  { key: 'redDummyOn', label: 'Ma-nơ-canh', subtitle: 'Model', icon: User },
];

const RED_SCENE_TILE_OVERRIDES: Partial<
  Record<LightToggleKey, Pick<LightTileConfig, 'label' | 'subtitle'>>
> = {
  leftCornerLightOn: { label: 'Quét sàn trái', subtitle: 'Bàn & Cánh hoa' },
  columnLightsOn: { label: 'Quét bục gỗ', subtitle: 'Wood Wash' },
  rimLightOn: { label: 'Viền tóc vàng', subtitle: 'Amber Rim' },
  backdropLightOn: { label: 'Rọi nón S-WORLD', subtitle: 'Cone Spot' },
  lanternLightOn: { label: 'Rọi ấm nền', subtitle: 'Warm Spot gốc' },
};

const ACCENT_PALETTES: { id: AccentPalette; label: string; dotA: string; dotB: string }[] = [
  { id: 'bluePink', label: 'Lam + Hồng', dotA: '#3b82f6', dotB: '#ec4899' },
  { id: 'violet', label: 'Tím', dotA: '#8b5cf6', dotB: '#c084fc' },
  { id: 'cyan', label: 'Xanh ngọc', dotA: '#06b6d4', dotB: '#38bdf8' },
];

const VIBE_OPTIONS: { id: LightingVibe; label: string }[] = [
  { id: 'neutral', label: 'Trắng Studio' },
  { id: 'warm', label: 'Tông Ấm' },
  { id: 'cool', label: 'Tông Lạnh' },
  { id: 'sunset', label: 'Hoàng Hôn' },
];

const LEVEL_OPTIONS: { id: LightLevel; label: string }[] = [
  { id: 'dark', label: 'Bóng Tối' },
  { id: 'medium', label: 'Cân Bằng' },
  { id: 'bright', label: 'Chiếu Sáng' },
];

const BACKDROP_GELS = [
  { label: 'Xanh studio', color: '#3b82f6' },
  { label: 'Trắng ấm', color: '#fff3d6' },
  { label: 'Cam hoàng hôn', color: '#ff8c42' },
  { label: 'Tím pastel', color: '#a855f7' },
];

const ZOOM_PRESETS = [50, 75, 100, 125, 150];

const TEXT_FONT_OPTIONS: { id: StudioTextFontId; label: string; sample: string }[] = [
  { id: 'playfair', label: 'Playfair', sample: 'Aa' },
  { id: 'cinzel', label: 'Cinzel', sample: 'AA' },
  { id: 'cormorant', label: 'Cormorant', sample: 'Aa' },
  { id: 'oswald', label: 'Oswald', sample: 'AA' },
  { id: 'jakarta', label: 'Jakarta', sample: 'Aa' },
  { id: 'mono', label: 'Mono', sample: '01' },
];

const TEXT_POSITION_PRESETS: { label: string; posX: number; posY: number }[] = [
  { label: 'Trên trái', posX: 12, posY: 12 },
  { label: 'Trên giữa', posX: 50, posY: 13 },
  { label: 'Trên phải', posX: 88, posY: 12 },
  { label: 'Giữa trái', posX: 12, posY: 50 },
  { label: 'Chính giữa', posX: 50, posY: 50 },
  { label: 'Giữa phải', posX: 88, posY: 50 },
  { label: 'Dưới trái', posX: 12, posY: 86 },
  { label: 'Dưới giữa', posX: 50, posY: 86 },
  { label: 'Dưới phải', posX: 88, posY: 86 },
];

const EXPORT_HTML_PIN = '0001';

export const LightingConsole: React.FC<LightingConsoleProps> = ({
  visible,
  state,
  onChange,
  onReset,
  titleText,
  onTitleTextChange,
  onResetTitleText,
  textDragMode = false,
  onToggleTextDragMode,
  fps,
  audioAnalyzer,
  audioAnalysis,
  audioListening,
  onAudioAnalysis,
  onAudioPlaybackChange,
  onRequestClose,
  onTriggerBrightPeak,
  onSceneChange,
}) => {
  const [pinDialogOpen, setPinDialogOpen] = useState(false);
  const [pinValue, setPinValue] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [exportingHtml, setExportingHtml] = useState(false);
  const [exportSuccess, setExportSuccess] = useState<string | null>(null);
  const pinInputRef = useRef<HTMLInputElement>(null);

  if (!visible) return null;

  const triggerHtmlDownload = (htmlContent: string) => {
    const blob = new Blob([htmlContent], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = '3d-greek-studio-standalone.html';
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleOpenPinDialog = () => {
    setPinDialogOpen(true);
    setPinError(null);
    setExportSuccess(null);
    setPinValue('');
    window.setTimeout(() => pinInputRef.current?.focus(), 20);
  };

  const handleConfirmPinExport = async (event: React.FormEvent) => {
    event.preventDefault();
    if (pinValue.trim() !== EXPORT_HTML_PIN) {
      setPinError('Mã PIN không đúng. Vui lòng nhập lại.');
      pinInputRef.current?.focus();
      pinInputRef.current?.select();
      return;
    }

    setPinError(null);
    setExportingHtml(true);
    try {
      let htmlText = '';
      const isAlreadyStandalone =
        window.location.protocol === 'file:' ||
        Boolean(document.querySelector('script[data-standalone="true"]'));

      if (isAlreadyStandalone) {
        const clonedRoot = document.documentElement.cloneNode(true) as HTMLElement;
        clonedRoot
          .querySelectorAll('script[src*="_aistudio"], script[src*="/_aistudio-iframe.js"]')
          .forEach((node) => node.remove());
        const appRoot = clonedRoot.querySelector('#root');
        if (appRoot) appRoot.innerHTML = '';
        htmlText = `<!doctype html>\n${clonedRoot.outerHTML}`;
      } else {
        const response = await fetch('/studio-standalone.html', { cache: 'no-store' });
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
        const payload = await response.text();
        if (!payload.includes('<div id="root">')) {
          throw new Error('Invalid standalone bundle');
        }
        htmlText = payload.replace(
          /<script[^>]+src="[^"]*_aistudio[^"]*"[^>]*><\/script>/gi,
          ''
        );
      }

      triggerHtmlDownload(htmlText);
      setPinDialogOpen(false);
      setPinValue('');
      setExportSuccess('Đã tải gọn 1 file HTML vận hành toàn bộ dự án.');
    } catch {
      setPinError('Không thể đóng gói file HTML lúc này. Hãy thử lại.');
    } finally {
      setExportingHtml(false);
    }
  };

  const autoJumpActive =
    state.audioSyncOn &&
    audioListening &&
    (state.audioProfile.preset === 'cinematicContrast' ||
      state.audioProfile.preset === 'stageGroove');
  const dropLevelAutoActive =
    state.audioSyncOn &&
    audioListening &&
    state.audioProfile.preset === 'stageGroove';

  const toggleLight = (key: keyof LuxuryStudioState) => {
    onChange((prev) => {
      const nextValue = !prev[key];
      return key === 'autoCycleOn'
        ? { ...prev, autoCycleOn: nextValue }
        : { ...prev, [key]: nextValue, autoCycleOn: false };
    });
  };

  const setVibe = (vibe: LightingVibe) => {
    onChange((prev) => ({ ...prev, vibe, autoCycleOn: false }));
  };

  const setLevel = (level: LightLevel) => {
    // Manual control is authoritative: it must restore the exact dark/medium/bright
    // level and must not trigger the legacy automatic bright-to-dark peak routine.
    onChange((prev) => ({ ...prev, level, autoCycleOn: false }));
  };

  const updateBackdrop = (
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
    onChange((prev) => ({ ...prev, ...changes, autoCycleOn: false }));
  };

  const backdropAngleDegrees = Number(
    ((state.backdropBeamAngle * 180) / Math.PI).toFixed(1)
  );

  const getActiveTileClasses = (tone: LightTileConfig['tone']) => {
    if (tone === 'sky') {
      return 'border-sky-500/50 bg-sky-50/90 text-slate-900 shadow-[0_4px_14px_rgba(14,165,233,0.12)] dark:border-sky-400/45 dark:bg-sky-500/18 dark:text-sky-50 dark:shadow-none';
    }
    if (tone === 'slate') {
      return 'border-slate-900/35 bg-slate-900 text-white shadow-[0_4px_14px_rgba(15,23,42,0.14)] dark:border-slate-400/45 dark:bg-slate-700/85 dark:text-white';
    }
    return 'border-amber-500/55 bg-amber-50/95 text-slate-900 shadow-[0_4px_14px_rgba(245,158,11,0.12)] dark:border-amber-400/45 dark:bg-amber-500/18 dark:text-amber-50 dark:shadow-none';
  };

  const getActiveIconClasses = (tone: LightTileConfig['tone']) => {
    if (tone === 'sky') return 'bg-sky-500/15 text-sky-700 dark:bg-sky-400/20 dark:text-sky-300';
    if (tone === 'slate') return 'bg-white/15 text-white';
    return 'bg-amber-500/18 text-amber-700 dark:bg-amber-400/20 dark:text-amber-300';
  };

  return (
    <div id="lighting-console" className="flex h-full min-h-0 flex-col">
      {/* Pinned Header */}
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-900/8 bg-white/55 px-4 py-3 backdrop-blur-xl dark:border-white/10 dark:bg-slate-950/55">
        <div className="min-w-0">
          <h2 className="truncate text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Điều Khiển Studio
          </h2>
          <div className="mt-0.5 flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
            <span className="font-mono tabular-nums text-slate-700 dark:text-slate-200">
              {fps === null ? '—' : fps} FPS
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1">
              <LockKeyhole className="h-3 w-3 text-slate-400 dark:text-slate-500" />
              Góc máy cố định
            </span>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={onReset}
            title="Đặt lại mặc định"
            className="flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-xl border border-slate-900/10 bg-white/80 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-all hover:bg-white hover:text-slate-900 active:scale-[0.98] dark:border-white/10 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-700 dark:hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Đặt lại</span>
          </button>
          <button
            type="button"
            title="Đóng bảng điều khiển"
            aria-label="Đóng bảng điều khiển"
            onClick={onRequestClose}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border border-slate-900/10 bg-white/80 text-slate-600 transition-all hover:bg-white hover:text-slate-900 active:scale-[0.98] dark:border-white/10 dark:bg-slate-800/80 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Smooth Scrollable All-Tiles Workspace */}
      <div className="studio-scroll flex-1 space-y-4 overflow-y-auto overscroll-contain p-3.5">
        {/* 0. Scene Switcher (Pinned Right at Top) */}
        <section aria-label="Chọn sân khấu 3D" className="space-y-2">
          <div className="flex items-center justify-between gap-2 px-0.5">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Sân Khấu 3D
            </h3>
            <span className="text-[10px] font-medium text-slate-400 dark:text-slate-500">
              {state.activeScene === 'redLivestream' ? 'Góc nhìn 1 cố định' : 'Phối cảnh Hy Lạp'}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-slate-900/8 bg-white/75 p-1.5 shadow-sm backdrop-blur-md dark:border-white/10 dark:bg-slate-800/65">
            {SCENE_OPTIONS.map((scene) => {
              const Icon = scene.icon;
              const active = state.activeScene === scene.id;
              return (
                <button
                  key={scene.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() =>
                    onSceneChange
                      ? onSceneChange(scene.id)
                      : onChange((prev) => ({ ...prev, activeScene: scene.id }))
                  }
                  className={`flex cursor-pointer items-center gap-2 rounded-xl px-2.5 py-2 text-left transition-all active:scale-[0.98] ${
                    active
                      ? scene.id === 'redLivestream'
                        ? 'bg-rose-700 text-white shadow-sm dark:bg-rose-600'
                        : 'bg-slate-900 text-white shadow-sm dark:bg-amber-500 dark:text-slate-950'
                      : 'bg-slate-100/75 text-slate-700 hover:bg-white hover:text-slate-900 dark:bg-slate-900/55 dark:text-slate-300 dark:hover:bg-slate-700/80 dark:hover:text-white'
                  }`}
                >
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                      active
                        ? 'bg-white/18 text-white dark:bg-slate-950/15'
                        : 'bg-white text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-xs font-bold leading-tight">
                      {scene.label}
                    </span>
                    <span
                      className={`block truncate text-[10px] ${
                        active
                          ? scene.id === 'redLivestream'
                            ? 'text-rose-100'
                            : 'text-slate-300 dark:text-slate-900/75'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {scene.subtitle}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* 1. Audio Reactive Mode */}
        {audioAnalyzer && (
          <AudioControls
            analyzer={audioAnalyzer}
            state={state}
            onChange={onChange}
            analysis={audioAnalysis}
            onAnalysisUpdate={onAudioAnalysis}
            onPlaybackChange={onAudioPlaybackChange}
          />
        )}

        {/* Red Livestream Studio Props (Compact Toggles) */}
        {state.activeScene === 'redLivestream' && (
          <section aria-label="Đạo cụ Studio Nền Đỏ" className="space-y-2">
            <h3 className="px-0.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Đạo Cụ Cảnh Đỏ
            </h3>
            <div className="grid grid-cols-3 gap-1.5 rounded-2xl border border-slate-900/8 bg-white/75 p-2 shadow-sm backdrop-blur-md dark:border-white/10 dark:bg-slate-800/65">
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
                    className={`flex cursor-pointer flex-col items-center gap-1 rounded-xl border px-2 py-2 text-center transition-all active:scale-[0.98] ${
                      active
                        ? 'border-rose-500/50 bg-rose-50/90 text-rose-900 shadow-sm dark:border-rose-400/45 dark:bg-rose-500/20 dark:text-rose-100'
                        : 'border-slate-900/8 bg-slate-100/70 text-slate-600 hover:bg-white hover:text-slate-900 dark:border-white/10 dark:bg-slate-900/55 dark:text-slate-300 dark:hover:bg-slate-700/80 dark:hover:text-white'
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 ${
                        active ? 'text-rose-600 dark:text-rose-300' : 'text-slate-400'
                      }`}
                    />
                    <span className="truncate text-[11px] font-bold leading-tight">
                      {prop.label}
                    </span>
                    <span
                      className={`text-[10px] font-semibold ${
                        active
                          ? 'text-rose-700 dark:text-rose-300'
                          : 'text-slate-400 dark:text-slate-500'
                      }`}
                    >
                      {active ? 'Hiện' : 'Ẩn'}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* Red Livestream Lighting Dashboard (S-WORLD 001 only) */}
        {state.activeScene === 'redLivestream' && (
          <RedLightingDashboard state={state} onChange={onChange} />
        )}

        {/* 2. Atmosphere & Intensity Tiles */}
        <section aria-label="Không khí và cường độ" className="space-y-2.5">
          <div className="flex items-center justify-between gap-2 px-0.5">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Tông Màu & Cường Độ
            </h3>
          </div>

          <div className="rounded-2xl border border-slate-900/8 bg-white/75 p-2.5 shadow-sm backdrop-blur-md dark:border-white/10 dark:bg-slate-800/65">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Tông ánh sáng
              </span>
              {autoJumpActive && (
                <span className="text-[10px] font-semibold text-amber-700 dark:text-amber-400">
                  Tự nhảy theo nhạc
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {VIBE_OPTIONS.map((v) => {
                const active = state.vibe === v.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setVibe(v.id)}
                    aria-pressed={active}
                    className={`cursor-pointer whitespace-nowrap rounded-xl px-3 py-2 text-xs font-semibold transition-all active:scale-[0.98] ${
                      active
                        ? 'bg-slate-900 text-white shadow-sm dark:bg-amber-500 dark:text-slate-950'
                        : 'bg-slate-100/80 text-slate-600 hover:bg-white hover:text-slate-900 dark:bg-slate-900/60 dark:text-slate-300 dark:hover:bg-slate-700/80 dark:hover:text-white'
                    }`}
                  >
                    {v.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-900/8 bg-white/75 p-2.5 shadow-sm backdrop-blur-md dark:border-white/10 dark:bg-slate-800/65">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Cường độ tổng
              </span>
              {dropLevelAutoActive && (
                <span className="text-[10px] font-semibold text-amber-700 dark:text-amber-400">
                  Tự nhảy khi Drop
                </span>
              )}
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {LEVEL_OPTIONS.map((l) => {
                const active = state.level === l.id;
                return (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => setLevel(l.id)}
                    aria-pressed={active}
                    className={`cursor-pointer whitespace-nowrap rounded-xl px-2.5 py-2 text-xs font-semibold transition-all active:scale-[0.98] ${
                      active
                        ? 'bg-amber-500 text-slate-950 shadow-sm'
                        : 'bg-slate-100/80 text-slate-600 hover:bg-white hover:text-slate-900 dark:bg-slate-900/60 dark:text-slate-300 dark:hover:bg-slate-700/80 dark:hover:text-white'
                    }`}
                  >
                    {l.label}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* 2. Light & Effect Tiles Grid */}
        <section aria-label="Hệ thống đèn studio" className="space-y-2.5">
          <h3 className="px-0.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Cụm Đèn & Hiệu Ứng
          </h3>

          <div className="grid grid-cols-2 gap-2">
            {LIGHT_TILES.map((tile) => {
              const Icon = tile.icon;
              const isOn = Boolean(state[tile.key]);
              const override =
                state.activeScene === 'redLivestream'
                  ? RED_SCENE_TILE_OVERRIDES[tile.key]
                  : undefined;
              const displayLabel = override?.label ?? tile.label;
              const displaySubtitle = override?.subtitle ?? tile.subtitle;
              return (
                <button
                  key={tile.key}
                  type="button"
                  onClick={() => toggleLight(tile.key)}
                  aria-pressed={isOn}
                  className={`group flex min-h-[64px] cursor-pointer flex-col justify-between rounded-2xl border p-3 text-left transition-all active:scale-[0.98] ${
                    isOn
                      ? getActiveTileClasses(tile.tone)
                      : 'border-slate-900/8 bg-white/70 text-slate-700 hover:bg-white/95 dark:border-white/10 dark:bg-slate-800/55 dark:text-slate-200 dark:hover:bg-slate-800/90'
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span
                      className={`flex h-7 w-7 items-center justify-center rounded-lg transition-colors ${
                        isOn
                          ? getActiveIconClasses(tile.tone)
                          : 'bg-slate-100 text-slate-500 group-hover:text-slate-700 dark:bg-slate-700/70 dark:text-slate-400 dark:group-hover:text-slate-200'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    <span
                      className={`text-[11px] font-bold ${
                        isOn
                          ? tile.tone === 'slate'
                            ? 'text-amber-300'
                            : tile.tone === 'sky'
                              ? 'text-sky-700 dark:text-sky-300'
                              : 'text-amber-700 dark:text-amber-300'
                          : 'text-slate-400 dark:text-slate-500'
                      }`}
                    >
                      {isOn ? 'Bật' : 'Tắt'}
                    </span>
                  </div>
                  <div className="mt-2 min-w-0">
                    <div className="truncate text-xs font-bold leading-tight">{displayLabel}</div>
                    <div
                      className={`truncate text-[10px] ${
                        isOn && tile.tone === 'slate'
                          ? 'text-slate-300'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {displaySubtitle}
                    </div>
                  </div>
                </button>
              );
            })}

            {/* Full-width Accent Lights + Palette Tile */}
            <div
              className={`col-span-2 rounded-2xl border p-3 transition-all ${
                state.accentLightsOn
                  ? 'border-fuchsia-400/50 bg-fuchsia-50/85 shadow-[0_4px_14px_rgba(217,70,239,0.1)] dark:border-fuchsia-400/45 dark:bg-fuchsia-500/15 dark:shadow-none'
                  : 'border-slate-900/8 bg-white/70 dark:border-white/10 dark:bg-slate-800/55'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => toggleLight('accentLightsOn')}
                  aria-pressed={state.accentLightsOn}
                  className="flex flex-1 cursor-pointer items-center gap-2.5 text-left"
                >
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                      state.accentLightsOn
                        ? 'bg-fuchsia-500/15 text-fuchsia-700 dark:bg-fuchsia-400/20 dark:text-fuchsia-300'
                        : 'bg-slate-100 text-slate-500 dark:bg-slate-700/70 dark:text-slate-400'
                    }`}
                  >
                    <Palette className="h-4 w-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-xs font-bold text-slate-900 dark:text-slate-100">
                      Đèn màu nhấn
                    </span>
                    <span className="block text-[10px] text-slate-500 dark:text-slate-400">
                      {state.accentLightsOn ? 'Đang bật phủ màu nghệ thuật' : 'Đang tắt'}
                    </span>
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => toggleLight('accentLightsOn')}
                  aria-pressed={state.accentLightsOn}
                  className={`shrink-0 cursor-pointer rounded-xl px-3 py-1.5 text-xs font-bold transition-all active:scale-[0.98] ${
                    state.accentLightsOn
                      ? 'bg-fuchsia-600 text-white shadow-sm'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-700 dark:text-slate-300 dark:hover:bg-slate-600'
                  }`}
                >
                  {state.accentLightsOn ? 'Bật' : 'Tắt'}
                </button>
              </div>

              <div
                className="mt-2.5 grid grid-cols-3 gap-1.5"
                role="group"
                aria-label="Bảng màu đèn nhấn"
              >
                {ACCENT_PALETTES.map((palette) => {
                  const active = state.accentPalette === palette.id;
                  return (
                    <button
                      key={palette.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        onChange((prev) => ({
                          ...prev,
                          accentPalette: palette.id,
                          autoCycleOn: false,
                        }))
                      }
                      className={`flex cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-2 py-1.5 text-[11px] font-semibold transition-all active:scale-[0.98] ${
                        active
                          ? 'bg-slate-900 text-white shadow-sm dark:bg-amber-500 dark:text-slate-950'
                          : 'bg-white/80 text-slate-600 hover:bg-white hover:text-slate-900 dark:bg-slate-900/60 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className="inline-block h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-black/10 dark:ring-white/20"
                        style={{
                          background: `linear-gradient(135deg, ${palette.dotA}, ${palette.dotB})`,
                        }}
                      />
                      <span>{palette.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* 3. Backdrop Spot Tile (Greek only — Red Studio has its own cone controls in the dashboard) */}
        {state.activeScene !== 'redLivestream' && (
        <section aria-label="Điều chỉnh đèn hắt phông" className="space-y-2.5">
          <h3 className="px-0.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Đèn Hắt Phông
          </h3>

          <div className="space-y-3 rounded-2xl border border-slate-900/8 bg-white/75 p-3 shadow-sm backdrop-blur-md dark:border-white/10 dark:bg-slate-800/65">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Gel màu phông
              </span>
              <div className="flex items-center gap-2">
                {BACKDROP_GELS.map((gel) => {
                  const selected = state.backdropColor.toLowerCase() === gel.color;
                  return (
                    <button
                      key={gel.color}
                      type="button"
                      title={gel.label}
                      aria-label={gel.label}
                      aria-pressed={selected}
                      onClick={() => updateBackdrop({ backdropColor: gel.color })}
                      className={`h-6 w-6 cursor-pointer rounded-full border transition-transform ${
                        selected
                          ? 'scale-110 border-slate-900 ring-2 ring-slate-900/20 dark:border-white dark:ring-white/30'
                          : 'border-slate-300 hover:scale-105 dark:border-slate-600'
                      }`}
                      style={{ backgroundColor: gel.color }}
                    />
                  );
                })}
                <label className="flex cursor-pointer items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  <span>Khác</span>
                  <input
                    type="color"
                    value={state.backdropColor}
                    aria-label="Màu tùy chỉnh đèn hắt phông"
                    onChange={(event) =>
                      updateBackdrop({ backdropColor: event.target.value })
                    }
                    className="h-6 w-7 cursor-pointer rounded-lg border border-slate-300 bg-white p-0.5 dark:border-slate-600 dark:bg-slate-900"
                  />
                </label>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <SliderControl
                label="Công suất"
                value={state.backdropPowerLumens}
                min={0}
                max={1200}
                step={10}
                output={`${Math.round(state.backdropPowerLumens)} lm`}
                onChange={(backdropPowerLumens) => updateBackdrop({ backdropPowerLumens })}
              />
              <SliderControl
                label="Góc cánh chắn"
                value={backdropAngleDegrees}
                min={22.5}
                max={60}
                step={0.5}
                output={`${backdropAngleDegrees.toFixed(1)}°`}
                onChange={(angle) =>
                  updateBackdrop({ backdropBeamAngle: (angle * Math.PI) / 180 })
                }
              />
              <SliderControl
                label="Độ mềm viền"
                value={state.backdropPenumbra}
                min={0.1}
                max={1}
                step={0.05}
                output={state.backdropPenumbra.toFixed(2)}
                onChange={(backdropPenumbra) => updateBackdrop({ backdropPenumbra })}
              />
              <SliderControl
                label="Khoảng cách"
                value={state.backdropDistance}
                min={1.5}
                max={6}
                step={0.1}
                output={`${state.backdropDistance.toFixed(1)} m`}
                onChange={(backdropDistance) => updateBackdrop({ backdropDistance })}
              />
            </div>
          </div>
        </section>
        )}

        {/* 4. Camera Zoom & Title Overlay Tiles */}
        <section aria-label="Camera và chữ trên khung hình" className="space-y-2.5">
          <h3 className="px-0.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Camera & Tiêu Đề
          </h3>

          <div className="space-y-2.5 rounded-2xl border border-slate-900/8 bg-white/75 p-3 shadow-sm backdrop-blur-md dark:border-white/10 dark:bg-slate-800/65">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
              <Camera className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
              <span>Zoom khung hình</span>
            </div>
            <div className="grid grid-cols-5 gap-1.5" role="group" aria-label="Zoom camera">
              {ZOOM_PRESETS.map((zoom) => {
                const active = state.cameraZoomPercent === zoom;
                return (
                  <button
                    key={zoom}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onChange((prev) => ({ ...prev, cameraZoomPercent: zoom }))}
                    className={`cursor-pointer rounded-xl py-1.5 font-mono text-xs font-semibold tabular-nums transition-all active:scale-[0.98] ${
                      active
                        ? 'bg-slate-900 text-white shadow-sm dark:bg-amber-500 dark:text-slate-950'
                        : 'bg-slate-100/80 text-slate-600 hover:bg-white hover:text-slate-900 dark:bg-slate-900/60 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white'
                    }`}
                  >
                    {zoom}%
                  </button>
                );
              })}
            </div>

            <SliderControl
              label="Thời gian chuyển fade"
              value={state.fadeDurationMs}
              min={100}
              max={5000}
              step={100}
              output={`${state.fadeDurationMs} ms`}
              onChange={(fadeDurationMs) =>
                onChange((prev) => ({ ...prev, fadeDurationMs }))
              }
            />
          </div>

          <div className="space-y-3 rounded-2xl border border-slate-900/8 bg-white/75 p-3 shadow-sm backdrop-blur-md dark:border-white/10 dark:bg-slate-800/65">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                <Type className="h-3.5 w-3.5 shrink-0 text-slate-500 dark:text-slate-400" />
                <span className="truncate">Chữ sân khấu</span>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <span
                  className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                    state.activeScene === 'redLivestream'
                      ? 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-200'
                      : 'bg-slate-200/80 text-slate-700 dark:bg-slate-700 dark:text-slate-200'
                  }`}
                >
                  {state.activeScene === 'redLivestream' ? 'Lưu riêng: Đỏ' : 'Lưu riêng: Hy Lạp'}
                </span>
                {onResetTitleText && (
                  <button
                    type="button"
                    onClick={onResetTitleText}
                    title="Đặt lại chữ của sân khấu này"
                    className="cursor-pointer rounded-md p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-slate-200"
                  >
                    <RotateCcw className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2">
              <label className="flex flex-col gap-1 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                <span>Nhãn nhỏ</span>
                <input
                  type="text"
                  aria-label="Nhãn nhỏ trên khung hình"
                  value={titleText.eyebrow}
                  maxLength={48}
                  onChange={(event) =>
                    onTitleTextChange({ ...titleText, eyebrow: event.target.value })
                  }
                  className="w-full rounded-xl border border-slate-900/10 bg-white/90 px-3 py-2 text-xs text-slate-900 outline-none transition-colors focus:border-amber-500 dark:border-white/10 dark:bg-slate-900/75 dark:text-slate-100"
                />
              </label>
              <label className="flex flex-col gap-1 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                <span>Tiêu đề chính</span>
                <input
                  type="text"
                  aria-label="Tiêu đề chính trên khung hình"
                  value={titleText.heading}
                  maxLength={80}
                  onChange={(event) =>
                    onTitleTextChange({ ...titleText, heading: event.target.value })
                  }
                  className="w-full rounded-xl border border-slate-900/10 bg-white/90 px-3 py-2 text-xs text-slate-900 outline-none transition-colors focus:border-amber-500 dark:border-white/10 dark:bg-slate-900/75 dark:text-slate-100"
                />
              </label>
            </div>

            {/* Font Picker */}
            <div className="space-y-1.5">
              <span className="block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                Font chữ
              </span>
              <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Chọn font chữ">
                {TEXT_FONT_OPTIONS.map((opt) => {
                  const active = titleText.font === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onTitleTextChange({ ...titleText, font: opt.id })}
                      className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border px-2 py-1.5 transition-all active:scale-[0.98] ${
                        active
                          ? 'border-slate-900 bg-slate-900 text-white shadow-sm dark:border-amber-400 dark:bg-amber-500 dark:text-slate-950'
                          : 'border-slate-900/8 bg-white/80 text-slate-700 hover:bg-white dark:border-white/10 dark:bg-slate-900/55 dark:text-slate-200 dark:hover:bg-slate-700/80'
                      }`}
                    >
                      <span
                        style={{ fontFamily: STUDIO_TEXT_FONT_FAMILIES[opt.id] }}
                        className="text-sm font-semibold leading-tight"
                      >
                        {opt.sample}
                      </span>
                      <span
                        className={`text-[10px] leading-tight ${
                          active ? 'text-white/80 dark:text-slate-900/80' : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {opt.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Size Sliders */}
            <div className="grid grid-cols-2 gap-2">
              <SliderControl
                label="Cỡ nhãn nhỏ"
                value={titleText.eyebrowSize}
                min={8}
                max={32}
                step={1}
                output={`${titleText.eyebrowSize} px`}
                onChange={(eyebrowSize) => onTitleTextChange({ ...titleText, eyebrowSize })}
              />
              <SliderControl
                label="Cỡ tiêu đề"
                value={titleText.headingSize}
                min={18}
                max={120}
                step={1}
                output={`${titleText.headingSize} px`}
                onChange={(headingSize) => onTitleTextChange({ ...titleText, headingSize })}
              />
            </div>

            {/* Position Controls: Quick 3x3 Snap + X/Y Sliders + Direct Drag Toggle */}
            <div className="space-y-2 border-t border-slate-900/8 pt-2.5 dark:border-white/10">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                  Vị trí chữ
                </span>
                {onToggleTextDragMode && (
                  <button
                    type="button"
                    aria-pressed={textDragMode}
                    onClick={onToggleTextDragMode}
                    className={`flex cursor-pointer items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-bold transition-all active:scale-[0.98] ${
                      textDragMode
                        ? 'border-amber-500 bg-amber-500 text-slate-950 shadow-sm'
                        : 'border-slate-900/10 bg-white/80 text-slate-700 hover:bg-white dark:border-white/10 dark:bg-slate-900/60 dark:text-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    <Move className="h-3 w-3" />
                    <span>{textDragMode ? 'Đang bật kéo' : 'Kéo trực tiếp'}</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-[auto_1fr] items-center gap-2.5">
                {/* 3x3 Anchor Pad */}
                <div
                  className="grid grid-cols-3 gap-1 rounded-xl border border-slate-900/8 bg-slate-100/75 p-1.5 dark:border-white/10 dark:bg-slate-900/60"
                  role="group"
                  aria-label="Chọn nhanh vị trí chữ"
                >
                  {TEXT_POSITION_PRESETS.map((preset) => {
                    const isNear =
                      Math.abs(titleText.posX - preset.posX) <= 8 &&
                      Math.abs(titleText.posY - preset.posY) <= 8;
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        title={preset.label}
                        aria-label={preset.label}
                        aria-pressed={isNear}
                        onClick={() =>
                          onTitleTextChange({
                            ...titleText,
                            posX: preset.posX,
                            posY: preset.posY,
                          })
                        }
                        className={`flex h-6 w-6 cursor-pointer items-center justify-center rounded-md transition-all active:scale-95 ${
                          isNear
                            ? 'bg-slate-900 dark:bg-amber-500'
                            : 'bg-white/80 hover:bg-white dark:bg-slate-800 dark:hover:bg-slate-700'
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            isNear
                              ? 'bg-amber-400 dark:bg-slate-950'
                              : 'bg-slate-400 dark:bg-slate-500'
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>

                {/* Fine X / Y Sliders */}
                <div className="space-y-1.5">
                  <SliderControl
                    label="Ngang (X)"
                    value={titleText.posX}
                    min={5}
                    max={95}
                    step={0.5}
                    output={`${Math.round(titleText.posX)}%`}
                    onChange={(posX) => onTitleTextChange({ ...titleText, posX })}
                  />
                  <SliderControl
                    label="Dọc (Y)"
                    value={titleText.posY}
                    min={4}
                    max={92}
                    step={0.5}
                    output={`${Math.round(titleText.posY)}%`}
                    onChange={(posY) => onTitleTextChange({ ...titleText, posY })}
                  />
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 5. PIN-Protected Standalone HTML Source Export (Very Bottom) */}
        <section
          aria-label="Xuất mã nguồn HTML"
          className="border-t border-slate-900/10 pt-3.5 dark:border-white/10"
        >
          <div className="rounded-2xl border border-slate-900/10 bg-white/75 p-3 shadow-sm backdrop-blur-md dark:border-white/10 dark:bg-slate-800/65">
            {!pinDialogOpen ? (
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={handleOpenPinDialog}
                  className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-slate-900/12 bg-slate-900 px-3.5 py-2.5 text-xs font-bold text-white shadow-sm transition-all hover:bg-slate-800 active:scale-[0.99] dark:border-amber-400/30 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400"
                >
                  <span className="flex items-center gap-2">
                    <Download className="h-4 w-4 shrink-0" />
                    <span>Xuất mã nguồn HTML</span>
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-lg bg-white/15 px-2 py-0.5 text-[10px] font-semibold tracking-wide dark:bg-slate-950/15">
                    <LockKeyhole className="h-3 w-3" />
                    PIN
                  </span>
                </button>
                <p className="px-0.5 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                  Đóng gói cả 2 sân khấu (Greek Studio &amp; Studio Nền Đỏ) thành 1 file HTML chạy độc lập.
                </p>
              </div>
            ) : (
              <form onSubmit={handleConfirmPinExport} className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-100">
                    <ShieldCheck className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                    <span>Xác thực mã PIN</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setPinDialogOpen(false);
                      setPinValue('');
                      setPinError(null);
                    }}
                    className="cursor-pointer text-[11px] font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                  >
                    Hủy
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    ref={pinInputRef}
                    type="password"
                    inputMode="numeric"
                    autoComplete="off"
                    maxLength={8}
                    value={pinValue}
                    onChange={(event) => {
                      setPinValue(event.target.value);
                      if (pinError) setPinError(null);
                    }}
                    placeholder="Nhập mã PIN..."
                    aria-label="Mã PIN xuất mã nguồn HTML"
                    className="min-w-0 flex-1 rounded-xl border border-slate-900/15 bg-white px-3 py-2 font-mono text-xs tracking-widest text-slate-900 outline-none transition-colors focus:border-amber-500 dark:border-white/15 dark:bg-slate-900/80 dark:text-slate-100"
                  />
                  <button
                    type="submit"
                    disabled={exportingHtml}
                    className="shrink-0 cursor-pointer rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-bold text-slate-950 transition-all hover:bg-amber-400 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {exportingHtml ? 'Đang xuất...' : 'Tải HTML'}
                  </button>
                </div>

                {pinError && (
                  <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
                    {pinError}
                  </p>
                )}
              </form>
            )}

            {exportSuccess && !pinDialogOpen && (
              <p className="mt-2 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                {exportSuccess}
              </p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
