import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { LockKeyhole, Minus, Palette, Plus, Power, RotateCcw, Sun, X } from 'lucide-react';
import { AudioAnalyzer } from '../audio/AudioAnalyzer';
import { AudioControls } from './AudioControls';
import {
  AccentPalette,
  AudioAnalysisFrame,
  LuxuryStudioState,
  LightingVibe,
  LightLevel,
  StudioOverlayText,
} from '../types';

interface LightingConsoleProps {
  visible: boolean;
  state: LuxuryStudioState;
  onChange: (updater: (prev: LuxuryStudioState) => LuxuryStudioState) => void;
  onReset: () => void;
  titleText: StudioOverlayText;
  onTitleTextChange: (titleText: StudioOverlayText) => void;
  fps: number | null;
  audioAnalyzer: AudioAnalyzer | null;
  audioAnalysis: AudioAnalysisFrame | null;
  onAudioAnalysis: (analysis: AudioAnalysisFrame) => void;
  onAudioPlaybackChange: (playing: boolean) => void;
  onRequestClose: () => void;
}

function isAccentPalette(value: string): value is AccentPalette {
  return value === 'bluePink' || value === 'violet' || value === 'cyan';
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
  <label className="flex min-w-0 flex-col gap-1 text-[11px] text-slate-300">
    <span className="flex items-center justify-between gap-2">
      <span>{label}</span>
      <output className="font-mono text-slate-400">{output}</output>
    </span>
    <input
      type="range"
      aria-label={label}
      value={value}
      min={min}
      max={max}
      step={step}
      onChange={(event) => onChange(Number(event.target.value))}
      className="w-full accent-sky-400"
    />
  </label>
);

export const LightingConsole: React.FC<LightingConsoleProps> = ({
  visible,
  state,
  onChange,
  onReset,
  titleText,
  onTitleTextChange,
  fps,
  audioAnalyzer,
  audioAnalysis,
  onAudioAnalysis,
  onAudioPlaybackChange,
  onRequestClose,
}) => {
  const panelRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    left: number;
    top: number;
  } | null>(null);
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null);
  const positionRef = useRef(position);
  const [minimized, setMinimized] = useState(false);
  const [dragging, setDragging] = useState(false);

  const clampPosition = (left: number, top: number) => {
    const panel = panelRef.current;
    const stage = panel?.parentElement;
    if (!panel || !stage) return { left, top };
    const availableWidth = Math.min(stage.clientWidth, window.innerWidth);
    const availableHeight = Math.min(stage.clientHeight, window.innerHeight);
    return {
      left: Math.max(0, Math.min(left, availableWidth - panel.offsetWidth)),
      top: Math.max(0, Math.min(top, availableHeight - panel.offsetHeight)),
    };
  };

  const applyPosition = (nextPosition: { left: number; top: number }) => {
    positionRef.current = nextPosition;
    const panel = panelRef.current;
    if (panel) {
      panel.style.left = `${nextPosition.left}px`;
      panel.style.top = `${nextPosition.top}px`;
    }
  };

  useLayoutEffect(() => {
    const panel = panelRef.current;
    const stage = panel?.parentElement;
    if (!panel || !stage || !visible || panel.offsetWidth === 0) return;
    if (!positionRef.current) {
      const initial = clampPosition(
        12,
        (stage.clientHeight - panel.offsetHeight) / 2
      );
      positionRef.current = initial;
      setPosition(initial);
      applyPosition(initial);
      return;
    }
    const clamped = clampPosition(positionRef.current.left, positionRef.current.top);
    setPosition(clamped);
    applyPosition(clamped);
  }, [visible, minimized]);

  useEffect(() => {
    const movePointer = (event: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag || event.pointerId !== drag.pointerId) return;
      event.preventDefault();
      event.stopPropagation();
      applyPosition(clampPosition(
        drag.left + event.clientX - drag.startX,
        drag.top + event.clientY - drag.startY
      ));
    };
    const finishPointer = (event: PointerEvent) => {
      if (!dragRef.current || event.pointerId !== dragRef.current.pointerId) return;
      event.stopPropagation();
      dragRef.current = null;
      setDragging(false);
      setPosition(positionRef.current);
    };
    const clampOnResize = () => {
      const panel = panelRef.current;
      if (!panel || panel.offsetWidth === 0 || !positionRef.current) return;
      const clamped = clampPosition(positionRef.current.left, positionRef.current.top);
      applyPosition(clamped);
      setPosition(clamped);
    };

    window.addEventListener('pointermove', movePointer, true);
    window.addEventListener('pointerup', finishPointer, true);
    window.addEventListener('pointercancel', finishPointer, true);
    window.addEventListener('resize', clampOnResize);
    return () => {
      window.removeEventListener('pointermove', movePointer, true);
      window.removeEventListener('pointerup', finishPointer, true);
      window.removeEventListener('pointercancel', finishPointer, true);
      window.removeEventListener('resize', clampOnResize);
    };
  }, []);

  const startDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    if (
      event.button !== 0 ||
      (event.target instanceof Element && event.target.closest('button'))
    ) {
      return;
    }
    const current = positionRef.current;
    if (!current) return;
    event.preventDefault();
    event.stopPropagation();
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      left: current.left,
      top: current.top,
    };
    setDragging(true);
  };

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

  const backdropGels = [
    { label: 'Xanh studio', color: '#3b82f6' },
    { label: 'Trắng ấm', color: '#fff3d6' },
    { label: 'Cam hoàng hôn', color: '#ff8c42' },
    { label: 'Tím pastel', color: '#a855f7' },
  ];
  const backdropAngleDegrees = Number(
    ((state.backdropBeamAngle * 180) / Math.PI).toFixed(1)
  );
  const zoomPresets = [50, 75, 100, 125, 150];

  return (
    <div
      ref={panelRef}
      id="lighting-console"
      className={`${visible ? '' : 'hidden'} absolute z-20 max-h-[70vh] overflow-hidden rounded-xl border border-slate-700/60 bg-slate-900/80 text-slate-200 shadow-2xl backdrop-blur-md select-none`}
      style={{
        left: position?.left ?? undefined,
        top: position?.top ?? undefined,
        right: position ? undefined : '12px',
        bottom: position ? undefined : '12px',
        width: 'min(320px, 90vw)',
        minWidth: 'min(300px, 90vw)',
        maxWidth: '90vw',
      }}
      onPointerDown={(event) => event.stopPropagation()}
      onWheel={(event) => event.stopPropagation()}
    >
      <div
        onPointerDown={startDrag}
        className={`flex min-h-10 items-center justify-between gap-2 border-b border-slate-700/70 bg-slate-950/55 px-3 py-2 touch-none ${
          dragging ? 'cursor-grabbing' : 'cursor-grab'
        }`}
      >
        <span className="truncate text-xs font-semibold tracking-wide text-slate-100">
          Bảng điều khiển Studio
        </span>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            title={minimized ? 'Mở rộng bảng điều khiển' : 'Thu nhỏ bảng điều khiển'}
            aria-label={minimized ? 'Mở rộng bảng điều khiển' : 'Thu nhỏ bảng điều khiển'}
            aria-expanded={!minimized}
            onClick={() => setMinimized((previous) => !previous)}
            className="rounded-md p-1 text-slate-300 hover:bg-slate-700 hover:text-white"
          >
            {minimized ? <Plus className="h-3.5 w-3.5" /> : <Minus className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            title="Đóng bảng điều khiển"
            aria-label="Đóng bảng điều khiển"
            onClick={onRequestClose}
            className="rounded-md p-1 text-slate-300 hover:bg-rose-500/25 hover:text-rose-200"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
      {!minimized && (
      <div className="max-h-[calc(70vh_-_2.75rem)] overflow-y-auto overscroll-contain p-2 [scrollbar-color:#475569_transparent] [scrollbar-width:thin] [&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-slate-600 [&::-webkit-scrollbar-track]:bg-transparent">
      <div className="flex flex-col gap-2">
        {/* Top Row: Light Switches & Vibe / Level */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Light Switches */}
          <div className="flex items-center gap-1 flex-wrap">
            <span className="text-[11px] font-bold uppercase tracking-wider text-amber-400 mr-1 flex items-center gap-1">
              <Sun className="w-3.5 h-3.5" />
              Đèn:
            </span>

            <button
              type="button"
              onClick={() => toggleLight('ambientLightOn')}
              aria-pressed={state.ambientLightOn}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer ${
                state.ambientLightOn
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-sm'
                  : 'bg-slate-800/60 text-slate-400 hover:text-slate-200'
              }`}
            >
              <Power className="w-3 h-3" />
              <span>Môi trường</span>
            </button>

            <button
              type="button"
              onClick={() => toggleLight('keyLightOn')}
              aria-pressed={state.keyLightOn}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer ${
                state.keyLightOn
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-sm'
                  : 'bg-slate-800/60 text-slate-400 hover:text-slate-200'
              }`}
            >
              <Power className="w-3 h-3" />
              <span>Chính</span>
            </button>

            <button
              type="button"
              onClick={() => toggleLight('leftCornerLightOn')}
              aria-pressed={state.leftCornerLightOn}
              className={`px-2 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer ${
                state.leftCornerLightOn
                  ? 'bg-sky-500/20 text-sky-200 border border-sky-400/40'
                  : 'bg-slate-800/60 text-slate-400 hover:text-slate-200'
              }`}
            >
              <Power className="w-3 h-3" />
              <span>Góc trái</span>
            </button>

            <button
              type="button"
              onClick={() => toggleLight('fillLightOn')}
              aria-pressed={state.fillLightOn}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer ${
                state.fillLightOn
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-sm'
                  : 'bg-slate-800/60 text-slate-400 hover:text-slate-200'
              }`}
            >
              <Power className="w-3 h-3" />
              <span>Fill</span>
            </button>

            <button
              type="button"
              onClick={() => toggleLight('columnLightsOn')}
              aria-pressed={state.columnLightsOn}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer ${
                state.columnLightsOn
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-sm'
                  : 'bg-slate-800/60 text-slate-400 hover:text-slate-200'
              }`}
            >
              <Power className="w-3 h-3" />
              <span>Rọi Cột</span>
            </button>

            <button
              type="button"
              onClick={() => toggleLight('topLightOn')}
              aria-pressed={state.topLightOn}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer ${
                state.topLightOn
                  ? 'bg-sky-500/20 text-sky-200 border border-sky-400/40'
                  : 'bg-slate-800/60 text-slate-400 hover:text-slate-200'
              }`}
            >
              <Power className="w-3 h-3" />
              <span>Đỉnh mềm</span>
            </button>

            <button
              type="button"
              onClick={() => toggleLight('rimLightOn')}
              aria-pressed={state.rimLightOn}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer ${
                state.rimLightOn
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-sm'
                  : 'bg-slate-800/60 text-slate-400 hover:text-slate-200'
              }`}
            >
              <Power className="w-3 h-3" />
              <span>Viền</span>
            </button>

            <button
              type="button"
              onClick={() => toggleLight('lightBeamsOn')}
              aria-pressed={state.lightBeamsOn}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                state.lightBeamsOn
                  ? 'bg-sky-500/20 text-sky-200 border border-sky-400/40'
                  : 'bg-slate-800/60 text-slate-400 hover:text-slate-200'
              }`}
            >
              Tia sáng
            </button>

            <button
              type="button"
              onClick={() => toggleLight('autoCycleOn')}
              aria-pressed={state.autoCycleOn}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                state.autoCycleOn
                  ? 'bg-sky-500/20 text-sky-200 border border-sky-400/40'
                  : 'bg-slate-800/60 text-slate-400 hover:text-slate-200'
              }`}
            >
              Tự động
            </button>

            <button
              type="button"
              onClick={() => toggleLight('backdropLightOn')}
              aria-pressed={state.backdropLightOn}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer ${
                state.backdropLightOn
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-sm'
                  : 'bg-slate-800/60 text-slate-400 hover:text-slate-200'
              }`}
            >
              <Power className="w-3 h-3" />
              <span>Hắt Phông</span>
            </button>

            <button
              type="button"
              onClick={() => toggleLight('lanternLightOn')}
              aria-pressed={state.lanternLightOn}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer ${
                state.lanternLightOn
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-sm'
                  : 'bg-slate-800/60 text-slate-400 hover:text-slate-200'
              }`}
            >
              <Power className="w-3 h-3" />
              <span>Nến</span>
            </button>

            <button
              type="button"
              onClick={() => toggleLight('accentLightsOn')}
              aria-pressed={state.accentLightsOn}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer ${
                state.accentLightsOn
                  ? 'bg-fuchsia-500/20 text-fuchsia-200 border border-fuchsia-400/50 shadow-sm'
                  : 'bg-slate-800/60 text-slate-400 hover:text-slate-200'
              }`}
            >
              <Palette className="w-3 h-3" />
              <span>Đèn màu</span>
            </button>

            <label className="flex items-center gap-1 text-[11px] text-slate-400">
              Màu
              <select
                value={state.accentPalette}
                onChange={(event) => {
                  const palette = event.target.value;
                  if (isAccentPalette(palette)) {
                    onChange((prev) => ({ ...prev, accentPalette: palette, autoCycleOn: false }));
                  }
                }}
                aria-label="Bảng màu đèn nhấn"
                className="rounded-lg border border-slate-700 bg-slate-800 px-2 py-1.5 text-xs text-slate-200 outline-none focus:border-fuchsia-400"
              >
                <option value="bluePink">Lam + Hồng</option>
                <option value="violet">Tím</option>
                <option value="cyan">Xanh ngọc</option>
              </select>
            </label>

            <button
              type="button"
              onClick={() => toggleLight('shadowsEnabled')}
              aria-pressed={state.shadowsEnabled}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                state.shadowsEnabled
                  ? 'bg-slate-700 text-slate-200 border border-slate-600'
                  : 'bg-slate-800/60 text-slate-400 hover:text-slate-200'
              }`}
            >
              Bóng
            </button>
          </div>

          {/* Vibe buttons */}
          <div className="flex items-center bg-slate-800/80 rounded-xl p-0.5 border border-slate-700">
            {(
              [
                { id: 'neutral', label: 'Trắng Studio' },
                { id: 'warm', label: 'Tông Ấm' },
                { id: 'cool', label: 'Tông Lạnh' },
                { id: 'sunset', label: 'Hoàng Hôn' },
              ] as { id: LightingVibe; label: string }[]
            ).map((v) => (
              <button
                type="button"
                key={v.id}
                onClick={() => setVibe(v.id)}
                aria-pressed={state.vibe === v.id}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  state.vibe === v.id
                    ? 'bg-amber-500 text-slate-950 font-bold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {v.label}
              </button>
            ))}
          </div>
        </div>

        {/* Bottom row: intensity, fixed camera status, FPS, reset */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1 border-t border-slate-800">
          {/* Level buttons */}
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] text-slate-400 font-medium">Cường độ:</span>
            <div className="flex items-center bg-slate-800/80 rounded-xl p-0.5 border border-slate-700">
              {(
                [
                  { id: 'dark', label: 'Bóng Tối' },
                  { id: 'medium', label: 'Cân Bằng' },
                  { id: 'bright', label: 'Chiếu Sáng' },
                ] as { id: LightLevel; label: string }[]
              ).map((l) => (
                <button
                  type="button"
                  key={l.id}
                  onClick={() => setLevel(l.id)}
                  aria-pressed={state.level === l.id}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    state.level === l.id
                      ? 'bg-slate-700 text-white font-bold'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {l.label}
                </button>
              ))}
            </div>
          </div>

          {/* Fixed camera status, FPS, and reset */}
          <div className="flex items-center gap-2">
            <span className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/80 px-2 py-1 text-[10px] text-slate-400">
              <LockKeyhole className="h-3 w-3" />
              Góc máy cố định
            </span>

            <span className="text-[10px] font-mono text-emerald-400 bg-emerald-950/60 border border-emerald-800/50 px-2 py-1 rounded-lg">
              {fps === null ? '—' : fps} FPS
            </span>

            <button
              type="button"
              onClick={onReset}
              title="Đặt lại mặc định"
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <details className="border-t border-slate-800 pt-2">
          <summary className="cursor-pointer text-xs font-semibold text-sky-200">
            Zoom camera & độ trễ fade
          </summary>
          <div className="mt-2 grid grid-cols-1 gap-3 rounded-xl border border-slate-700/70 bg-slate-950/40 p-3 sm:grid-cols-2">
            <div className="flex min-w-0 flex-col gap-1 text-[11px] text-slate-300">
              <span>Zoom camera</span>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Zoom camera">
                {zoomPresets.map((zoom) => (
                  <button
                    key={zoom}
                    type="button"
                    aria-pressed={state.cameraZoomPercent === zoom}
                    onClick={() => onChange((prev) => ({ ...prev, cameraZoomPercent: zoom }))}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                      state.cameraZoomPercent === zoom
                        ? 'bg-sky-400 text-slate-950 font-bold'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {zoom}%
                  </button>
                ))}
              </div>
            </div>
            <SliderControl
              label="Thời gian fade"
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
        </details>

        <details className="border-t border-slate-800 pt-2">
          <summary className="cursor-pointer text-xs font-semibold text-sky-200">
            Chỉnh sửa chữ trên khung hình
          </summary>
          <div className="mt-2 grid grid-cols-1 gap-3 rounded-xl border border-slate-700/70 bg-slate-950/40 p-3 sm:grid-cols-2">
            <label className="flex min-w-0 flex-col gap-1 text-[11px] text-slate-300">
              <span>Nhãn nhỏ</span>
              <input
                type="text"
                aria-label="Nhãn nhỏ trên khung hình"
                value={titleText.eyebrow}
                maxLength={48}
                onChange={(event) =>
                  onTitleTextChange({ ...titleText, eyebrow: event.target.value })
                }
                className="w-full rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs text-slate-100 outline-none focus:border-sky-400"
              />
            </label>
            <label className="flex min-w-0 flex-col gap-1 text-[11px] text-slate-300">
              <span>Tiêu đề chính</span>
              <input
                type="text"
                aria-label="Tiêu đề chính trên khung hình"
                value={titleText.heading}
                maxLength={80}
                onChange={(event) =>
                  onTitleTextChange({ ...titleText, heading: event.target.value })
                }
                className="w-full rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs text-slate-100 outline-none focus:border-sky-400"
              />
            </label>
          </div>
        </details>

        <details className="border-t border-slate-800 pt-2">
          <summary className="cursor-pointer text-xs font-semibold text-sky-200">
            Điều chỉnh đèn hắt phông
          </summary>
          <div className="mt-2 grid grid-cols-1 gap-3 rounded-xl border border-slate-700/70 bg-slate-950/40 p-3 sm:grid-cols-2 lg:grid-cols-3">
            <div className="flex flex-col gap-2">
              <span className="text-[11px] text-slate-300">Gel màu</span>
              <div className="flex flex-wrap items-center gap-2">
                {backdropGels.map((gel) => (
                  <button
                    key={gel.color}
                    type="button"
                    title={gel.label}
                    aria-label={gel.label}
                    aria-pressed={state.backdropColor.toLowerCase() === gel.color}
                    onClick={() => updateBackdrop({ backdropColor: gel.color })}
                    className={`h-6 w-6 rounded-full border-2 transition-transform ${
                      state.backdropColor.toLowerCase() === gel.color
                        ? 'scale-110 border-white'
                        : 'border-slate-500 hover:scale-105'
                    }`}
                    style={{ backgroundColor: gel.color }}
                  />
                ))}
                <label className="flex items-center gap-1 text-[11px] text-slate-400">
                  Tùy chọn
                  <input
                    type="color"
                    value={state.backdropColor}
                    aria-label="Màu tùy chỉnh đèn hắt phông"
                    onChange={(event) =>
                      updateBackdrop({ backdropColor: event.target.value })
                    }
                    className="h-7 w-9 cursor-pointer rounded border border-slate-600 bg-transparent p-0.5"
                  />
                </label>
              </div>
            </div>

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
              label="Khoảng cách tới phông"
              value={state.backdropDistance}
              min={1.5}
              max={6}
              step={0.1}
              output={`${state.backdropDistance.toFixed(1)} m`}
              onChange={(backdropDistance) => updateBackdrop({ backdropDistance })}
            />
          </div>
        </details>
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
      </div>
      </div>
      )}
    </div>
  );
};
